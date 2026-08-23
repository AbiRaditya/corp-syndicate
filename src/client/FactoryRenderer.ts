/**
 * FactoryRenderer: pure visual interpretation of replicated factory state,
 * now per plot (a client may see its own plot plus any visited plot).
 *
 * The client owns zero gameplay logic. It receives:
 *  - static layout (node schemas) per plot → builds anchored cosmetic parts,
 *    shaped per kind by the pure data table in NodeVisualSpec so every
 *    machine is recognizable by silhouette + color + accent alone;
 *  - delta snapshots of conveyor item positions and machine states.
 *
 * Between snapshots it advances item positions locally at the conveyor's
 * known speed (the same math the server uses, minus handoffs) so motion
 * looks continuous at any frame rate; each snapshot re-grounds truth.
 * The same per-frame pass drives decorative accents recorded at build time
 * (spinning drill/ring parts, pulsing beacon) and tiers belt items by
 * size/shape/material.
 */

import { CELL_SIZE, CONVEYOR_SPEED, ITEM_SPACING } from "shared/constants";
import { dirOffset, dirToYaw } from "shared/grid";
import { plotWorldOffsetX } from "shared/plot";
import { ITEM_DEFS } from "shared/items";
import { FactorySnapshot, ItemType, MachineState, NodeKind, PlacedNodeSchema } from "shared/types";
import { ASSET_SOCKETS } from "shared/AssetSockets";
import { NODE_VISUALS, NodeVisualDef, RGB } from "client/NodeVisualSpec";

interface RenderedItem {
	itemType: ItemType;
	pos: number;
}

interface ConveyorRender {
	readonly origin: Vector3;
	readonly forward: Vector3;
	readonly speed: number;
	items: Array<RenderedItem>;
}

/** A decorative accent advanced every frame inside updatePlot. */
interface AnimatedAccent {
	readonly part: Part;
	readonly mode: "spin" | "pulse";
	readonly phase: number;
	/** Node-local frame (cell center + rotation) the accent moves around. */
	readonly pivot: CFrame;
	/** Pose of the part relative to the pivot at animation time zero. */
	readonly rest: CFrame;
	/** Unscaled size, the pulse baseline. */
	readonly restSize: Vector3;
}

interface PlotRender {
	readonly root: Folder;
	readonly itemFolder: Folder;
	readonly conveyors: Map<number, ConveyorRender>;
	readonly statusLights: Map<number, Part>;
	readonly itemPool: Array<Part>;
	readonly animated: Array<AnimatedAccent>;
	/** Locally accumulated seconds; drives accent animation between frames. */
	clock: number;
	/** World-cell x offset of this plot (cells → studs via CELL_SIZE). */
	readonly offsetXCells: number;
}

const STATE_COLORS: ReadonlyMap<MachineState, Color3> = new Map<MachineState, Color3>([
	[MachineState.Idle, Color3.fromRGB(120, 120, 120)],
	[MachineState.Starved, Color3.fromRGB(255, 200, 40)],
	[MachineState.Processing, Color3.fromRGB(60, 255, 100)],
	[MachineState.Blocked, Color3.fromRGB(255, 60, 60)],
]);

const DEFAULT_LIGHT_Y = 3.2;
const SPIN_SPEED = 3.5;
const PULSE_SPEED = 3.2;
const PULSE_AMPLITUDE = 0.25;

/** Belt-item footprint (studs) keyed by tier group clamped to [0..4]. */
const ITEM_TIER_SIZES: ReadonlyArray<number> = [0.8, 0.8, 0.95, 1.05, 1.15];

function rgbColor(c: RGB): Color3 {
	return Color3.fromRGB(c.r, c.g, c.b);
}

/**
 * Imported Blender meshes take precedence over procedural silhouettes when a
 * Model named after the kind exists under ReplicatedStorage/MachineTemplates;
 * every kind otherwise falls back to the spec-driven builder below.
 */
