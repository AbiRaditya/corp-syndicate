/**
 * BuildController: the in-game build mode — hotbar, ghost preview, and
 * placement/deletion requests.
 *
 * Client authority ends at the request boundary: the ghost validates against
 * the player's OWN plot bounds and a locally cached occupancy map only, and
 * every mutation travels through BuildPlace/BuildRemove for a server verdict.
 * Tags correlate requests to BuildResult flashes; successful results patch
 * the occupancy cache optimistically until the next LayoutSync re-grounds truth.
 */

import { CELL_SIZE } from "shared/constants";
import { cellKey, dirToYaw } from "shared/grid";
import { RemoteName, waitForRemote } from "shared/remotes";
import { Direction, GridCell, NodeKind, PlacedNodeSchema, PlotAssignment } from "shared/types";

/** Slot order maps keys 1..8 onto the NodeKind enum order. */
const HOTBAR_KINDS: ReadonlyArray<NodeKind> = [
	NodeKind.Extractor,
	NodeKind.Conveyor,
	NodeKind.Processor,
	NodeKind.Assembler,
	NodeKind.SmartSplitter,
	NodeKind.OverflowValve,
	NodeKind.LoadBalancer,
	NodeKind.DeliveryTerminal,
];

const KIND_LABELS: ReadonlyArray<string> = [
	"Extractor",
	"Conveyor",
	"Processor",
	"Assembler",
	"Smart Splitter",
	"Overflow Valve",
	"Load Balancer",
	"Delivery Terminal",
];

const KEY_KINDS: ReadonlyMap<Enum.KeyCode, NodeKind> = new Map<Enum.KeyCode, NodeKind>([
	[Enum.KeyCode.One, NodeKind.Extractor],
	[Enum.KeyCode.Two, NodeKind.Conveyor],
	[Enum.KeyCode.Three, NodeKind.Processor],
	[Enum.KeyCode.Four, NodeKind.Assembler],
	[Enum.KeyCode.Five, NodeKind.SmartSplitter],
	[Enum.KeyCode.Six, NodeKind.OverflowValve],
	[Enum.KeyCode.Seven, NodeKind.LoadBalancer],
	[Enum.KeyCode.Eight, NodeKind.DeliveryTerminal],
]);

const GHOST_OK = Color3.fromRGB(80, 255, 120);
const GHOST_BAD = Color3.fromRGB(255, 80, 80);
const GHOST_ALPHA = 0.6;

const CONVEYOR_GHOST_SIZE = new Vector3(CELL_SIZE - 0.2, 0.4, CELL_SIZE - 0.2);
const MACHINE_GHOST_SIZE = new Vector3(CELL_SIZE - 0.4, 2.4, CELL_SIZE - 0.4);

const THEME_BG = Color3.fromRGB(14, 17, 22);
const THEME_SLOT = Color3.fromRGB(24, 28, 34);
const THEME_SLOT_LIT = Color3.fromRGB(46, 54, 64);
const THEME_TEXT = Color3.fromRGB(205, 210, 218);
const THEME_DIM = Color3.fromRGB(130, 138, 148);
const THEME_EDGE = Color3.fromRGB(56, 63, 74);
const ACCENT = Color3.fromRGB(140, 255, 170);

const SLOT_WIDTH = 64;
const SLOT_BOX_HEIGHT = 46;
const NAME_STRIP_HEIGHT = 14;
const SLOT_GAP = 8;
const BAR_PAD = 12;
const BAR_WIDTH = SLOT_WIDTH * HOTBAR_KINDS.size() + SLOT_GAP * (HOTBAR_KINDS.size() - 1) + BAR_PAD * 2;
const BAR_HEIGHT = 96;

const FLASH_SECONDS = 0.15;
const FLASH_ALPHA = 0.45;

interface SlotView {
	readonly box: Frame;
	readonly stroke: UIStroke;
}

