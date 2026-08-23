/**
 * TutorialController: the guided onboarding UI (GDD §2.8).
 *
 * Renders server-pushed TutorialView states as a bottom-center card above
 * the hotbar: a title bar with step counter, stacked body lines, an
 * objective hint derived from the current beat's objective.type, a CONTINUE
 * button for manual beats only (action beats are validated server-side from
 * real game events), a SKIP TUTORIAL shortcut, per-beat progress dots and a
 * celebratory done card with RESTART/CLOSE.
 *
 * Beats carrying highlightKind get a world spotlight: the nearest visible
 * part with Attribute "Kind" inside Workspace folders named
 * FactoryVisuals_* is marked with a floating neon marker + "▼ LOOK HERE"
 * BillboardGui and a subtle Highlight outline, re-scanned every 2 s and on
 * LayoutSync. The only client-reported objective is the R keypress during
 * rotate beats.
 *
 * Pure helpers (progressLabel/objectiveHint/dotStates) are exported for the
 * headless specs; everything Roblox-API touching stays inside functions so
 * this module requires cleanly outside Roblox.
 */

import { RemoteName, waitForRemote } from "shared/remotes";
import { TUTORIAL_BEATS } from "shared/tutorial";
import { dotStates, objectiveHint, progressLabel } from "shared/tutorialFormat";
import { NodeKind, TutorialObjective } from "shared/types";

/**
 * Pure helpers re-exported for consumers/tests; rbxts isolation keeps their
 * definitions in shared/tutorialFormat (specs cannot import client files).
 */
export { dotStates, objectiveHint, progressLabel };

/** Wire shape of TutorialSync payloads as sent by TutorialService. */
export interface TutorialView {
	readonly currentIndex: number;
	readonly total: number;
	readonly skipped: boolean;
	readonly beatId: string;
	readonly title: string;
	readonly lines: ReadonlyArray<string>;
	/** Machine kind the client should spotlight, if any. */
	readonly highlightKind?: NodeKind;
	readonly done: boolean;
}

// ── Constants ───────────────────────────────────────────────────────────────

const CARD_WIDTH = 470;
/** Bottom clearance so the card sits just above the 96 px hotbar + margins. */
const HOTBAR_CLEARANCE = 116;
const DONE_CARD_WIDTH = 440;
const DONE_AUTOHIDE_SECONDS = 6;
const SPOTLIGHT_RESCAN_SECONDS = 2;
const SPOTLIGHT_HEIGHT_STUDS = 4.5;
const FACTORY_VISUALS_PREFIX = "FactoryVisuals_";
const DONE_TITLE = "TUTORIAL COMPLETE — good luck, CEO.";

interface Palette {
	readonly bg: Color3;
	readonly strip: Color3;
	readonly edge: Color3;
	readonly text: Color3;
	readonly dim: Color3;
	readonly accent: Color3;
	readonly gold: Color3;
	readonly red: Color3;
}

/** Created lazily so the module never touches Roblox globals at load time. */
function palette(): Palette {
	return {
		bg: Color3.fromRGB(13, 16, 21),
		strip: Color3.fromRGB(24, 28, 34),
		edge: Color3.fromRGB(56, 63, 74),
		text: Color3.fromRGB(205, 210, 218),
		dim: Color3.fromRGB(130, 138, 148),
		accent: Color3.fromRGB(140, 255, 170),
		gold: Color3.fromRGB(255, 220, 120),
		red: Color3.fromRGB(255, 120, 110),
	};
}

// ── UI refs & state ─────────────────────────────────────────────────────────

interface PanelRefs {
	readonly gui: ScreenGui;
	readonly card: Frame;
	readonly stepLabel: TextLabel;
	readonly titleLabel: TextLabel;
	readonly bodyLines: Frame;
	readonly hintLabel: TextLabel;
	readonly continueButton: TextButton;
	readonly objectivePulse: TextLabel;
	readonly skipButton: TextButton;
	readonly dotsFrame: Frame;
	readonly doneCard: Frame;
	readonly restartButton: TextButton;
	readonly closeButton: TextButton;
	dots: Array<Frame>;
}

interface SpotlightRefs {
	readonly marker: Part;
	readonly outline: Highlight;
}

