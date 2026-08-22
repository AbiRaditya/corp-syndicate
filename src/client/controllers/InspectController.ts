/**
 * InspectController: click a machine on your plot → a right-side panel with
 * its live kind/state/buffers/config, re-polled every 0.5s while open.
 *
 * Client-owned UI only: the server validates every Inspect request against
 * the caller's plot (RemoteGuard → BuildService.inspect), so this module
 * trusts nothing — a not-ok verdict (empty ground, foreign plot) simply
 * closes the panel. Clicks are raycast from the camera through the mouse
 * onto the y=0 ground plane and snapped to the shared 4-stud grid; the cell
 * travels to the server in WORLD coordinates, with the plot-local round
 * trip kept explicit (local = world − originX, send local + originX).
 */

import { CELL_SIZE } from "shared/constants";
import { RemoteName, waitForRemote } from "shared/remotes";
import { InspectView, MachineState, NodeConfig, NodeKind, PlotAssignment } from "shared/types";

/** Server echoes the request tag back on every inspect payload. */
interface InspectResponse extends InspectView {
	readonly tag?: number;
}

interface Cell {
	readonly x: number;
	readonly z: number;
}

interface PanelRefs {
	readonly gui: ScreenGui;
	readonly kindValue: TextLabel;
	readonly stateValue: TextLabel;
	readonly configValue: TextLabel;
	readonly buffersValue: TextLabel;
}

const POLL_SECONDS = 0.5;
const PANEL_WIDTH = 320;
const PANEL_HEIGHT = 250;

const STATE_COLORS: ReadonlyMap<number, Color3> = new Map<number, Color3>([
	[MachineState.Idle, Color3.fromRGB(160, 160, 160)],
	[MachineState.Starved, Color3.fromRGB(255, 200, 40)],
	[MachineState.Processing, Color3.fromRGB(60, 255, 100)],
	[MachineState.Blocked, Color3.fromRGB(255, 60, 60)],
]);

function kindName(kind: number): string {
	switch (kind) {
		case NodeKind.Extractor:
			return "Extractor";
		case NodeKind.Conveyor:
			return "Conveyor";
		case NodeKind.Processor:
			return "Processor";
		case NodeKind.Assembler:
			return "Assembler";
		case NodeKind.SmartSplitter:
			return "SmartSplitter";
		case NodeKind.OverflowValve:
			return "OverflowValve";
		case NodeKind.LoadBalancer:
			return "LoadBalancer";
		case NodeKind.DeliveryTerminal:
			return "DeliveryTerminal";
		default:
			return `Unknown(${kind})`;
	}
}

function stateName(state: number): string {
	switch (state) {
		case MachineState.Starved:
			return "Starved";
		case MachineState.Processing:
			return "Processing";
		case MachineState.Blocked:
			return "Blocked";
		default:
			return "Idle";
	}
}

function stateColor(state: number): Color3 {
	return STATE_COLORS.get(state) ?? STATE_COLORS.get(MachineState.Idle)!;
}

/** JSON-ish one-line rendering of the node's config echo. */
function configLine(config: NodeConfig | undefined): string {
	if (config === undefined) return "{}";
	const parts = new Array<string>();
	if (config.extractedItem !== undefined) parts.push(`extractedItem:${config.extractedItem}`);
	if (config.extractInterval !== undefined) parts.push(`extractInterval:${config.extractInterval}`);
	if (config.speed !== undefined) parts.push(`speed:${string.format("%.2f", config.speed)}`);
	if (config.recipeId !== undefined) parts.push(`recipeId:${config.recipeId}`);
	if (config.defaultSide !== undefined) parts.push(`defaultSide:${config.defaultSide}`);
	if (config.rules !== undefined) parts.push(`rules:${config.rules.size()}`);
	return `{${parts.join(", ")}}`;
}

/** Camera→mouse ray intersected with the y=0 ground plane; undefined when pointing away. */
function groundHit(): Vector3 | undefined {
	const camera = game.GetService("Workspace").CurrentCamera;
	if (camera === undefined) return undefined;
	const mouse = game.GetService("UserInputService").GetMouseLocation();
	const ray = camera.ViewportPointToRay(mouse.X, mouse.Y);
	if (ray.Direction.Y >= -1e-6) return undefined;
	const t = -ray.Origin.Y / ray.Direction.Y;
	return ray.Origin.add(ray.Direction.mul(t));
}

function snapToCell(studX: number, studZ: number): Cell {
	return { x: math.floor(studX / CELL_SIZE), z: math.floor(studZ / CELL_SIZE) };
}

function makeRow(parent: Frame, initialText: string, y: number, height: number, color: Color3): TextLabel {
	const row = new Instance("TextLabel");
	row.Size = new UDim2(1, -16, 0, height);
	row.Position = UDim2.fromOffset(8, y);
	row.BackgroundTransparency = 1;
	row.Font = Enum.Font.Code;
	row.TextSize = 14;
	row.TextXAlignment = Enum.TextXAlignment.Left;
	row.TextYAlignment = Enum.TextYAlignment.Top;
	row.TextWrapped = true;
	row.TextColor3 = color;
	row.Text = initialText;
	row.Parent = parent;
	return row;
}