/** Wire shape of BuildResult as sent by main.server.ts (`tag`, echoed verbatim). */
interface WireBuildResult {
	readonly ok: boolean;
	readonly reason?: string;
	readonly tag?: number;
}

interface PendingRequest {
	readonly localKey: string;
	readonly action: "place" | "remove";
}

/** Rotation following a drag delta between consecutive cells; East fallback. */
function deltaDirection(dx: number, dz: number): Direction {
	if (dx > 0) return Direction.East;
	if (dx < 0) return Direction.West;
	if (dz > 0) return Direction.South;
	if (dz < 0) return Direction.North;
	return Direction.East;
}

export class BuildController {
	private readonly placeRemote: RemoteEvent;
	private readonly removeRemote: RemoteEvent;
	private readonly ghost: Part;
	private readonly statusLabel: TextLabel;
	private readonly flashOverlay: Frame;
	private readonly slots: ReadonlyArray<SlotView>;

	private assignment: PlotAssignment | undefined;
	private selectedKind = NodeKind.Extractor;
	private rotation: Direction = Direction.North;
	private deleteMode = false;
	private nextTag = 1;
	private painting = false;
	private lastPaintCell: GridCell | undefined;
	private hoverWorld: GridCell | undefined;
	/** Local-cell keys occupied on MY plot, rebuilt from LayoutSync. */
	private readonly occupied = new Set<string>();
	private readonly pending = new Map<number, PendingRequest>();

	constructor() {
		this.placeRemote = waitForRemote(RemoteName.BuildPlace);
		this.removeRemote = waitForRemote(RemoteName.BuildRemove);

		waitForRemote(RemoteName.PlotAssignment).OnClientEvent.Connect((payload) => {
			this.assignment = payload as PlotAssignment;
			this.occupied.clear();
			this.refreshHotbar();
		});

		waitForRemote(RemoteName.LayoutSync).OnClientEvent.Connect((plotIndex, layout) => {
			this.syncLayout(plotIndex as number, layout as Array<PlacedNodeSchema>);
		});

		waitForRemote(RemoteName.BuildResult).OnClientEvent.Connect((result) => {
			this.handleResult(result as WireBuildResult);
		});

		this.ghost = this.createGhost();
		const ui = this.createHotbar();
		this.statusLabel = ui.statusLabel;
		this.flashOverlay = ui.flashOverlay;
		this.slots = ui.slots;

		const input = game.GetService("UserInputService");
		input.InputBegan.Connect((inputObject, processed) => this.onInputBegan(inputObject, processed));
		input.InputEnded.Connect((inputObject) => this.onInputEnded(inputObject));

		this.refreshHotbar();
	}

	/** Per-frame ghost tracking + conveyor drag-paint pump (driven from main). */
	public update(): void {
		this.hoverWorld = this.raycastGroundCell();
		const visible = this.assignment !== undefined && this.hoverWorld !== undefined;
		this.ghost.Transparency = visible ? GHOST_ALPHA : 1;
		if (!visible) return;

		const world = this.hoverWorld!;
		const localCell = this.localCellOf(world);
		const key = localCell !== undefined ? cellKey(localCell) : undefined;
		const free = key !== undefined && !this.occupied.has(key);
		const ok = this.deleteMode ? !free : free;

		const conveyor = this.selectedKind === NodeKind.Conveyor;
		this.ghost.Size = conveyor ? CONVEYOR_GHOST_SIZE : MACHINE_GHOST_SIZE;
		this.ghost.Color = ok ? GHOST_OK : GHOST_BAD;
		this.ghost.CFrame = new CFrame(new Vector3(world.x * CELL_SIZE, conveyor ? 0.2 : 1.2, world.z * CELL_SIZE)).mul(
			CFrame.Angles(0, dirToYaw(this.rotation), 0),
		);

		if (this.painting && !this.deleteMode && localCell !== undefined) {
			this.dragPaintTick(localCell);
		}
	}