const KIND_NAMES: ReadonlyMap<NodeKind, string> = new Map<NodeKind, string>([
	[NodeKind.Extractor, "Extractor"],
	[NodeKind.Conveyor, "Conveyor"],
	[NodeKind.Processor, "Processor"],
	[NodeKind.Assembler, "Assembler"],
	[NodeKind.SmartSplitter, "SmartSplitter"],
	[NodeKind.OverflowValve, "OverflowValve"],
	[NodeKind.LoadBalancer, "LoadBalancer"],
	[NodeKind.DeliveryTerminal, "DeliveryTerminal"],
	[NodeKind.HQCore, "HQCore"],
	[NodeKind.GunTurret, "GunTurret"],
	[NodeKind.Mortar, "Mortar"],
	[NodeKind.ArcPylon, "ArcPylon"],
	[NodeKind.BarrierWall, "BarrierWall"],
	[NodeKind.StorageSilo, "StorageSilo"],
]);

/** Asset-local (+X right, +Y back, +Z up) → part-local (+X right, +Y up, +Z back). */
function partLocalSocket(socket: ReadonlyArray<number>): Vector3 {
	return new Vector3(socket[0], socket[2], socket[1]);
}

export class FactoryRenderer {
	private readonly plots = new Map<number, PlotRender>();
	/** Resolved once per client; stays empty until meshes are imported in Studio. */
	private templates: Map<NodeKind, Model> | undefined;

	public buildLayout(plotIndex: number, layout: Array<PlacedNodeSchema>): void {
		const existing = this.plots.get(plotIndex);
		existing?.root.Destroy();
		this.plots.delete(plotIndex);
		if (layout.size() === 0) return;

		const workspace = game.GetService("Workspace");
		const root = new Instance("Folder");
		root.Name = `FactoryVisuals_${plotIndex}`;
		const itemFolder = new Instance("Folder");
		itemFolder.Name = "Items";
		itemFolder.Parent = root;

		const plot: PlotRender = {
			root,
			itemFolder,
			conveyors: new Map<number, ConveyorRender>(),
			statusLights: new Map<number, Part>(),
			itemPool: new Array<Part>(),
			animated: new Array<AnimatedAccent>(),
			clock: 0,
			offsetXCells: plotWorldOffsetX(plotIndex),
		};

		for (const schema of layout) {
			this.buildNode(plot, schema);
		}
		root.Parent = workspace;
		this.plots.set(plotIndex, plot);
	}

	private cellCenter(plot: PlotRender, x: number, z: number): Vector3 {
		return new Vector3((x + plot.offsetXCells) * CELL_SIZE, 0, z * CELL_SIZE);
	}