let initialized = false;
let actionRemote: RemoteEvent | undefined;
let currentView: TutorialView | undefined;
let refs: PanelRefs | undefined;
let spotlight: SpotlightRefs | undefined;
let doneHovered = false;

/** Objective of the beat currently on the wire (the view itself omits it). */
function objectiveOf(view: TutorialView): TutorialObjective | undefined {
	for (const beat of TUTORIAL_BEATS) {
		if (beat.id === view.beatId) return beat.objective;
	}
	return undefined;
}

// ── Rendering ───────────────────────────────────────────────────────────────

function renderBodyLines(lines: ReadonlyArray<string>): void {
	if (refs === undefined) return;
	for (const child of refs.bodyLines.GetChildren()) child.Destroy();
	const colors = palette();
	for (let i = 0; i < lines.size(); i++) {
		const label = new Instance("TextLabel");
		label.LayoutOrder = i + 1;
		label.Size = new UDim2(1, 0, 0, 0);
		label.AutomaticSize = Enum.AutomaticSize.Y;
		label.BackgroundTransparency = 1;
		label.Font = Enum.Font.Code;
		label.TextSize = 12;
		label.TextWrapped = true;
		label.TextColor3 = colors.text;
		label.TextXAlignment = Enum.TextXAlignment.Left;
		label.Text = lines[i];
		label.Parent = refs.bodyLines;
	}
}

function renderDots(total: number, index: number): void {
	if (refs === undefined) return;
	const colors = palette();
	if (refs.dots.size() !== total) {
		for (const dot of refs.dots) dot.Destroy();
		refs.dots.clear();
		for (let i = 0; i < total; i++) {
			const dot = new Instance("Frame");
			dot.Size = UDim2.fromOffset(8, 8);
			dot.BackgroundColor3 = colors.dim;
			dot.BackgroundTransparency = 0.55;
			dot.BorderSizePixel = 0;
			const corner = new Instance("UICorner");
			corner.CornerRadius = new UDim(1, 0);
			corner.Parent = dot;
			dot.Parent = refs.dotsFrame;
			refs.dots.push(dot);
		}
	}
	const states = dotStates(index, total);
	for (let i = 0; i < refs.dots.size(); i++) {
		const filled = states[i] === true;
		refs.dots[i].BackgroundColor3 = filled ? colors.accent : colors.dim;
		refs.dots[i].BackgroundTransparency = filled ? 0 : 0.55;
	}
}

function enterDoneMode(): void {
	if (refs === undefined) return;
	refs.card.Visible = false;
	refs.doneCard.Visible = true;
	doneHovered = false;
	task.delay(DONE_AUTOHIDE_SECONDS, () => {
		if (refs !== undefined && refs.doneCard.Visible && !doneHovered && currentView?.done === true) {
			refs.doneCard.Visible = false;
		}
	});
}

function render(): void {
	if (refs === undefined) return;
	const view = currentView;
	// A skipped tutorial ends silently: the player already opted out.
	if (view === undefined || view.skipped) {
		clearSpotlight();
		refs.card.Visible = false;
		refs.doneCard.Visible = false;
		return;
	}
	if (view.done) {
		clearSpotlight();
		enterDoneMode();
		return;
	}
	refs.doneCard.Visible = false;
	refs.card.Visible = true;
	refs.stepLabel.Text = progressLabel(view.currentIndex, view.total);
	refs.titleLabel.Text = view.title;
	renderBodyLines(view.lines);
	const objective = objectiveOf(view);
	const objectiveType = objective?.type ?? "";
	refs.hintLabel.Text = objectiveHint(objectiveType, objective?.kind);
	const manual = objectiveType === "next";
	refs.continueButton.Visible = manual;
	refs.objectivePulse.Visible = !manual;
	renderDots(view.total, view.currentIndex);
	updateSpotlight();
}

// ── Spotlight ───────────────────────────────────────────────────────────────