	// ── Input ─────────────────────────────────────────────────────────────

	private onInputBegan(inputObject: InputObject, processed: boolean): void {
		if (processed) return;
		if (inputObject.UserInputType === Enum.UserInputType.MouseButton1) {
			this.painting = true;
			this.primaryAction();
			return;
		}
		if (inputObject.UserInputType !== Enum.UserInputType.Keyboard) return;

		const kind = KEY_KINDS.get(inputObject.KeyCode);
		if (kind !== undefined) {
			this.selectedKind = kind;
			this.deleteMode = false;
			this.refreshHotbar();
			return;
		}
		switch (inputObject.KeyCode) {
			case Enum.KeyCode.R:
				this.rotation = ((this.rotation + 1) % 4) as Direction;
				break;
			case Enum.KeyCode.X:
				this.deleteMode = !this.deleteMode;
				this.refreshHotbar();
				break;
		}
	}

	private onInputEnded(inputObject: InputObject): void {
		if (inputObject.UserInputType !== Enum.UserInputType.MouseButton1) return;
		this.painting = false;
		this.lastPaintCell = undefined;
	}

	private primaryAction(): void {
		const world = this.hoverWorld;
		if (this.assignment === undefined || world === undefined) return;
		const localCell = this.localCellOf(world);
		if (localCell === undefined) return;
		if (this.deleteMode) {
			this.sendRemove(localCell);
		} else {
			this.sendPlace(localCell, this.rotation, this.selectedKind);
		}
	}

	// ── Requests ──────────────────────────────────────────────────────────

	private sendPlace(localCell: GridCell, rotation: Direction, kind: NodeKind): void {
		const assignment = this.assignment;
		if (assignment === undefined) return;
		const tag = this.nextTag++;
		this.pending.set(tag, { localKey: cellKey(localCell), action: "place" });
		// Server takes WORLD cells; our grid math is plot-local.
		this.placeRemote.FireServer(localCell.x + assignment.originX, localCell.z, rotation, kind, undefined, tag);
	}

	private sendRemove(localCell: GridCell): void {
		const assignment = this.assignment;
		if (assignment === undefined) return;
		const tag = this.nextTag++;
		this.pending.set(tag, { localKey: cellKey(localCell), action: "remove" });
		this.removeRemote.FireServer(localCell.x + assignment.originX, localCell.z, tag);
	}

	private dragPaintTick(localCell: GridCell): void {
		const key = cellKey(localCell);
		if (this.lastPaintCell !== undefined && cellKey(this.lastPaintCell) === key) return;
		const prev = this.lastPaintCell;
		this.lastPaintCell = localCell;
		if (this.occupied.has(key)) return;
		let rotation = Direction.East;
		if (prev !== undefined) rotation = deltaDirection(localCell.x - prev.x, localCell.z - prev.z);
		this.sendPlace(localCell, rotation, NodeKind.Conveyor);
	}

	private handleResult(result: WireBuildResult): void {
		if (!result.ok) this.flashFailure();
		const tag = result.tag;
		if (tag === undefined) return;
		const pending = this.pending.get(tag);
		if (pending === undefined) return;
		this.pending.delete(tag);
		if (!result.ok) return;
		if (pending.action === "place") this.occupied.add(pending.localKey);
		else this.occupied.delete(pending.localKey);
	}

	private syncLayout(plotIndex: number, layout: Array<PlacedNodeSchema>): void {
		if (this.assignment === undefined || plotIndex !== this.assignment.plotIndex) return;
		this.occupied.clear();
		for (const schema of layout) this.occupied.add(cellKey(schema.cell));
	}

	private flashFailure(): void {
		this.flashOverlay.BackgroundTransparency = FLASH_ALPHA;
		task.delay(FLASH_SECONDS, () => {
			this.flashOverlay.BackgroundTransparency = 1;
		});
	}

	// ── Targeting math ────────────────────────────────────────────────────