	private buildNode(plot: PlotRender, schema: PlacedNodeSchema): void {
		const center = this.cellCenter(plot, schema.cell.x, schema.cell.z);
		const yaw = dirToYaw(schema.rotation);
		const def = NODE_VISUALS.get(schema.kind);
		const frame = new CFrame(center).mul(CFrame.Angles(0, yaw, 0));
		if (this.buildFromTemplate(plot, schema, center, frame)) return;

		const isConveyor = schema.kind === NodeKind.Conveyor;
		const bodyColor = def !== undefined ? rgbColor(def.color) : Color3.fromRGB(120, 122, 126);

		const base = this.buildBase(schema.kind, frame, bodyColor);
		base.Name = `Node_${schema.id}`;
		base.SetAttribute("Kind", schema.kind as number);
		base.Parent = plot.root;

		switch (schema.kind) {
			case NodeKind.Extractor:
				this.buildDrillHead(plot, frame, def);
				break;
			case NodeKind.Conveyor:
				this.buildBeltChevrons(plot, frame, def);
				break;
			case NodeKind.Processor:
				this.buildRefineryChimney(plot, frame, def);
				break;
			case NodeKind.Assembler:
				this.buildFactoryFunnels(plot, frame, def);
				break;
			case NodeKind.SmartSplitter:
				this.buildWedgeRoof(plot, frame, def, base.Color);
				break;
			case NodeKind.OverflowValve:
				this.buildValveWheel(plot, frame, def);
				break;
			case NodeKind.LoadBalancer:
				this.buildYSplitRamps(plot, frame, def);
				break;
			case NodeKind.DeliveryTerminal:
				this.buildLandingPad(plot, frame, def);
				break;
			case NodeKind.HQCore:
				this.buildCitadelRing(plot, frame, def, base);
				break;
			case NodeKind.GunTurret:
				this.buildTurretBarrel(plot, frame, def);
				break;
			case NodeKind.Mortar:
				this.buildMortarTube(plot, frame, def);
				break;
			case NodeKind.ArcPylon:
				this.buildPylonCoils(plot, frame, def);
				break;
			case NodeKind.BarrierWall:
				this.buildHazardBand(plot, frame, def);
				break;
			case NodeKind.StorageSilo:
				this.buildSiloCone(plot, frame, def);
				break;
		}

		if (isConveyor) {
			const off = dirOffset(schema.rotation);
			plot.conveyors.set(schema.id, {
				origin: center.add(new Vector3(0, 0.7, 0)),
				forward: new Vector3(off.x, 0, off.z),
				speed: schema.config?.speed ?? CONVEYOR_SPEED,
				items: [],
			});
			return;
		}

		const lightY = def?.lightY ?? DEFAULT_LIGHT_Y;
		const light = new Instance("Part");
		light.Anchored = true;
		light.CanCollide = false;
		light.Material = Enum.Material.Neon;
		light.Color = STATE_COLORS.get(MachineState.Idle)!;
		light.Size = new Vector3(0.8, 0.8, 0.8);
		light.Position = center.add(new Vector3(0, lightY, 0));
		light.Parent = plot.root;
		plot.statusLights.set(schema.id, light);

		const billboard = new Instance("BillboardGui");
		billboard.Size = UDim2.fromOffset(120, 24);
		billboard.StudsOffset = new Vector3(0, 2.4, 0);
		billboard.AlwaysOnTop = true;
		billboard.MaxDistance = 90;
		const label = new Instance("TextLabel");
		label.Size = UDim2.fromScale(1, 1);
		label.BackgroundTransparency = 1;
		label.TextScaled = true;
		label.Font = Enum.Font.Code;
		label.TextColor3 = Color3.fromRGB(220, 220, 220);
		label.Text = def?.name ?? "Node";
		label.Parent = billboard;
		billboard.Parent = light;
	}

	// ── Imported mesh templates ──────────────────────────────────────────

	/**
	 * Renders the node from its imported Blender mesh when one has been placed
	 * in ReplicatedStorage/MachineTemplates/<Kind>; returns false to fall back
	 * to the procedural silhouette. Status lights follow SOCKET_status from
	 * shared/AssetSockets so they land on the mesh's beacon mount.
	 */
	private buildFromTemplate(plot: PlotRender, schema: PlacedNodeSchema, center: Vector3, frame: CFrame): boolean {
		const template = this.ensureTemplates().get(schema.kind);
		if (template === undefined) return false;

		const model = template.Clone();
		model.Name = `Node_${schema.id}`;
		model.SetAttribute("Kind", schema.kind as number);
		model.PivotTo(frame);
		model.Parent = plot.root;

		if (schema.kind !== NodeKind.Conveyor) {
			const def = NODE_VISUALS.get(schema.kind);
			const sockets = ASSET_SOCKETS.get(KIND_NAMES.get(schema.kind)!);
			const statusWorld =
				sockets !== undefined ? frame.PointToWorldSpace(partLocalSocket(sockets.status)) : undefined;
			this.attachStatusLight(
				plot,
				schema.id,
				center,
				statusWorld !== undefined ? statusWorld.Y - center.Y : (def?.lightY ?? DEFAULT_LIGHT_Y),
				def?.name ?? KIND_NAMES.get(schema.kind)!,
			);
		}

		if (schema.kind === NodeKind.Conveyor) {
			const off = dirOffset(schema.rotation);
			plot.conveyors.set(schema.id, {
				origin: center.add(new Vector3(0, 0.7, 0)),
				forward: new Vector3(off.x, 0, off.z),
				speed: schema.config?.speed ?? CONVEYOR_SPEED,
				items: [],
			});
			return true;
		}
		return true;
	}