function findNearestKindPart(nodeKind: NodeKind): BasePart | undefined {
	const workspaceService = game.GetService("Workspace");
	const character = game.GetService("Players").LocalPlayer.Character;
	const root = character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const camera = workspaceService.CurrentCamera;
	const origin = root !== undefined ? root.Position : camera?.CFrame.Position;
	if (origin === undefined) return undefined;

	let best: BasePart | undefined;
	let bestDistance = math.huge;
	for (const child of workspaceService.GetChildren()) {
		if (!child.IsA("Folder")) continue;
		if (child.Name.sub(1, FACTORY_VISUALS_PREFIX.size()) !== FACTORY_VISUALS_PREFIX) continue;
		for (const descendant of child.GetDescendants()) {
			if (!descendant.IsA("BasePart")) continue;
			const attr = descendant.GetAttribute("Kind");
			if (!typeIs(attr, "number") || attr !== (nodeKind as number)) continue;
			if (descendant.Transparency >= 1) continue;
			const distance = origin.sub(descendant.Position).Magnitude;
			if (distance < bestDistance) {
				bestDistance = distance;
				best = descendant;
			}
		}
	}
	return best;
}

function buildSpotlight(target: BasePart): SpotlightRefs {
	const colors = palette();
	const marker = new Instance("Part");
	marker.Name = "TutorialSpotlight";
	marker.Anchored = true;
	marker.CanCollide = false;
	marker.CanQuery = false;
	marker.CanTouch = false;
	marker.Material = Enum.Material.Neon;
	marker.Color = colors.gold;
	marker.Shape = Enum.PartType.Ball;
	marker.Size = new Vector3(1.1, 1.1, 1.1);
	const above = target.Position.add(new Vector3(0, target.Size.Y / 2 + SPOTLIGHT_HEIGHT_STUDS, 0));
	marker.CFrame = new CFrame(above);
	marker.Parent = game.GetService("Workspace");

	const billboard = new Instance("BillboardGui");
	billboard.Adornee = marker;
	billboard.Size = UDim2.fromOffset(150, 30);
	billboard.StudsOffset = new Vector3(0, 1.6, 0);
	billboard.AlwaysOnTop = true;
	billboard.MaxDistance = 400;
	billboard.Parent = marker;

	const tag = new Instance("TextLabel");
	tag.Size = new UDim2(1, 0, 1, 0);
	tag.BackgroundTransparency = 1;
	tag.Font = Enum.Font.Code;
	tag.TextSize = 14;
	tag.TextColor3 = colors.gold;
	tag.TextStrokeTransparency = 0.4;
	tag.Text = "▼ LOOK HERE";
	tag.Parent = billboard;

	const outline = new Instance("Highlight");
	outline.Adornee = target;
	outline.FillTransparency = 0.85;
	outline.OutlineColor = colors.gold;
	outline.OutlineTransparency = 0.15;
	outline.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop;
	outline.Parent = marker;

	// Gentle bob so the marker reads as alive without stealing focus.
	game.GetService("TweenService")
		.Create(marker, new TweenInfo(1.1, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), {
			Position: above.add(new Vector3(0, 0.55, 0)),
		})
		.Play();

	return { marker, outline };
}

function clearSpotlight(): void {
	if (spotlight === undefined) return;
	spotlight.marker.Destroy(); // outline + billboard are descendants
	spotlight = undefined;
}

function updateSpotlight(): void {
	clearSpotlight(); // beat changes and no-match cases both land here
	const view = currentView;
	if (view === undefined || view.done || view.highlightKind === undefined) return;
	const part = findNearestKindPart(view.highlightKind);
	if (part === undefined) return;
	spotlight = buildSpotlight(part);
}

// ── UI construction ─────────────────────────────────────────────────────────

function makeLabel(parent: Instance, size: number, color: Color3): TextLabel {
	const label = new Instance("TextLabel");
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.Code;
	label.TextSize = size;
	label.TextColor3 = color;
	label.Parent = parent;
	return label;
}

