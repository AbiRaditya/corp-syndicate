/**
 * HudController: corporate status strip, R&D panel and toast queue.
 *
 * Owns three client-side UI surfaces:
 *  1. An always-on dark slate top bar: CREDITS · VAULT [COLLECT] · VALUATION.
 *     COLLECT fires the Economy remote; every EconomyResult repaints the bar.
 *  2. A panel toggled with T listing TECH_TREE entries with live
 *     affordability classification; clicking an affordable entry fires
 *     { action: "tech", techId } and the verdict refreshes the panel + bar.
 *  3. A bottom-right toast queue humanizing ok=false EconomyResults.
 *
 * Pure formatting/classification helpers live in shared/hudFormat (rbxts
 * isolation forbids specs importing client files); everything Roblox-API
 * touching stays in this module, inside functions only.
 */

import { classifyTech, formatCredits, humanizeReason } from "shared/hudFormat";
import type { TechState } from "shared/hudFormat";
import { RemoteName, waitForRemote } from "shared/remotes";
import { techById, TechDef, TECH_TREE } from "shared/tech";
import { ContractsUpdate, EconomyResult } from "shared/types";

// ── Live HUD ────────────────────────────────────────────────────────────────

interface TechRowRefs {
	readonly def: TechDef;
	readonly button: TextButton;
	readonly nameLabel: TextLabel;
	readonly stateLabel: TextLabel;
	readonly descLabel: TextLabel;
}

const GREEN = Color3.fromRGB(140, 255, 170); // matches ContractsHud
const DIM_GREEN = Color3.fromRGB(90, 160, 110);
const BODY = Color3.fromRGB(200, 205, 215);
const MUTED = Color3.fromRGB(120, 126, 140);
const RED = Color3.fromRGB(255, 120, 110);
const GOLD = Color3.fromRGB(255, 220, 120);

const TOAST_LIFETIME_SECONDS = 3.5;
const TOAST_FADE_SECONDS = 0.35;
const TOAST_MAX = 4;

let initialized = false;
let economyRemote: RemoteEvent | undefined;

let banked = 0;
let vault = 0;
let valuation = 0;
let ownedTechs = new Set<string>();

let creditsLabel: TextLabel | undefined;
let valuationLabel: TextLabel | undefined;
let techGui: ScreenGui | undefined;
let toastContainer: Frame | undefined;

const techRows = new Array<TechRowRefs>();
const clickableByTech = new Map<string, boolean>();

function renderBar(): void {
	if (creditsLabel !== undefined) {
		creditsLabel.Text = `CREDITS ${formatCredits(banked)} · VAULT ${formatCredits(vault)}`;
	}
	if (valuationLabel !== undefined) valuationLabel.Text = `VALUATION ${formatCredits(valuation)}`;
}

function stateColor(state: TechState): Color3 {
	switch (state) {
		case "OWNED":
			return DIM_GREEN;
		case "AFFORDABLE":
			return GREEN;
		case "TOO EXPENSIVE":
			return RED;
		default:
			return MUTED; // LOCKED
	}
}

function refreshTechRows(): void {
	for (const row of techRows) {
		const verdict = classifyTech(row.def, ownedTechs, banked);
		row.nameLabel.Text = `${row.def.name} — ${formatCredits(row.def.cost)}`;
		row.stateLabel.Text = verdict.state;
		row.stateLabel.TextColor3 = stateColor(verdict.state);
		row.descLabel.Text =
			verdict.state === "LOCKED" ? `${verdict.label} · ${row.def.description}` : row.def.description;
		row.button.BackgroundColor3 = verdict.clickable ? Color3.fromRGB(26, 34, 42) : Color3.fromRGB(20, 25, 32);
		clickableByTech.set(row.def.id, verdict.clickable);
	}
}

function toggleTechPanel(): void {
	if (techGui === undefined) return;
	techGui.Enabled = !techGui.Enabled;
	refreshTechRows();
}

function pushToast(message: string, color: Color3): void {
	if (toastContainer === undefined) return;
	const toast = new Instance("TextLabel");
	toast.Size = new UDim2(1, 0, 0, 24);
	toast.BackgroundColor3 = Color3.fromRGB(15, 18, 24);
	toast.BackgroundTransparency = 0.2;
	toast.BorderSizePixel = 0;
	toast.Font = Enum.Font.Code;
	toast.TextSize = 13;
	toast.TextColor3 = color;
	toast.TextXAlignment = Enum.TextXAlignment.Left;
	toast.TextTruncate = Enum.TextTruncate.AtEnd;
	toast.Text = ` ${message}`;
	toast.Parent = toastContainer;

	const toasts = toastContainer.GetChildren().filter((child) => child.IsA("TextLabel"));
	while (toasts.size() > TOAST_MAX) {
		toasts.shift()!.Destroy();
	}

	task.delay(TOAST_LIFETIME_SECONDS, () => {
		if (toast.Parent === undefined) return; // already evicted by the cap
		const tween = game.GetService("TweenService").Create(toast, new TweenInfo(TOAST_FADE_SECONDS), {
			TextTransparency: 1,
			BackgroundTransparency: 1,
		});
		tween.Completed.Connect(() => toast.Destroy());
		tween.Play();
	});
}