	private ensureTemplates(): Map<NodeKind, Model> {
		if (this.templates === undefined) {
			this.templates = new Map<NodeKind, Model>();
			const folder = game.GetService("ReplicatedStorage").FindFirstChild("MachineTemplates");
			if (folder !== undefined) {
				for (const [kind, name] of KIND_NAMES) {
					const template = folder.FindFirstChild(name);
					if (template !== undefined && template.IsA("Model")) {
						this.templates.set(kind, template);
					}
				}
			}
		}
		return this.templates;
	}

	/** Status light + label billboard, shared by both render paths. */
	private attachStatusLight(plot: PlotRender, id: number, center: Vector3, lightY: number, labelText: string): void {
		const light = new Instance("Part");
		light.Anchored = true;
		light.CanCollide = false;
		light.Material = Enum.Material.Neon;
		light.Color = STATE_COLORS.get(MachineState.Idle)!;
		light.Size = new Vector3(0.8, 0.8, 0.8);
		light.Position = center.add(new Vector3(0, lightY, 0));
		light.Parent = plot.root;
		plot.statusLights.set(id, light);

		const billboard = new Instance("BillboardGui");
		billboard.Size = UDim2.fromOffset(120, 24);
		billboard.StudsOffset = new Vector3(0, 2.4, 0);
		billboard.AlwaysOnTop = true;
		billboard.MaxDistance = 90;
		const label = new Instance("TextLabel");
		label.Size = UDim2.fromScale(1, 1);
		label.BackgroundTransparency = 1;
		label.TextScaled = true;
		label.Font = Enum.Font.Code;
		label.TextColor3 = Color3.fromRGB(220, 220, 220);
		label.Text = labelText;
		label.Parent = billboard;
		billboard.Parent = light;
	}

	// ── Shared construction helpers ─────────────────────────────────────

	private deco(
		plot: PlotRender,
		name: string,
		size: Vector3,
		cf: CFrame,
		color: Color3,
		material?: Enum.Material,
	): Part {
		const part = new Instance("Part");
		part.Name = name;
		part.Anchored = true;
		part.CanCollide = false;
		part.Material = material ?? Enum.Material.Metal;
		part.Color = color;
		part.Size = size;
		part.CFrame = cf;
		part.Parent = plot.root;
		return part;
	}

	private animate(
		plot: PlotRender,
		part: Part,
		mode: "spin" | "pulse",
		phase: number,
		pivot: CFrame,
		rest: CFrame,
	): void {
		plot.animated.push({ part, mode, phase, pivot, rest, restSize: part.Size });
	}

	/** Per-kind primary block/cylinder carrying the node name and Kind attribute. */
	private buildBase(kind: NodeKind, frame: CFrame, color: Color3): Part {
		let size: Vector3;
		let y: number;
		let cylinder = false;
		let material: Enum.Material | undefined;
		switch (kind) {
			case NodeKind.Extractor:
				size = new Vector3(2.4, 3.2, 3.2);
				y = 1.2;
				cylinder = true;
				break;
			case NodeKind.Conveyor:
				size = new Vector3(CELL_SIZE - 0.2, 0.4, CELL_SIZE - 0.2);
				y = 0.2;
				break;
			case NodeKind.Assembler:
				size = new Vector3(3.8, 2.4, CELL_SIZE - 0.4);
				y = 1.2;
				break;
			case NodeKind.OverflowValve:
				size = new Vector3(1.6, 3.0, 3.0);
				y = 0.8;
				cylinder = true;
				break;
			case NodeKind.LoadBalancer:
				size = new Vector3(CELL_SIZE - 0.4, 1.3, CELL_SIZE - 0.4);
				y = 0.65;
				break;
			case NodeKind.DeliveryTerminal:
				size = new Vector3(CELL_SIZE - 0.2, 0.3, CELL_SIZE - 0.2);
				y = 0.15;
				material = Enum.Material.SmoothPlastic;
				break;
			case NodeKind.HQCore:
				size = new Vector3(5, 4, 5);
				y = 2;
				material = Enum.Material.Marble;
				break;
			case NodeKind.GunTurret:
				size = new Vector3(0.9, 3.2, 3.2);
				y = 0.45;
				cylinder = true;
				break;
			case NodeKind.Mortar:
				size = new Vector3(CELL_SIZE - 0.6, 1.0, CELL_SIZE - 0.6);
				y = 0.5;
				break;
			case NodeKind.ArcPylon:
				size = new Vector3(1, 6, 1);
				y = 3;
				break;
			case NodeKind.BarrierWall:
				size = new Vector3(CELL_SIZE - 0.2, 3, CELL_SIZE - 0.2);
				y = 1.5;
				material = Enum.Material.Concrete;
				break;
			case NodeKind.StorageSilo:
				size = new Vector3(4.2, 3.0, 3.0);
				y = 2.1;
				cylinder = true;
				break;
			default:
				size = new Vector3(CELL_SIZE - 0.4, 2.4, CELL_SIZE - 0.4);
				y = 1.2;
				break;
		}
		const base = new Instance("Part");
		base.Anchored = true;
		base.Material = material ?? Enum.Material.Metal;
		base.Color = color;
		base.Size = size;
		base.CFrame = frame.mul(new CFrame(0, y, 0)).mul(cylinder ? CFrame.Angles(0, 0, math.pi / 2) : new CFrame());
		return base;
	}