/** Builds the beat card: title bar, stacked lines, footer hints, dots. */
function buildCard(
	parent: Instance,
	colors: Palette,
): Omit<PanelRefs, "gui" | "doneCard" | "restartButton" | "closeButton" | "dots"> {
	const card = new Instance("Frame");
	card.Name = "Card";
	card.AnchorPoint = new Vector2(0.5, 1);
	card.Position = new UDim2(0.5, 0, 1, -HOTBAR_CLEARANCE);
	card.Size = UDim2.fromOffset(CARD_WIDTH, 0);
	card.AutomaticSize = Enum.AutomaticSize.Y;
	card.BackgroundColor3 = colors.bg;
	card.BackgroundTransparency = 0.08;
	card.BorderSizePixel = 0;
	card.Visible = false;

	const cardLayout = new Instance("UIListLayout");
	cardLayout.SortOrder = Enum.SortOrder.LayoutOrder;
	cardLayout.Padding = new UDim(0, 4);
	cardLayout.Parent = card;

	const cardCorner = new Instance("UICorner");
	cardCorner.CornerRadius = new UDim(0, 8);
	cardCorner.Parent = card;

	const cardStroke = new Instance("UIStroke");
	cardStroke.Color = colors.edge;
	cardStroke.Thickness = 1;
	cardStroke.Parent = card;

	const pad = new Instance("UIPadding");
	pad.PaddingLeft = new UDim(0, 10);
	pad.PaddingRight = new UDim(0, 10);
	pad.PaddingTop = new UDim(0, 6);
	pad.PaddingBottom = new UDim(0, 8);
	pad.Parent = card;

	// Title bar: step counter · beat title · SKIP TUTORIAL.
	const header = new Instance("Frame");
	header.LayoutOrder = 1;
	header.Size = new UDim2(1, 0, 0, 24);
	header.BackgroundColor3 = colors.strip;
	header.BackgroundTransparency = 0.2;
	header.BorderSizePixel = 0;
	header.Parent = card;

	const headerCorner = new Instance("UICorner");
	headerCorner.CornerRadius = new UDim(0, 6);
	headerCorner.Parent = header;

	const stepLabel = makeLabel(header, 13, colors.gold);
	stepLabel.Size = new UDim2(0, 110, 1, 0);
	stepLabel.Position = UDim2.fromOffset(8, 0);
	stepLabel.TextXAlignment = Enum.TextXAlignment.Left;
	stepLabel.Text = "";

	const titleLabel = makeLabel(header, 13, colors.accent);
	titleLabel.Size = new UDim2(1, -250, 1, 0);
	titleLabel.Position = UDim2.fromOffset(122, 0);
	titleLabel.TextXAlignment = Enum.TextXAlignment.Left;
	titleLabel.TextTruncate = Enum.TextTruncate.AtEnd;
	titleLabel.Text = "";

	const skipButton = new Instance("TextButton");
	skipButton.Size = UDim2.fromOffset(104, 18);
	skipButton.AnchorPoint = new Vector2(1, 0.5);
	skipButton.Position = new UDim2(1, -6, 0.5, 0);
	skipButton.BackgroundColor3 = colors.bg;
	skipButton.BorderSizePixel = 0;
	skipButton.Font = Enum.Font.Code;
	skipButton.TextSize = 11;
	skipButton.TextColor3 = colors.red;
	skipButton.Text = "SKIP TUTORIAL";
	skipButton.Parent = header;

	// Beat title + stacked body lines.
	const beatTitle = makeLabel(card, 16, colors.accent);
	beatTitle.LayoutOrder = 2;
	beatTitle.Size = new UDim2(1, 0, 0, 0);
	beatTitle.AutomaticSize = Enum.AutomaticSize.Y;
	beatTitle.TextWrapped = true;
	beatTitle.TextXAlignment = Enum.TextXAlignment.Left;
	beatTitle.Text = "";

	const bodyLines = new Instance("Frame");
	bodyLines.LayoutOrder = 3;
	bodyLines.Size = new UDim2(1, 0, 0, 0);
	bodyLines.AutomaticSize = Enum.AutomaticSize.Y;
	bodyLines.BackgroundTransparency = 1;
	bodyLines.Parent = card;

	const bodyLayout = new Instance("UIListLayout");
	bodyLayout.SortOrder = Enum.SortOrder.LayoutOrder;
	bodyLayout.Padding = new UDim(0, 3);
	bodyLayout.Parent = bodyLines;

	// Footer: objective hint + CONTINUE button / pulsing objective label.
	const footer = new Instance("Frame");
	footer.LayoutOrder = 4;
	footer.Size = new UDim2(1, 0, 0, 26);
	footer.BackgroundTransparency = 1;
	footer.Parent = card;

	const hintLabel = makeLabel(footer, 12, colors.dim);
	hintLabel.Size = new UDim2(1, -180, 1, 0);
	hintLabel.TextXAlignment = Enum.TextXAlignment.Left;
	hintLabel.TextTruncate = Enum.TextTruncate.AtEnd;
	hintLabel.Text = "";

	const continueButton = new Instance("TextButton");
	continueButton.Size = UDim2.fromOffset(160, 22);
	continueButton.AnchorPoint = new Vector2(1, 0.5);
	continueButton.Position = new UDim2(1, 0, 0.5, 0);
	continueButton.BackgroundColor3 = Color3.fromRGB(26, 34, 42);
	continueButton.BorderSizePixel = 0;
	continueButton.Font = Enum.Font.Code;
	continueButton.TextSize = 13;
	continueButton.TextColor3 = colors.accent;
	continueButton.Text = "CONTINUE ▶";
	continueButton.Visible = false;
	continueButton.Parent = footer;

	const objectivePulse = makeLabel(footer, 12, colors.gold);
	objectivePulse.Size = UDim2.fromOffset(160, 22);
	objectivePulse.AnchorPoint = new Vector2(1, 0.5);
	objectivePulse.Position = new UDim2(1, 0, 0.5, 0);
	objectivePulse.TextXAlignment = Enum.TextXAlignment.Right;
	objectivePulse.TextTruncate = Enum.TextTruncate.AtEnd;
	objectivePulse.Text = "COMPLETE THE OBJECTIVE";
	objectivePulse.Visible = false;

	// Progress dots along the bottom.
	const dotsFrame = new Instance("Frame");
	dotsFrame.LayoutOrder = 5;
	dotsFrame.Size = new UDim2(1, 0, 0, 10);
	dotsFrame.BackgroundTransparency = 1;
	dotsFrame.Parent = card;

	const dotsLayout = new Instance("UIListLayout");
	dotsLayout.FillDirection = Enum.FillDirection.Horizontal;
	dotsLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center;
	dotsLayout.VerticalAlignment = Enum.VerticalAlignment.Center;
	dotsLayout.Padding = new UDim(0, 4);
	dotsLayout.Parent = dotsFrame;

	card.Parent = parent;
	return {
		card,
		stepLabel,
		titleLabel: beatTitle,
		bodyLines,
		hintLabel,
		continueButton,
		objectivePulse,
		skipButton,
		dotsFrame,
	};
}