function buildPanel(playerGui: PlayerGui, onClose: () => void): PanelRefs {
	const gui = new Instance("ScreenGui");
	gui.Name = "InspectPanel";
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 10;
	gui.Enabled = false;

	const frame = new Instance("Frame");
	frame.Size = UDim2.fromOffset(PANEL_WIDTH, PANEL_HEIGHT);
	frame.AnchorPoint = new Vector2(1, 0.5);
	frame.Position = new UDim2(1, -16, 0.5, 0);
	frame.BackgroundColor3 = Color3.fromRGB(24, 26, 31);
	frame.BackgroundTransparency = 0.15;
	frame.BorderSizePixel = 0;
	frame.Parent = gui;

	const title = makeRow(frame, "MACHINE INSPECTOR", 6, 22, Color3.fromRGB(140, 255, 170));
	title.TextSize = 16;

	const close = new Instance("TextButton");
	close.Size = UDim2.fromOffset(24, 24);
	close.Position = new UDim2(1, -28, 0, 4);
	close.BackgroundTransparency = 1;
	close.Font = Enum.Font.Code;
	close.TextSize = 18;
	close.TextColor3 = Color3.fromRGB(220, 220, 220);
	close.Text = "×";
	close.Parent = frame;
	close.Activated.Connect(onClose);

	const kindValue = makeRow(frame, "KIND  —", 32, 16, Color3.fromRGB(200, 205, 215));
	const stateValue = makeRow(frame, "STATE —", 50, 16, Color3.fromRGB(200, 205, 215));
	const configValue = makeRow(frame, "CONFIG {}", 68, 32, Color3.fromRGB(200, 205, 215));
	const buffersHeader = makeRow(frame, "BUFFERS", 104, 14, Color3.fromRGB(120, 126, 140));
	buffersHeader.TextSize = 12;
	const buffersValue = makeRow(frame, "", 120, 120, Color3.fromRGB(170, 230, 190));
	buffersValue.Font = Enum.Font.Code;

	gui.Parent = playerGui;

	return { gui, kindValue, stateValue, configValue, buffersValue };
}

let initialized = false;
let originX = 0;
let panel: PanelRefs | undefined;
let inspectRemote: RemoteEvent | undefined;
let currentCell: Cell | undefined;
let pendingCell: Cell | undefined;
let nextTag = 0;
let activeTag: number | undefined;
let pollAccumulator = 0;

function closePanel(): void {
	if (panel === undefined) return;
	panel.gui.Enabled = false;
	currentCell = undefined;
	pendingCell = undefined;
	activeTag = undefined;
	pollAccumulator = 0;
}

function sendRequest(cell: Cell): void {
	if (inspectRemote === undefined) return;
	nextTag += 1;
	activeTag = nextTag;
	// Server expects WORLD cell coords: local = world − originX, send local + originX.
	const plotLocalX = cell.x - originX;
	const worldCellX = plotLocalX + originX;
	inspectRemote.FireServer(worldCellX, cell.z, activeTag);
}

function onResponse(response: InspectResponse): void {
	if (panel === undefined || response.tag !== activeTag) return; // stale or mismatched reply
	if (response.ok !== true) {
		closePanel(); // clicked empty ground / a cell we don't own
		return;
	}
	// First response promotes the pending click cell; poll responses keep the open one.
	const cell = pendingCell ?? currentCell;
	pendingCell = undefined;
	currentCell = cell;
	pollAccumulator = 0;
	panel.gui.Enabled = true;
	const state = response.state ?? MachineState.Idle;
	panel.kindValue.Text = `KIND  ${response.kind !== undefined ? kindName(response.kind) : "—"}`;
	panel.stateValue.Text = `STATE ${stateName(state)}`;
	panel.stateValue.TextColor3 = stateColor(state);
	panel.configValue.Text = `CONFIG ${configLine(response.config)}`;
	panel.buffersValue.Text = response.buffers ?? "";
}

export class InspectController {
	/** Wire remotes + input; safe to call once from the client bootstrap. */
	public static init(): void {
		if (initialized) return;
		initialized = true;

		inspectRemote = waitForRemote(RemoteName.Inspect);
		panel = buildPanel(game.GetService("Players").LocalPlayer.WaitForChild("PlayerGui") as PlayerGui, closePanel);

		waitForRemote(RemoteName.PlotAssignment).OnClientEvent.Connect((assignment) => {
			originX = (assignment as PlotAssignment).originX;
		});

		inspectRemote.OnClientEvent.Connect((payload) => onResponse(payload as InspectResponse));

		const userInput = game.GetService("UserInputService");
		userInput.InputBegan.Connect((input, gameProcessed) => {
			if (input.UserInputType === Enum.UserInputType.MouseButton1 && !gameProcessed) {
				const hit = groundHit();
				if (hit === undefined) {
					closePanel(); // clicked sky — nothing to inspect
					return;
				}
				pendingCell = snapToCell(hit.X, hit.Z);
				sendRequest(pendingCell);
			} else if (input.KeyCode === Enum.KeyCode.Escape) {
				closePanel();
			}
		});

		// Poll refresh: re-request the open cell every POLL_SECONDS while visible.
		game.GetService("RunService").Heartbeat.Connect((dt) => {
			if (panel?.gui.Enabled !== true || currentCell === undefined) return;
			pollAccumulator += dt;
			if (pollAccumulator >= POLL_SECONDS) {
				pollAccumulator = 0;
				sendRequest(currentCell);
			}
		});
	}
}