	// ── Per-kind silhouettes ────────────────────────────────────────────

	/** Extractor: thin spinning drill rod + orbiting lug + bit tip. */
	private buildDrillHead(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(120, 255, 235);
		const rodPose = new CFrame(0, 3.5, 0).mul(CFrame.Angles(0, 0, math.pi / 2));
		const rod = this.deco(
			plot,
			"DrillRod",
			new Vector3(2.6, 0.34, 0.34),
			frame.mul(rodPose),
			accent,
			Enum.Material.Neon,
		);
		this.animate(plot, rod, "spin", 0, frame, rodPose);
		const lugPose = new CFrame(0.45, 3.85, 0);
		const lug = this.deco(
			plot,
			"DrillLug",
			new Vector3(0.18, 0.62, 0.18),
			frame.mul(lugPose),
			accent,
			Enum.Material.Neon,
		);
		this.animate(plot, lug, "spin", 0, frame, lugPose);
		this.deco(
			plot,
			"DrillTip",
			new Vector3(0.7, 0.52, 0.52),
			frame.mul(new CFrame(0, 5.05, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			accent,
		);
	}

	/** Conveyor: three neon chevron slashes angled with the flow direction. */
	private buildBeltChevrons(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(240, 240, 240);
		for (const z of [-1.15, 0, 1.15]) {
			this.deco(
				plot,
				"Chevron",
				new Vector3(2.9, 0.1, 0.34),
				frame.mul(new CFrame(0, 0.47, z)).mul(CFrame.Angles(0, math.rad(38), 0)),
				accent,
				Enum.Material.Neon,
			);
		}
	}

	/** Processor: small back-left chimney with a dark cap. */
	private buildRefineryChimney(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const body = def !== undefined ? rgbColor(def.color) : Color3.fromRGB(62, 110, 190);
		const cap = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(38, 40, 46);
		this.deco(
			plot,
			"Chimney",
			new Vector3(1.7, 0.75, 0.75),
			frame.mul(new CFrame(-1.05, 3.25, 1.05)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			body,
			Enum.Material.Concrete,
		);
		this.deco(
			plot,
			"ChimneyCap",
			new Vector3(0.24, 0.95, 0.95),
			frame.mul(new CFrame(-1.05, 4.22, 1.05)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			cap,
		);
	}

	/** Assembler: two angled front input funnels + orange warning stripe band. */
	private buildFactoryFunnels(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(255, 152, 41);
		const chute = Color3.fromRGB(160, 88, 32);
		for (const x of [-1.0, 1.0]) {
			this.deco(
				plot,
				"Funnel",
				new Vector3(1.0, 0.22, 1.5),
				frame.mul(new CFrame(x, 2.35, -1.55)).mul(CFrame.Angles(math.rad(-32), 0, 0)),
				chute,
			);
		}
		this.deco(
			plot,
			"WarningStripe",
			new Vector3(3.8, 0.34, 0.14),
			frame.mul(new CFrame(0, 0.62, -(CELL_SIZE / 2 + 0.06))),
			accent,
			Enum.Material.SmoothPlastic,
		);
	}

	/** SmartSplitter: triangular roof (WedgePart) + neon ridge strip. */
	private buildWedgeRoof(plot: PlotRender, frame: CFrame, def?: NodeVisualDef, bodyColor?: Color3): void {
		const roof = new Instance("WedgePart");
		roof.Name = "Roof";
		roof.Anchored = true;
		roof.CanCollide = false;
		roof.Material = Enum.Material.SmoothPlastic;
		roof.Color = bodyColor ?? (def !== undefined ? rgbColor(def.color) : Color3.fromRGB(138, 74, 196));
		roof.Size = new Vector3(CELL_SIZE - 0.4, 1.15, CELL_SIZE - 0.4);
		roof.CFrame = frame.mul(new CFrame(0, 2.975, 0));
		roof.Parent = plot.root;
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(190, 125, 255);
		this.deco(
			plot,
			"RidgeStrip",
			new Vector3(CELL_SIZE - 0.34, 0.16, 0.16),
			frame.mul(new CFrame(0, 3.6, CELL_SIZE / 2 - 0.18)),
			accent,
			Enum.Material.Neon,
		);
	}

	/** OverflowValve: flat disc wheel + red cross-bar wheel. */
	private buildValveWheel(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(232, 64, 52);
		this.deco(
			plot,
			"ValveDisc",
			new Vector3(0.28, 2.3, 2.3),
			frame.mul(new CFrame(0, 1.74, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			Color3.fromRGB(70, 72, 78),
		);
		this.deco(plot, "CrossBarA", new Vector3(2.5, 0.24, 0.26), frame.mul(new CFrame(0, 1.99, 0)), accent);
		this.deco(
			plot,
			"CrossBarB",
			new Vector3(2.5, 0.24, 0.26),
			frame.mul(new CFrame(0, 1.99, 0)).mul(CFrame.Angles(0, math.pi / 2, 0)),
			accent,
		);
	}

	/** LoadBalancer: two angled output ramps forming a Y, cyan-edged. */
	private buildYSplitRamps(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(122, 238, 255);
		for (const s of [1, -1]) {
			const rampCF = frame
				.mul(new CFrame(s * 0.95, 0.95, -1.15))
				.mul(CFrame.Angles(0, -s * math.rad(30), 0))
				.mul(CFrame.Angles(math.rad(14), 0, 0));
			this.deco(
				plot,
				"Ramp",
				new Vector3(1.45, 0.24, 2.7),
				rampCF,
				def !== undefined ? rgbColor(def.color) : Color3.fromRGB(46, 170, 190),
			);
			this.deco(
				plot,
				"RampEdge",
				new Vector3(0.14, 0.1, 2.7),
				rampCF.mul(new CFrame(s * 0.66, 0.15, 0)),
				accent,
				Enum.Material.Neon,
			);
		}
	}

	/** DeliveryTerminal: diagonal corner rails, mast and pulsing beacon sphere. */
	private buildLandingPad(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(140, 255, 170);
		const railColor = Color3.fromRGB(205, 255, 220);
		for (const sign of [1, -1]) {
			this.deco(
				plot,
				"CornerRail",
				new Vector3(5.0, 0.22, 0.22),
				frame.mul(new CFrame(0, 0.42, 0)).mul(CFrame.Angles(0, sign * math.rad(45), 0)),
				railColor,
				Enum.Material.SmoothPlastic,
			);
		}
		this.deco(
			plot,
			"BeaconMast",
			new Vector3(0.14, 2.3, 0.14),
			frame.mul(new CFrame(0, 1.3, 0)),
			Color3.fromRGB(70, 74, 80),
		);
		const beacon = this.deco(
			plot,
			"Beacon",
			new Vector3(0.9, 0.9, 0.9),
			frame.mul(new CFrame(0, 0.85, 0)),
			accent,
			Enum.Material.Neon,
		);
		beacon.Shape = Enum.PartType.Ball;
		this.animate(plot, beacon, "pulse", 0, frame, new CFrame(0, 0.85, 0));
	}

	/** HQCore: warm PointLight + gold ring traced by two orbiting rods. */
	private buildCitadelRing(plot: PlotRender, frame: CFrame, def?: NodeVisualDef, base?: Part): void {
		if (base !== undefined) {
			const glow = new Instance("PointLight");
			glow.Color = Color3.fromRGB(255, 230, 170);
			glow.Range = 20;
			glow.Brightness = 1.4;
			glow.Parent = base;
		}
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(212, 175, 55);
		for (const s of [1, -1]) {
			const pose = new CFrame(s * 3.75, 3.2, 0);
			const rod = this.deco(
				plot,
				"OrbitRod",
				new Vector3(0.18, 0.18, 2.6),
				frame.mul(pose),
				accent,
				Enum.Material.Neon,
			);
			this.animate(plot, rod, "spin", 0, frame, pose);
		}
	}

	/** GunTurret: pivot dome + neutral rectangular barrel pointing forward. */
	private buildTurretBarrel(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const pivotColor =
			def !== undefined ? rgbColor(def.color).Lerp(Color3.fromRGB(20, 20, 24), 0.25) : Color3.fromRGB(86, 90, 98);
		this.deco(
			plot,
			"Pivot",
			new Vector3(0.5, 1.6, 1.6),
			frame.mul(new CFrame(0, 1.15, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			pivotColor,
		);
		this.deco(
			plot,
			"Barrel",
			new Vector3(0.44, 0.52, 2.5),
			frame.mul(new CFrame(0, 1.35, -1.7)),
			Color3.fromRGB(70, 74, 80),
		);
	}

	/** Mortar: squat tube angled 35° up-forward with a darker muzzle ring. */
	private buildMortarTube(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const tubeColor =
			def !== undefined ? rgbColor(def.color).Lerp(Color3.fromRGB(10, 12, 8), 0.2) : Color3.fromRGB(74, 86, 58);
		const ring = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(58, 66, 48);
		const tubeCF = frame
			.mul(new CFrame(0, 1.5, -0.3))
			.mul(CFrame.Angles(0, 0, math.pi / 2))
			.mul(CFrame.Angles(math.rad(-35), 0, 0));
		this.deco(plot, "Tube", new Vector3(2.6, 0.95, 0.95), tubeCF, tubeColor);
		this.deco(plot, "MuzzleRing", new Vector3(0.3, 1.2, 1.2), tubeCF.mul(new CFrame(1.32, 0, 0)), ring);
	}

	/** ArcPylon: two horizontal neon coil rings at ⅓ and ⅔ height. */
	private buildPylonCoils(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const accent = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(150, 215, 255);
		for (const y of [2, 4]) {
			this.deco(
				plot,
				"Coil",
				new Vector3(0.2, 2.0, 2.0),
				frame.mul(new CFrame(0, y, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
				accent,
				Enum.Material.Neon,
			);
		}
	}

	/** BarrierWall: yellow-black alternating hazard band on both faces. */
	private buildHazardBand(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const yellow = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(248, 206, 48);
		const black = Color3.fromRGB(32, 32, 32);
		for (const zs of [-1, 1]) {
			this.deco(
				plot,
				"HazardYellow",
				new Vector3(1.86, 0.34, 0.12),
				frame.mul(new CFrame(-0.95, 2.72, zs * (CELL_SIZE / 2 + 0.07))),
				yellow,
				Enum.Material.SmoothPlastic,
			);
			this.deco(
				plot,
				"HazardBlack",
				new Vector3(1.86, 0.34, 0.12),
				frame.mul(new CFrame(0.95, 2.72, zs * (CELL_SIZE / 2 + 0.07))),
				black,
				Enum.Material.SmoothPlastic,
			);
		}
	}

	/** StorageSilo: stacked shrinking cylinders form the cone + banded rings. */
	private buildSiloCone(plot: PlotRender, frame: CFrame, def?: NodeVisualDef): void {
		const band = def !== undefined ? rgbColor(def.accent) : Color3.fromRGB(132, 138, 146);
		const silver = def !== undefined ? rgbColor(def.color) : Color3.fromRGB(192, 198, 205);
		this.deco(
			plot,
			"ConeLower",
			new Vector3(1.1, 2.3, 2.3),
			frame.mul(new CFrame(0, 4.75, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			silver,
		);
		this.deco(
			plot,
			"ConeUpper",
			new Vector3(0.75, 1.3, 1.3),
			frame.mul(new CFrame(0, 5.75, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
			silver,
		);
		for (const y of [1.3, 3.1]) {
			this.deco(
				plot,
				"Band",
				new Vector3(0.18, 3.04, 3.04),
				frame.mul(new CFrame(0, y, 0)).mul(CFrame.Angles(0, 0, math.pi / 2)),
				band,
			);
		}
	}

	// ── Snapshot grounding ──────────────────────────────────────────────

	/** Re-ground render state to the server's authoritative delta snapshot. */
	public applySnapshot(plotIndex: number, snapshot: FactorySnapshot): void {
		const plot = this.plots.get(plotIndex);
		if (plot === undefined) return;
		for (const [id, packed] of snapshot.conveyors) {
			const render = plot.conveyors.get(id);
			if (render === undefined) continue;
			const items: Array<RenderedItem> = [];
			for (let i = 0; i < packed.size(); i += 2) {
				items.push({ itemType: packed[i] as ItemType, pos: packed[i + 1] });
			}
			render.items = items;
		}
		for (const [id, state] of snapshot.machineStates) {
			const light = plot.statusLights.get(id);
			if (light !== undefined) {
				light.Color = STATE_COLORS.get(state)!;
			}
		}
	}

	/** Per-frame interpolation: same advance rule as the server, minus handoffs. */
	public update(dt: number): void {
		for (const [, plot] of this.plots) {
			this.updatePlot(plot, dt);
		}
	}

	private updatePlot(plot: PlotRender, dt: number): void {
		plot.clock += dt;
		for (const accent of plot.animated) {
			if (accent.mode === "spin") {
				const theta = plot.clock * SPIN_SPEED + accent.phase;
				accent.part.CFrame = accent.pivot.mul(CFrame.Angles(0, theta, 0)).mul(accent.rest);
			} else {
				const k = 1 + PULSE_AMPLITUDE * (0.5 + 0.5 * math.sin(plot.clock * PULSE_SPEED + accent.phase));
				accent.part.Size = accent.restSize.mul(k);
			}
		}

		let used = 0;
		for (const [, render] of plot.conveyors) {
			const items = render.items;
			for (let i = 0; i < items.size(); i++) {
				const item = items[i];
				const limit = i === 0 ? 1 : items[i - 1].pos - ITEM_SPACING;
				item.pos = math.max(item.pos, math.min(item.pos + render.speed * dt, limit));

				const part = this.getPooledItem(plot, used);
				used++;
				const along = (item.pos - 0.5) * CELL_SIZE;
				part.Position = render.origin.add(render.forward.mul(along));
				const def = ITEM_DEFS.get(item.itemType);
				if (def !== undefined) {
					part.Color = def.color;
					this.applyItemTierLook(part, def.tier);
				}
			}
		}
		for (let i = used; i < plot.itemPool.size(); i++) {
			plot.itemPool[i].Position = new Vector3(0, -50, 0);
		}
	}

	/** Tier-driven size/shape/material for pooled belt items (write-once per tier group). */
	private applyItemTierLook(part: Part, tier: number): void {
		const group = math.min(tier, 4);
		if (part.GetAttribute("ItemTier") === group) return;
		part.SetAttribute("ItemTier", group);
		const s = ITEM_TIER_SIZES[group];
		part.Size = new Vector3(s, s, s);
		part.Shape = group >= 3 ? Enum.PartType.Ball : Enum.PartType.Block;
		part.Material = group >= 4 ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
	}

	private getPooledItem(plot: PlotRender, index: number): Part {
		let part = plot.itemPool[index];
		if (part === undefined) {
			part = new Instance("Part");
			part.Anchored = true;
			part.CanCollide = false;
			part.Material = Enum.Material.SmoothPlastic;
			part.Size = new Vector3(0.8, 0.8, 0.8);
			part.Parent = plot.itemFolder;
			plot.itemPool.push(part);
		}
		return part;
	}
}