/** Builds the celebratory done card with RESTART + CLOSE. */
function buildDoneCard(
	parent: Instance,
	colors: Palette,
): { frame: Frame; restartButton: TextButton; closeButton: TextButton } {
	const doneCard = new Instance("Frame");
	doneCard.Name = "DoneCard";
	doneCard.AnchorPoint = new Vector2(0.5, 1);
	doneCard.Position = new UDim2(0.5, 0, 1, -HOTBAR_CLEARANCE);
	doneCard.Size = UDim2.fromOffset(DONE_CARD_WIDTH, 120);
	doneCard.BackgroundColor3 = colors.bg;
	doneCard.BackgroundTransparency = 0.06;
	doneCard.BorderSizePixel = 0;
	doneCard.Visible = false;

	const corner = new Instance("UICorner");
	corner.CornerRadius = new UDim(0, 10);
	corner.Parent = doneCard;

	const stroke = new Instance("UIStroke");
	stroke.Color = colors.gold;
	stroke.Thickness = 1.5;
	stroke.Transparency = 0.35;
	stroke.Parent = doneCard;

	const layout = new Instance("UIListLayout");
	layout.SortOrder = Enum.SortOrder.LayoutOrder;
	layout.HorizontalAlignment = Enum.HorizontalAlignment.Center;
	layout.VerticalAlignment = Enum.VerticalAlignment.Center;
	layout.Padding = new UDim(0, 10);
	layout.Parent = doneCard;

	const title = makeLabel(doneCard, 17, colors.gold);
	title.LayoutOrder = 1;
	title.Size = new UDim2(1, -24, 0, 22);
	title.TextWrapped = true;
	title.Text = DONE_TITLE;

	const buttons = new Instance("Frame");
	buttons.LayoutOrder = 2;
	buttons.Size = new UDim2(0, DONE_CARD_WIDTH - 80, 0, 26);
	buttons.BackgroundTransparency = 1;
	buttons.Parent = doneCard;

	const buttonsLayout = new Instance("UIListLayout");
	buttonsLayout.FillDirection = Enum.FillDirection.Horizontal;
	buttonsLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center;
	buttonsLayout.VerticalAlignment = Enum.VerticalAlignment.Center;
	buttonsLayout.Padding = new UDim(0, 14);
	buttonsLayout.Parent = buttons;

	const restartButton = new Instance("TextButton");
	restartButton.Size = UDim2.fromOffset(130, 26);
	restartButton.BackgroundColor3 = Color3.fromRGB(26, 34, 42);
	restartButton.BorderSizePixel = 0;
	restartButton.Font = Enum.Font.Code;
	restartButton.TextSize = 14;
	restartButton.TextColor3 = colors.accent;
	restartButton.Text = "RESTART";
	restartButton.Parent = buttons;

	const closeButton = new Instance("TextButton");
	closeButton.Size = UDim2.fromOffset(130, 26);
	closeButton.BackgroundColor3 = Color3.fromRGB(26, 34, 42);
	closeButton.BorderSizePixel = 0;
	closeButton.Font = Enum.Font.Code;
	closeButton.TextSize = 14;
	closeButton.TextColor3 = colors.dim;
	closeButton.Text = "CLOSE";
	closeButton.Parent = buttons;

	doneCard.Parent = parent;
	return { frame: doneCard, restartButton, closeButton };
}