	/** Camera ray through the mouse intersected with the y=0 ground plane. */
	private raycastGroundCell(): GridCell | undefined {
		const camera = game.GetService("Workspace").CurrentCamera;
		if (camera === undefined) return undefined;
		const mouse = game.GetService("UserInputService").GetMouseLocation();
		const ray = camera.ViewportPointToRay(mouse.X, mouse.Y);
		if (math.abs(ray.Direction.Y) < 1e-6) return undefined;
		const t = -ray.Origin.Y / ray.Direction.Y;
		if (t < 0) return undefined;
		const hit = ray.Origin.add(ray.Direction.mul(t));
		return { x: math.floor(hit.X / CELL_SIZE), z: math.floor(hit.Z / CELL_SIZE) };
	}

	/** World cell → own-plot cell, or undefined when out of bounds. */
	private localCellOf(world: GridCell): GridCell | undefined {
		const assignment = this.assignment;
		if (assignment === undefined) return undefined;
		const x = world.x - assignment.originX;
		const z = world.z;
		if (x < 0 || x >= assignment.size || z < 0 || z >= assignment.size) return undefined;
		return { x, z };
	}

	// ── Visuals ───────────────────────────────────────────────────────────

	private createGhost(): Part {
		const ghost = new Instance("Part");
		ghost.Name = "BuildGhost";
		ghost.Anchored = true;
		ghost.CanCollide = false;
		ghost.CanQuery = false;
		ghost.CanTouch = false;
		ghost.CastShadow = false;
		ghost.Material = Enum.Material.SmoothPlastic;
		ghost.TopSurface = Enum.SurfaceType.Smooth;
		ghost.BottomSurface = Enum.SurfaceType.Smooth;
		ghost.Size = MACHINE_GHOST_SIZE;
		ghost.Transparency = 1;
		ghost.Parent = game.GetService("Workspace");
		return ghost;
	}

	private createHotbar(): { statusLabel: TextLabel; flashOverlay: Frame; slots: Array<SlotView> } {
		const playerGui = game.GetService("Players").LocalPlayer.WaitForChild("PlayerGui") as PlayerGui;

		const gui = new Instance("ScreenGui");
		gui.Name = "BuildHotbar";
		gui.ResetOnSpawn = false;

		const root = new Instance("Frame");
		root.Name = "Bar";
		root.Active = true; // clicks over the bar never reach the placement ray
		root.AnchorPoint = new Vector2(0.5, 1);
		root.Position = new UDim2(0.5, 0, 1, -12);
		root.Size = UDim2.fromOffset(BAR_WIDTH, BAR_HEIGHT);
		root.BackgroundColor3 = THEME_BG;
		root.BackgroundTransparency = 0.15;
		root.BorderSizePixel = 0;
		root.Parent = gui;

		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0, 6);
		corner.Parent = root;

		const edge = new Instance("UIStroke");
		edge.Color = THEME_EDGE;
		edge.Thickness = 1;
		edge.Parent = root;

		const statusLabel = new Instance("TextLabel");
		statusLabel.Name = "Status";
		statusLabel.BackgroundTransparency = 1;
		statusLabel.Position = UDim2.fromOffset(0, 5);
		statusLabel.Size = new UDim2(1, 0, 0, 16);
		statusLabel.Font = Enum.Font.Code;
		statusLabel.TextSize = 13;
		statusLabel.TextColor3 = THEME_DIM;
		statusLabel.Text = "";
		statusLabel.Parent = root;

		const slots = new Array<SlotView>();
		for (let i = 0; i < HOTBAR_KINDS.size(); i++) {
			slots.push(this.createSlot(root, i));
		}

		const flashOverlay = new Instance("Frame");
		flashOverlay.Name = "Flash";
		flashOverlay.Size = UDim2.fromScale(1, 1);
		flashOverlay.BackgroundColor3 = GHOST_BAD;
		flashOverlay.BackgroundTransparency = 1;
		flashOverlay.BorderSizePixel = 0;
		flashOverlay.ZIndex = 5;
		flashOverlay.Parent = root;

