/**
 * FactoryRenderer: pure visual interpretation of replicated factory state,
 * now per plot (a client may see its own plot plus any visited plot).
 *
 * The client owns zero gameplay logic. It receives:
 *  - static layout (node schemas) per plot → builds anchored cosmetic parts;
 *  - delta snapshots of conveyor item positions and machine states.
 *
 * Between snapshots it advances item positions locally at the conveyor's
 * known speed (the same math the server uses, minus handoffs) so motion
 * looks continuous at any frame rate; each snapshot re-grounds truth.
 */

import { CELL_SIZE, CONVEYOR_SPEED, ITEM_SPACING } from "shared/constants";
import { dirOffset, dirToYaw } from "shared/grid";
import { plotWorldOffsetX } from "shared/plot";
import { ITEM_DEFS } from "shared/items";
import { FactorySnapshot, ItemType, MachineState, NodeKind, PlacedNodeSchema } from "shared/types";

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

interface PlotRender {
	readonly root: Folder;
	readonly itemFolder: Folder;
	readonly conveyors: Map<number, ConveyorRender>;
	readonly statusLights: Map<number, Part>;
	readonly itemPool: Array<Part>;
	/** World-cell x offset of this plot (cells → studs via CELL_SIZE). */
	readonly offsetXCells: number;
}

const NODE_COLORS: ReadonlyMap<NodeKind, Color3> = new Map<NodeKind, Color3>([
	[NodeKind.Extractor, Color3.fromRGB(40, 120, 110)],
	[NodeKind.Conveyor, Color3.fromRGB(55, 58, 64)],
	[NodeKind.Processor, Color3.fromRGB(60, 90, 160)],
	[NodeKind.Assembler, Color3.fromRGB(190, 110, 40)],
	[NodeKind.SmartSplitter, Color3.fromRGB(130, 70, 180)],
	[NodeKind.OverflowValve, Color3.fromRGB(190, 170, 50)],
	[NodeKind.LoadBalancer, Color3.fromRGB(50, 160, 180)],
	[NodeKind.DeliveryTerminal, Color3.fromRGB(60, 170, 80)],
]);

const NODE_LABELS: ReadonlyMap<NodeKind, string> = new Map<NodeKind, string>([
	[NodeKind.Extractor, "Extractor"],
	[NodeKind.Processor, "Processor"],
	[NodeKind.Assembler, "Assembler"],
	[NodeKind.SmartSplitter, "Smart Splitter"],
	[NodeKind.OverflowValve, "Overflow Valve"],
	[NodeKind.LoadBalancer, "Load Balancer"],
	[NodeKind.DeliveryTerminal, "Delivery Terminal"],
]);

const STATE_COLORS: ReadonlyMap<MachineState, Color3> = new Map<MachineState, Color3>([
	[MachineState.Idle, Color3.fromRGB(120, 120, 120)],
	[MachineState.Starved, Color3.fromRGB(255, 200, 40)],
	[MachineState.Processing, Color3.fromRGB(60, 255, 100)],
	[MachineState.Blocked, Color3.fromRGB(255, 60, 60)],
]);

export class FactoryRenderer {
	private readonly plots = new Map<number, PlotRender>();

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
		const color = NODE_COLORS.get(schema.kind)!;
		const isConveyor = schema.kind === NodeKind.Conveyor;

		const base = new Instance("Part");
		base.Name = `Node_${schema.id}`;
		base.SetAttribute("Kind", schema.kind as number);
		base.Anchored = true;
		base.Material = Enum.Material.Metal;
		base.Color = color;
		if (isConveyor) {
			base.Size = new Vector3(CELL_SIZE - 0.2, 0.4, CELL_SIZE - 0.2);
			base.CFrame = new CFrame(center.add(new Vector3(0, 0.2, 0))).mul(CFrame.Angles(0, yaw, 0));
		} else {
			base.Size = new Vector3(CELL_SIZE - 0.4, 2.4, CELL_SIZE - 0.4);
			base.CFrame = new CFrame(center.add(new Vector3(0, 1.2, 0))).mul(CFrame.Angles(0, yaw, 0));
		}
		base.Parent = plot.root;

		// Direction arrow on top, pointing along local forward (-Z).
		const arrow = new Instance("Part");
		arrow.Anchored = true;
		arrow.CanCollide = false;
		arrow.Material = Enum.Material.Neon;
		arrow.Color = Color3.fromRGB(230, 230, 230);
		arrow.Size = new Vector3(0.5, 0.15, 1.8);
		const topY = isConveyor ? 0.5 : 2.5;
		arrow.CFrame = new CFrame(center.add(new Vector3(0, topY, 0)))
			.mul(CFrame.Angles(0, yaw, 0))
			.mul(new CFrame(0, 0, -(CELL_SIZE / 2 - 1.2)));
		arrow.Parent = plot.root;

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

		const light = new Instance("Part");
		light.Anchored = true;
		light.CanCollide = false;
		light.Material = Enum.Material.Neon;
		light.Color = STATE_COLORS.get(MachineState.Idle)!;
		light.Size = new Vector3(0.8, 0.8, 0.8);
		light.Position = center.add(new Vector3(0, 3.2, 0));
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
		label.Text = NODE_LABELS.get(schema.kind) ?? "Node";
		label.Parent = billboard;
		billboard.Parent = light;
	}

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
				if (def !== undefined) part.Color = def.color;
			}
		}
		for (let i = used; i < plot.itemPool.size(); i++) {
			plot.itemPool[i].Position = new Vector3(0, -50, 0);
		}
	}

	private getPooledItem(plot: PlotRender, index: number): Part {
		let part = plot.itemPool[index];
		if (part === undefined) {
			part = new Instance("Part");
			part.Anchored = true;
			part.CanCollide = false;
			part.Material = Enum.Material.Neon;
			part.Size = new Vector3(0.9, 0.9, 0.9);
			part.Parent = plot.itemFolder;
			plot.itemPool.push(part);
		}
		return part;
	}
}