function buildUi(playerGui: PlayerGui): PanelRefs {
	const colors = palette();
	const gui = new Instance("ScreenGui");
	gui.Name = "TutorialOverlay";
	gui.ResetOnSpawn = false;
	gui.DisplayOrder = 25;
	gui.Parent = playerGui;

	const cardRefs = buildCard(gui, colors);
	const doneRefs = buildDoneCard(gui, colors);

	return {
		gui,
		...cardRefs,
		doneCard: doneRefs.frame,
		restartButton: doneRefs.restartButton,
		closeButton: doneRefs.closeButton,
		dots: new Array<Frame>(),
	};
}

// ── Wiring ──────────────────────────────────────────────────────────────────

export class TutorialController {
	/** Wire remotes, input and UI; safe to call once from the client bootstrap. */
	public static init(): void {
		if (initialized) return;
		initialized = true;

		actionRemote = waitForRemote(RemoteName.TutorialAction);
		refs = buildUi(game.GetService("Players").LocalPlayer.WaitForChild("PlayerGui") as PlayerGui);

		waitForRemote(RemoteName.TutorialSync).OnClientEvent.Connect((payload) => {
			currentView = payload as TutorialView;
			render();
		});

		// New geometry may have appeared under an active highlight beat.
		waitForRemote(RemoteName.LayoutSync).OnClientEvent.Connect(() => {
			updateSpotlight();
		});

		refs.skipButton.Activated.Connect(() => actionRemote?.FireServer({ action: "skip" }));
		refs.continueButton.Activated.Connect(() => actionRemote?.FireServer({ action: "next" }));
		refs.restartButton.Activated.Connect(() => actionRemote?.FireServer({ action: "restart" }));
		refs.closeButton.Activated.Connect(() => {
			if (refs !== undefined) refs.doneCard.Visible = false;
		});
		refs.doneCard.MouseEnter.Connect(() => {
			doneHovered = true;
		});
		refs.doneCard.MouseLeave.Connect(() => {
			doneHovered = false;
		});

		// Rotate beats are the only client-reported objectives (GDD §2.8).
		game.GetService("UserInputService").InputBegan.Connect((input, gameProcessed) => {
			if (gameProcessed || input.KeyCode !== Enum.KeyCode.R) return;
			const view = currentView;
			if (view === undefined || view.done) return;
			if (objectiveOf(view)?.type !== "rotate") return;
			actionRemote?.FireServer({ action: "rotate" });
		});

		task.spawn(() => {
			while (true) {
				task.wait(SPOTLIGHT_RESCAN_SECONDS);
				updateSpotlight();
			}
		});

		// Pulse the objective label while an action beat is pending.
		game.GetService("TweenService")
			.Create(
				refs.objectivePulse,
				new TweenInfo(0.7, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true),
				{ TextTransparency: 0.65 },
			)
			.Play();
	}
}