		const flashCorner = new Instance("UICorner");
		flashCorner.CornerRadius = new UDim(0, 6);
		flashCorner.Parent = flashOverlay;

		gui.Parent = playerGui;
		return { statusLabel, flashOverlay, slots };
	}

	private createSlot(parent: Instance, index: number): SlotView {
		const wrap = new Instance("Frame");
		wrap.Name = `Slot${index + 1}`;
		wrap.LayoutOrder = index + 1;
		wrap.BackgroundTransparency = 1;
		wrap.Size = UDim2.fromOffset(SLOT_WIDTH, NAME_STRIP_HEIGHT + 2 + SLOT_BOX_HEIGHT);
		wrap.Position = UDim2.fromOffset(
			BAR_PAD + index * (SLOT_WIDTH + SLOT_GAP),
			BAR_HEIGHT - 8 - SLOT_BOX_HEIGHT - NAME_STRIP_HEIGHT - 2,
		);
		wrap.Parent = parent;

		const name = new Instance("TextLabel");
		name.BackgroundTransparency = 1;
		name.Size = new UDim2(1, 0, 0, NAME_STRIP_HEIGHT);
		name.Font = Enum.Font.Code;
		name.TextScaled = true;
		name.TextColor3 = THEME_TEXT;
		name.Text = KIND_LABELS[HOTBAR_KINDS[index]];
		name.Parent = wrap;

		const box = new Instance("Frame");
		box.Position = UDim2.fromOffset(0, NAME_STRIP_HEIGHT + 2);
		box.Size = new UDim2(1, 0, 0, SLOT_BOX_HEIGHT);
		box.BackgroundColor3 = THEME_SLOT;
		box.BorderSizePixel = 0;
		box.Parent = wrap;

		const boxCorner = new Instance("UICorner");
		boxCorner.CornerRadius = new UDim(0, 4);
		boxCorner.Parent = box;

		const stroke = new Instance("UIStroke");
		stroke.Color = THEME_EDGE;
		stroke.Thickness = 1;
		stroke.Parent = box;

		const key = new Instance("TextLabel");
		key.BackgroundTransparency = 1;
		key.Position = UDim2.fromOffset(4, 2);
		key.Size = UDim2.fromOffset(16, 14);
		key.Font = Enum.Font.Code;
		key.TextSize = 12;
		key.TextXAlignment = Enum.TextXAlignment.Left;
		key.TextYAlignment = Enum.TextYAlignment.Top;
		key.TextColor3 = THEME_DIM;
		key.Text = `${index + 1}`;
		key.Parent = box;

		return { box, stroke };
	}

	private refreshHotbar(): void {
		for (let i = 0; i < this.slots.size(); i++) {
			const slot = this.slots[i];
			if (this.deleteMode) {
				slot.box.BackgroundColor3 = THEME_SLOT;
				slot.stroke.Color = GHOST_BAD;
				slot.stroke.Thickness = 1;
			} else if (HOTBAR_KINDS[i] === this.selectedKind) {
				slot.box.BackgroundColor3 = THEME_SLOT_LIT;
				slot.stroke.Color = ACCENT;
				slot.stroke.Thickness = 2;
			} else {
				slot.box.BackgroundColor3 = THEME_SLOT;
				slot.stroke.Color = THEME_EDGE;
				slot.stroke.Thickness = 1;
			}
		}
		if (this.deleteMode) {
			this.statusLabel.TextColor3 = GHOST_BAD;
			this.statusLabel.Text = "DELETE MODE — LMB removes node under cursor · X exits";
		} else {
			this.statusLabel.TextColor3 = THEME_DIM;
			this.statusLabel.Text = `BUILD ${KIND_LABELS[this.selectedKind]} · R rotate · X delete`;
		}
	}
}