function onEconomyResult(payload: unknown): void {
	const result = payload as EconomyResult;
	if (result.banked !== undefined) banked = result.banked;
	if (result.vault !== undefined) vault = result.vault;
	if (result.valuation !== undefined) valuation = result.valuation;
	const previous = ownedTechs;
	if (result.unlockedTech !== undefined) ownedTechs = new Set<string>(result.unlockedTech);
	renderBar();
	refreshTechRows();
	if (!result.ok) {
		pushToast(humanizeReason(result.reason), RED);
	} else if (result.action === "collect" && result.collected !== undefined && result.collected > 0) {
		pushToast(`+${formatCredits(result.collected)} credits banked`, GREEN);
	} else if (result.action === "tech") {
		for (const id of ownedTechs) {
			if (!previous.has(id)) pushToast(`RESEARCHED ${techById(id)?.name ?? id}`, GOLD);
		}
	}
}

function makeBarText(parent: Instance, order: number, color: Color3): TextLabel {
	const label = new Instance("TextLabel");
	label.LayoutOrder = order;
	label.AutomaticSize = Enum.AutomaticSize.X;
	label.Size = UDim2.fromOffset(0, 34);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.Code;
	label.TextSize = 15;
	label.TextColor3 = color;
	label.Parent = parent;
	return label;
}

function buildTopBar(playerGui: PlayerGui): void {
	const gui = new Instance("ScreenGui");
	gui.Name = "EconomyTopBar";
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 20;

	const bar = new Instance("Frame");
	bar.AnchorPoint = new Vector2(0.5, 0);
	bar.Position = new UDim2(0.5, 0, 0, 8);
	bar.Size = UDim2.fromOffset(560, 34);
	bar.BackgroundColor3 = Color3.fromRGB(15, 18, 24); // dark slate strip
	bar.BackgroundTransparency = 0.15;
	bar.BorderSizePixel = 0;
	bar.Parent = gui;

	const layout = new Instance("UIListLayout");
	layout.FillDirection = Enum.FillDirection.Horizontal;
	layout.HorizontalAlignment = Enum.HorizontalAlignment.Center;
	layout.VerticalAlignment = Enum.VerticalAlignment.Center;
	layout.SortOrder = Enum.SortOrder.LayoutOrder;
	layout.Padding = new UDim(0, 14);
	layout.Parent = bar;

	const credits = makeBarText(bar, 10, GREEN);
	credits.Text = "CREDITS 0 · VAULT 0";

	const collect = new Instance("TextButton");
	collect.LayoutOrder = 20;
	collect.AutomaticSize = Enum.AutomaticSize.X;
	collect.Size = UDim2.fromOffset(0, 22);
	collect.BackgroundColor3 = Color3.fromRGB(28, 34, 42);
	collect.BorderSizePixel = 0;
	collect.Font = Enum.Font.Code;
	collect.TextSize = 14;
	collect.TextColor3 = GOLD;
	collect.Text = "[COLLECT]";
	collect.Parent = bar;
	collect.Activated.Connect(() => economyRemote?.FireServer({ action: "collect" }));

	const worth = makeBarText(bar, 30, BODY);
	worth.Text = "VALUATION 0";

	gui.Parent = playerGui;
	creditsLabel = credits;
	valuationLabel = worth;
}

function buildTechRow(parent: ScrollingFrame, def: TechDef, order: number): TechRowRefs {
	const button = new Instance("TextButton");
	button.LayoutOrder = order;
	button.Size = new UDim2(1, 0, 0, 58);
	button.BackgroundColor3 = Color3.fromRGB(20, 25, 32);
	button.BackgroundTransparency = 0.1;
	button.BorderSizePixel = 0;
	button.AutoButtonColor = false;
	button.Text = "";
	button.Parent = parent;

	const nameLabel = new Instance("TextLabel");
	nameLabel.Size = new UDim2(1, -130, 0, 16);
	nameLabel.Position = UDim2.fromOffset(8, 5);
	nameLabel.BackgroundTransparency = 1;
	nameLabel.Font = Enum.Font.Code;
	nameLabel.TextSize = 14;
	nameLabel.TextColor3 = BODY;
	nameLabel.TextXAlignment = Enum.TextXAlignment.Left;
	nameLabel.TextTruncate = Enum.TextTruncate.AtEnd;
	nameLabel.Parent = button;

	const stateLabel = new Instance("TextLabel");
	stateLabel.Size = new UDim2(0, 118, 0, 16);
	stateLabel.Position = new UDim2(1, -122, 0, 5);
	stateLabel.BackgroundTransparency = 1;
	stateLabel.Font = Enum.Font.Code;
	stateLabel.TextSize = 13;
	stateLabel.TextXAlignment = Enum.TextXAlignment.Right;
	stateLabel.Parent = button;

	const descLabel = new Instance("TextLabel");
	descLabel.Size = new UDim2(1, -16, 0, 34);
	descLabel.Position = UDim2.fromOffset(8, 21);
	descLabel.BackgroundTransparency = 1;
	descLabel.Font = Enum.Font.Code;
	descLabel.TextSize = 12;
	descLabel.TextWrapped = true;
	descLabel.TextColor3 = MUTED;
	descLabel.TextXAlignment = Enum.TextXAlignment.Left;
	descLabel.TextYAlignment = Enum.TextYAlignment.Top;
	descLabel.Parent = button;

	clickableByTech.set(def.id, false);
	button.Activated.Connect(() => {
		if (clickableByTech.get(def.id) !== true) return;
		economyRemote?.FireServer({ action: "tech", techId: def.id });
	});

	return { def, button, nameLabel, stateLabel, descLabel };
}

function buildTechPanel(playerGui: PlayerGui): void {
	const gui = new Instance("ScreenGui");
	gui.Name = "TechTreePanel";
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 15;
	gui.Enabled = false;

	const frame = new Instance("Frame");
	frame.Size = UDim2.fromOffset(380, 330);
	frame.Position = UDim2.fromOffset(12, 264); // directly under ContractsHud
	frame.BackgroundColor3 = Color3.fromRGB(10, 14, 18);
	frame.BackgroundTransparency = 0.25;
	frame.BorderSizePixel = 0;
	frame.Parent = gui;

	const title = new Instance("TextLabel");
	title.Size = new UDim2(1, -20, 0, 22);
	title.Position = UDim2.fromOffset(10, 6);
	title.BackgroundTransparency = 1;
	title.Font = Enum.Font.Code;
	title.TextSize = 16;
	title.TextColor3 = GREEN;
	title.TextXAlignment = Enum.TextXAlignment.Left;
	title.Text = "R&D TREE  [T]";
	title.Parent = frame;

	const scroll = new Instance("ScrollingFrame");
	scroll.Position = new UDim2(0, 0, 0, 32);
	scroll.Size = new UDim2(1, 0, 1, -36);
	scroll.BackgroundTransparency = 1;
	scroll.BorderSizePixel = 0;
	scroll.ScrollBarThickness = 4;
	scroll.ScrollBarImageColor3 = DIM_GREEN;
	scroll.CanvasSize = UDim2.fromOffset(0, 0);
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y;
	scroll.Parent = frame;

	const list = new Instance("UIListLayout");
	list.SortOrder = Enum.SortOrder.LayoutOrder;
	list.Padding = new UDim(0, 6);
	list.Parent = scroll;

	const padding = new Instance("UIPadding");
	padding.PaddingLeft = new UDim(0, 8);
	padding.PaddingRight = new UDim(0, 12);
	padding.PaddingTop = new UDim(0, 6);
	padding.PaddingBottom = new UDim(0, 6);
	padding.Parent = scroll;

	let order = 0;
	for (const def of TECH_TREE) {
		order += 1;
		techRows.push(buildTechRow(scroll, def, order));
	}

	gui.Parent = playerGui;
	techGui = gui;
}

function buildToastQueue(playerGui: PlayerGui): void {
	const gui = new Instance("ScreenGui");
	gui.Name = "EconomyToasts";
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 30;

	const container = new Instance("Frame");
	container.AnchorPoint = new Vector2(1, 1);
	container.Position = new UDim2(1, -16, 1, -16);
	container.Size = UDim2.fromOffset(300, 200);
	container.BackgroundTransparency = 1;
	container.Parent = gui;

	const layout = new Instance("UIListLayout");
	layout.HorizontalAlignment = Enum.HorizontalAlignment.Right;
	layout.VerticalAlignment = Enum.VerticalAlignment.Bottom;
	layout.Padding = new UDim(0, 6);
	layout.Parent = container;

	gui.Parent = playerGui;
	toastContainer = container;
}

export class HudController {
	/** Wire remotes, input and UI; safe to call once from the client bootstrap. */
	public static init(): void {
		if (initialized) return;
		initialized = true;

		economyRemote = waitForRemote(RemoteName.Economy);
		const playerGui = game.GetService("Players").LocalPlayer.WaitForChild("PlayerGui") as PlayerGui;
		buildTopBar(playerGui);
		buildTechPanel(playerGui);
		buildToastQueue(playerGui);

		economyRemote.OnClientEvent.Connect((payload) => onEconomyResult(payload));

		// The contract feed already carries banked credits; keep CREDITS live
		// between economy responses.
		waitForRemote(RemoteName.Contracts).OnClientEvent.Connect((update) => {
			banked = (update as ContractsUpdate).credits;
			renderBar();
			refreshTechRows();
		});

		game.GetService("UserInputService").InputBegan.Connect((input, gameProcessed) => {
			if (gameProcessed || input.KeyCode !== Enum.KeyCode.T) return;
			toggleTechPanel();
		});

		renderBar();
		refreshTechRows();
	}
}
