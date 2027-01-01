/**
 * Everything on screen while playing, lettered straight onto the street without boxes around it. What matters now is
 * there, and the rest goes away by itself. The round buttons are for thumbs, and the keys show while they are new.
 */

import { isCalm } from "client/combat/comfort";
import { openScreen } from "client/ui/curtain";
import { BAD, BRASS, CREAM, FADED, HEADING, INK, isCompact, STRONG } from "client/ui/family/theme";
import { focus, LAMP, Pictured, pose } from "client/ui/likeness";
import { edged, keyCap, outline, pad, plate, round, words } from "client/ui/plates";
import { FighterView } from "client/world";
import { GunId, isGun, WeaponId, WEAPONS } from "shared/combat/weapons";
import { MAX_HEALTH } from "shared/config/balance";
import { PARTS } from "shared/family/wardrobe/outfit";

const Debris = game.GetService("Debris");
const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const StarterGui = game.GetService("StarterGui");
const TweenService = game.GetService("TweenService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

const STEEL = Color3.fromRGB(164, 190, 206);
const HURT = Color3.fromRGB(226, 78, 58);
const MOST_PIPS = 3;
const STRUCK_SECONDS = 0.7;
/** With less than this, health is red. */
const LOW = 0.3;
const SWIFT = new TweenInfo(0.2, Enum.EasingStyle.Quad, Enum.EasingDirection.Out);

/**
 * Where the Boss is, as far as the controls go. A quiet job is one without fighting, and sneaking is what comes before
 * a fight that nobody has to start. At the bag there is somebody to hit, and nobody to be afraid of.
 */
export type Setting = "fight" | "sneak" | "quiet job" | "home" | "bag" | "strip" | "wheel" | "rolling";
type Hint = readonly [string, string];
const ORDERS: Hint = ["1 2", "Give orders"];
const RUN: Hint = ["Shift", "Run"];
const KEYS: Record<Setting | "gun" | "order", ReadonlyArray<Hint>> = {
	fight: [["Click", "Strike, hold for a heavy one"], ["Right click", "Guard"], ["F", "Sidestep"], ORDERS],
	sneak: [["Z", "Toss something"], ["Shift", "Run. They hear that"], ["Click", "Strike"], ORDERS],
	gun: [
		["Click", "Fire"],
		["Right click", "Aim"],
		["R", "Reload"],
		["Q", "Other shoulder"],
		["V", "Put it away"],
	],
	"quiet job": [RUN, ORDERS, ["G", "Call everyone back"]],
	home: [["T", "Raids"], RUN, ORDERS],
	bag: [
		["Click", "Strike, hold for a heavy one"],
		["F", "Sidestep"],
	],
	strip: [["T", "Raids"], RUN],
	wheel: [
		["W", "Gas"],
		["S", "Brake, then reverse"],
		["A D", "Steer"],
		["Space", "Handbrake"],
		["H L", "Horn and lights"],
	],
	/** A car without an engine has no gas, and nothing to back up with. */
	rolling: [
		["S", "Brake"],
		["A D", "Steer"],
		["Space", "Handbrake"],
	],
	/** Fighting waits while an order is being aimed, so its keys are not shown either. */
	order: [
		["Click", "Choose"],
		["Right click", "Never mind"],
	],
};
const MOST_KEYS = 5;
/** Keys show this long, and only this often. After that they are known. */
const KEY_SECONDS = 9;
const KEY_TIMES = 3;
const PATIENCE = 45;
/** At home, what could be done next is said and then left alone. */
const ADVICE_SECONDS = 14;

export interface CrewCard {
	readonly name: string;
	readonly health: number;
	readonly weapon: WeaponId;
	readonly status: string;
	readonly problem: string;
	readonly selected: boolean;
	readonly out: boolean;
}

type Spot = readonly [number, number, number];

/** Whose face goes with a name. */
export interface Known {
	readonly name: string;
	readonly person: Pictured;
}

interface Portrait {
	readonly button: TextButton;
	readonly weapon: TextButton;
	readonly name: TextLabel;
	readonly line: TextLabel;
	readonly bar: Frame;
	readonly edge: UIStroke;
	readonly print: ViewportFrame;
	readonly key: TextLabel;
}

/** A thin bar with a dark edge. The fill comes back. */
function bar(parent: Instance, position: UDim2, size: UDim2): Frame {
	const back = new Instance("Frame");
	back.Position = position;
	back.Size = size;
	back.BackgroundColor3 = INK;
	back.BackgroundTransparency = 0.35;
	back.BorderSizePixel = 0;
	back.Parent = parent;
	outline(back, INK, 1.5).Transparency = 0.35;
	const fill = new Instance("Frame");
	fill.Size = UDim2.fromScale(1, 1);
	fill.BackgroundColor3 = CREAM;
	fill.BorderSizePixel = 0;
	fill.Parent = back;
	return fill;
}

/** How full each bar was last time, so nothing moves that has not changed. */
const filled = new Map<Frame, number>();

function fillTo(fill: Frame, share: number): void {
	if (filled.get(fill) === share) return;
	filled.set(fill, share);
	const size = UDim2.fromScale(math.clamp(share, 0, 1), 1);
	fill.BackgroundColor3 = share <= LOW ? HURT : CREAM;
	if (isCalm()) fill.Size = size;
	else TweenService.Create(fill, SWIFT, { Size: size }).Play();
}

/** A line of its own over the street. */
function banner(parent: Instance, name: string, size: number, font = STRONG): TextLabel {
	const label = words(parent, name, size, font);
	label.AnchorPoint = new Vector2(0.5, 0);
	label.TextXAlignment = Enum.TextXAlignment.Center;
	label.Visible = false;
	edged(label, 1.3);
	return label;
}

/** Somebody's photograph, and beside it their name and what they hold or do. */
const CARD = { width: 158, height: 62, photo: 50, gap: 8 };

export class Hud {
	private readonly gui = new Instance("ScreenGui");
	private readonly contextPlate = plate(this.gui, "Context", "", 16);
	private readonly firePlate = plate(this.gui, "Fire", "Strike", 16);
	public readonly context = this.contextPlate.button;
	public readonly fire = this.firePlate.button;
	public readonly step = this.roundButton("Step", "Step");
	public readonly draw = this.roundButton("Draw", "Gun");
	public readonly aim = this.roundButton("Aim", "Guard");
	public readonly reload = this.roundButton("Reload", "Reload");
	public readonly shoulder = this.roundButton("Shoulder", "Swap");
	public readonly run = this.roundButton("Run", "Run");
	public readonly toss = this.roundButton("Toss", "Toss");
	private readonly crew = new Instance("Frame");
	public readonly portraits: ReadonlyArray<Portrait> = [this.portrait(1), this.portrait(2)];
	public readonly regroup = plate(this.gui, "Regroup", "Regroup", 16).button;
	/** Stops aiming an order, and leaves the recruit to what they were doing. */
	public readonly cancel = plate(this.gui, "CancelOrder", "Cancel", 17).button;
	/** Sends everyone who is ready. */
	private readonly goPlate = plate(this.gui, "Go", "Go", 18);
	public readonly go = this.goPlate.button;
	private wheelOpen = false;
	private litUntil = 0;
	/** What is asked of the Boss, and how it is going. */
	private readonly task = new Instance("Frame");
	private readonly message = words(this.task, "Message", 20, STRONG);
	private readonly progress = words(this.task, "Headline", 16, STRONG, FADED);
	private saidAt = os.clock();
	/** The way into the back room. */
	public readonly room = plate(this.gui, "BackRoom", "Back room", 16).button;
	private readonly roomKey = keyCap(this.room, "B", 13);
	private menus = false;
	private readonly keys = new Instance("Frame");
	private readonly keyRows = new Array<{ row: Frame; cap: TextLabel; word: TextLabel }>();
	private readonly keysSeen = new Map<string, number>();
	private keysShown = "";
	private keysFor = 0;
	private keysFrom = 0;
	private keysUntil: number | undefined;
	private pressedAt = 0;
	private readonly hint = banner(this.gui, "Hint", 20);
	private readonly lesson = banner(this.gui, "Lesson", 34, HEADING);
	private readonly crosshair = new Instance("Frame");
	private readonly blocked = words(this.gui, "Blocked", 26, STRONG, HURT);
	private readonly status = new Instance("Frame");
	public readonly weapon = new Instance("TextButton");
	private readonly healthBar = bar(this.status, new UDim2(0, 0, 1, -10), new UDim2(1, 0, 0, 10));
	private readonly armorBar = bar(this.status, new UDim2(0, 0, 1, -17), new UDim2(1, 0, 0, 4));
	private readonly healthText = words(this.status, "Health", 24, HEADING);
	private readonly ammo = words(this.status, "Ammo", 46, HEADING);
	private readonly reserve = words(this.status, "Reserve", 20, STRONG, FADED);
	private readonly pips = new Array<Frame>();
	private whole = true;
	private readonly struck = new Instance("Frame");
	private readonly threat = new Instance("Frame");
	private threatFrom: Vector3 | undefined;
	private threatUntil = 0;
	private struckFrom: Vector3 | undefined;
	private struckAt = 0;
	private gunOut = false;
	private gun: GunId | undefined;
	private readonly work = new Instance("Frame");
	private readonly workFill = new Instance("Frame");
	private readonly contextKey = keyCap(this.context, "E", 20);
	private readonly contextWords = words(this.context, "Words", 22, HEADING);
	private carrying = false;
	private setting: Setting = "home";
	private ordering = false;
	/** There is something to do with the action button. */
	private ready = false;
	/** Who is drawn in each photograph, and the figure to take out again. */
	private faces: ReadonlyArray<Known> = [];
	private readonly drawn = new Map<number, { look: string; figure: Model }>();

	constructor() {
		this.gui.Name = "StreetHud";
		this.gui.ResetOnSpawn = false;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		this.fire.AnchorPoint = new Vector2(1, 1);
		this.cancel.AnchorPoint = new Vector2(1, 1);
		this.roundOff(this.fire);

		this.task.Name = "Task";
		this.task.BackgroundTransparency = 1;
		this.task.Parent = this.gui;
		const lines = new Instance("UIListLayout");
		lines.SortOrder = Enum.SortOrder.LayoutOrder;
		lines.Padding = new UDim(0, 1);
		lines.Parent = this.task;
		[this.message, this.progress].forEach((label, index) => {
			label.LayoutOrder = index;
			label.Size = UDim2.fromScale(1, 0);
			label.AutomaticSize = Enum.AutomaticSize.Y;
			label.TextWrapped = true;
			label.TextYAlignment = Enum.TextYAlignment.Top;
			edged(label);
		});

		// The thumb hides the button itself, so on a phone this is in the middle of the screen.
		this.work.Name = "Work";
		this.work.AnchorPoint = new Vector2(0.5, 0);
		this.work.Size = UDim2.fromOffset(170, 7);
		this.work.BackgroundColor3 = INK;
		this.work.BackgroundTransparency = 0.35;
		this.work.BorderSizePixel = 0;
		this.work.Visible = false;
		this.work.Parent = this.gui;
		this.workFill.BackgroundColor3 = BRASS;
		this.workFill.BorderSizePixel = 0;
		this.workFill.Parent = this.work;
		edged(this.contextWords, 1.2);

		this.hint.Size = new UDim2(0.6, 0, 0, 30);
		this.hint.Position = new UDim2(0.5, 0, 0.5, 34);
		this.lesson.Size = new UDim2(0.8, 0, 0, 54);
		this.lesson.TextColor3 = BRASS;

		this.crosshair.Name = "Dot";
		this.crosshair.Size = UDim2.fromOffset(6, 6);
		this.crosshair.Position = UDim2.fromScale(0.5, 0.5);
		this.crosshair.AnchorPoint = new Vector2(0.5, 0.5);
		this.crosshair.BorderSizePixel = 0;
		this.crosshair.Visible = false;
		this.crosshair.Parent = this.gui;
		round(this.crosshair, new UDim(0.5, 0));
		outline(this.crosshair, INK, 1.5).Transparency = 0.3;
		this.blocked.Text = "X";
		this.blocked.TextXAlignment = Enum.TextXAlignment.Center;
		this.blocked.Size = UDim2.fromOffset(30, 30);
		this.blocked.Position = UDim2.fromScale(0.5, 0.5);
		this.blocked.AnchorPoint = new Vector2(0.5, 0.5);
		this.blocked.Visible = false;
		edged(this.blocked);

		this.buildStatus();
		this.buildKeys();

		this.struck.Name = "Struck";
		this.struck.Size = UDim2.fromOffset(240, 240);
		this.struck.Position = UDim2.fromScale(0.5, 0.5);
		this.struck.AnchorPoint = new Vector2(0.5, 0.5);
		this.struck.BackgroundTransparency = 1;
		this.struck.Visible = false;
		this.struck.Parent = this.gui;
		const edge = new Instance("Frame");
		edge.Name = "Edge";
		edge.AnchorPoint = new Vector2(0.5, 0);
		edge.Position = UDim2.fromScale(0.5, 0);
		edge.BackgroundColor3 = HURT;
		edge.BorderSizePixel = 0;
		edge.Parent = this.struck;
		round(edge, new UDim(0.5, 0));
		this.threat.Name = "Threat";
		this.threat.Size = UDim2.fromOffset(300, 300);
		this.threat.Position = UDim2.fromScale(0.5, 0.5);
		this.threat.AnchorPoint = new Vector2(0.5, 0.5);
		this.threat.BackgroundTransparency = 1;
		this.threat.Visible = false;
		this.threat.Parent = this.gui;
		const arrow = words(this.threat, "Arrow", 38, STRONG, HURT);
		arrow.AnchorPoint = new Vector2(0.5, 0);
		arrow.Position = UDim2.fromScale(0.5, 0);
		arrow.Size = UDim2.fromOffset(44, 40);
		arrow.TextXAlignment = Enum.TextXAlignment.Center;
		arrow.Text = "▲";
		edged(arrow);
		RunService.RenderStepped.Connect(() => this.turnStruck());

		this.crew.Name = "Crew";
		this.crew.BackgroundTransparency = 1;
		this.crew.Parent = this.gui;

		UserInputService.InputBegan.Connect(() => (this.pressedAt = os.clock()));
		this.layout();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(() => this.layout());
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(() => this.layout());
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		// No tools in this game, and the number keys pick recruits.
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false);
	}

	/** The Boss: what is in hand, how much is in it, and health under both. */
	private buildStatus(): void {
		const { status, weapon, healthText, ammo, reserve } = this;
		status.Name = "Boss";
		status.BackgroundTransparency = 1;
		status.Parent = this.gui;
		this.armorBar.BackgroundColor3 = STEEL;
		weapon.Name = "Weapon";
		weapon.BackgroundTransparency = 1;
		weapon.FontFace = HEADING;
		weapon.TextColor3 = CREAM;
		weapon.Text = "";
		weapon.Parent = status;
		edged(weapon);
		for (const label of [healthText, ammo, reserve]) {
			label.TextYAlignment = Enum.TextYAlignment.Bottom;
			edged(label);
		}
		for (let i = 0; i < MOST_PIPS; i++) {
			const pip = new Instance("Frame");
			pip.Name = `Pip${i + 1}`;
			pip.Size = UDim2.fromOffset(20, 6);
			pip.BorderSizePixel = 0;
			pip.Parent = status;
			outline(pip, INK, 1).Transparency = 0.35;
			this.pips.push(pip);
		}
	}

	/** One key and what it does, a line each, over the health. */
	private buildKeys(): void {
		const { keys } = this;
		keys.Name = "Keys";
		keys.BackgroundTransparency = 1;
		keys.Size = UDim2.fromOffset(360, 0);
		keys.AnchorPoint = new Vector2(1, 1);
		keys.Parent = this.gui;
		for (let i = 0; i < MOST_KEYS; i++) {
			const row = new Instance("Frame");
			row.Name = `Row${i + 1}`;
			row.BackgroundTransparency = 1;
			row.AnchorPoint = new Vector2(0, 1);
			row.Size = new UDim2(1, 0, 0, 30);
			row.Parent = keys;
			const across = new Instance("UIListLayout");
			across.FillDirection = Enum.FillDirection.Horizontal;
			across.HorizontalAlignment = Enum.HorizontalAlignment.Right;
			across.VerticalAlignment = Enum.VerticalAlignment.Center;
			across.SortOrder = Enum.SortOrder.LayoutOrder;
			across.Padding = new UDim(0, 9);
			across.Parent = row;
			const word = words(row, "Word", 18, STRONG);
			word.AutomaticSize = Enum.AutomaticSize.X;
			word.Size = UDim2.fromScale(0, 1);
			edged(word);
			const cap = keyCap(row, "", 15);
			cap.LayoutOrder = 1;
			this.keyRows.push({ row, cap, word });
		}
	}

	/** Away for as long as anybody wants it to be. `who` is whoever asks. */
	public setShown(on: boolean, who: string): void {
		if (on) this.unwanted.delete(who);
		else this.unwanted.add(who);
		openScreen(this.gui, this.unwanted.size() === 0);
	}
	private readonly unwanted = new Set<string>();

	public isTouch(): boolean {
		return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	}

	public setContext(text: string, ready: boolean, hold = false): void {
		const how = hold ? "Hold: " : "";
		this.context.Text = this.isTouch() ? `${how}${text.lower()}` : "";
		this.contextWords.Text = hold ? `${text}<font size="16" color="#dbc9a6">   hold</font>` : text;
		this.ready = ready;
		this.showContext();
	}

	/** A button that does nothing is only in the way, and so is this one while an order is being aimed. */
	private showContext(): void {
		this.context.Visible = this.ready && !this.ordering;
	}

	/** How far along the action is, 0 to 1, or undefined when nothing is being done. */
	public setProgress(share: number | undefined): void {
		this.work.Visible = share !== undefined;
		this.workFill.Size = UDim2.fromScale(share ?? 0, 1);
	}

	public setRun(on: boolean, allowed: boolean): void {
		this.run.Text = on && allowed ? "Running" : "Run";
		this.run.TextColor3 = on && allowed ? BRASS : CREAM;
		this.run.TextTransparency = allowed ? 0 : 0.6;
	}

	/** From 0, just tossed, to 1, ready for the next. */
	public setToss(share: number): void {
		const ready = share >= 1;
		this.toss.TextTransparency = ready ? 0 : 0.6;
		this.toss.BackgroundTransparency = ready ? 0.4 : 0.7;
	}

	/** The small line: the family's balance, or how a raid is going. */
	public setHeadline(text: string): void {
		if (text === this.progress.Text) return;
		this.progress.Text = text;
		this.saidAt = os.clock();
	}

	/** Attack controls only show where people fight, and nothing about the crew when they are not around. */
	public setSetting(setting: Setting): void {
		if (setting !== this.setting) this.saidAt = os.clock();
		this.setting = setting;
		this.showButtons();
	}

	/** What to do now, over the small line. */
	public setMessage(text: string | undefined): void {
		if ((text ?? "") !== this.message.Text) this.saidAt = os.clock();
		this.message.Text = text ?? "";
		this.message.Visible = text !== undefined;
	}

	/** Say it once more, for somebody who has just been looking at something else. */
	public remind(): void {
		this.saidAt = os.clock();
	}

	/** The back room is closed while there is work to do outside. */
	public showMenus(visible: boolean): void {
		if (visible === this.menus) return;
		this.menus = visible;
		this.layout();
	}

	/** Who the crew are, for their photographs. */
	public setFaces(faces: ReadonlyArray<Known>): void {
		this.faces = faces;
	}

	public setBoss(me: FighterView): void {
		const { health, maxHealth, armor, maxArmor, weapon, gun, ammo, reserve, blocks, maxBlocks, phase } = me;
		this.healthText.Text = armor > 0 ? `${health} +${armor}` : `${health}`;
		this.healthText.TextColor3 = health <= maxHealth * LOW ? HURT : CREAM;
		fillTo(this.healthBar, health / maxHealth);
		this.armorBar.Size = UDim2.fromScale(maxArmor > 0 ? armor / maxArmor : 0, 1);
		(this.armorBar.Parent as Frame).Visible = maxArmor > 0;
		this.whole = health >= maxHealth;
		this.weapon.Text = me.reloading ? "Loading" : WEAPONS[weapon].label;
		this.gunOut = isGun(weapon);
		this.gun = gun;
		this.ammo.Text = `${ammo}`;
		this.ammo.TextColor3 = ammo === 0 ? HURT : CREAM;
		this.reserve.Text = `${reserve} left`;
		// How much more the guard can take, once that is the question.
		const guarding = phase === "guard" || phase === "broken" || blocks < maxBlocks;
		this.pips.forEach((pip, index) => {
			pip.Visible = !this.gunOut && this.setting === "fight" && guarding && index < maxBlocks;
			const whole = index < blocks && phase !== "broken";
			pip.BackgroundColor3 = whole ? (phase === "guard" ? BRASS : CREAM) : INK;
			pip.BackgroundTransparency = whole ? 0 : 0.35;
		});
		this.carrying = me.holding !== "";
		this.showButtons();
	}

	/** A mark at the edge of the middle, on the side the hit came from. */
	public showHitFrom(from: Vector3, heavy: boolean): void {
		this.struckFrom = from;
		this.struckAt = os.clock();
		const edge = this.struck.FindFirstChild("Edge") as Frame;
		edge.Size = UDim2.fromOffset(heavy ? 96 : 62, heavy ? 10 : 7);
	}

	/** Somebody behind you is about to strike. */
	public warnFrom(from: Vector3, seconds: number): void {
		this.threatFrom = from;
		this.threatUntil = os.clock() + seconds;
	}

	private turnThreat(): void {
		const camera = Workspace.CurrentCamera;
		const { threat, threatFrom } = this;
		threat.Visible = threatFrom !== undefined && os.clock() < this.threatUntil && camera !== undefined;
		if (!threat.Visible) return;
		const way = camera!.CFrame.VectorToObjectSpace(threatFrom!);
		threat.Rotation = math.deg(math.atan2(way.X, -way.Z));
	}

	private turnStruck(): void {
		this.turnThreat();
		const age = os.clock() - this.struckAt;
		const camera = Workspace.CurrentCamera;
		this.struck.Visible = this.struckFrom !== undefined && age < STRUCK_SECONDS && camera !== undefined;
		if (!this.struck.Visible) return;
		const way = camera!.CFrame.VectorToObjectSpace(this.struckFrom!);
		this.struck.Rotation = math.deg(math.atan2(way.X, -way.Z));
		(this.struck.FindFirstChild("Edge") as Frame).BackgroundTransparency = (age / STRUCK_SECONDS) ** 2;
	}

	/** One word over somebody's head: Blocked, Parry, Guard broken. */
	public sayAbove(who: BasePart | undefined, word: string): void {
		if (who === undefined) return;
		const sign = new Instance("BillboardGui");
		sign.Size = UDim2.fromOffset(170, 34);
		// Above the name, not across it.
		sign.StudsOffsetWorldSpace = new Vector3(0, 4.6, 0);
		sign.AlwaysOnTop = true;
		sign.LightInfluence = 0;
		sign.Adornee = who;
		const label = words(sign, "Word", 23, HEADING, BRASS);
		label.TextXAlignment = Enum.TextXAlignment.Center;
		label.Size = UDim2.fromScale(1, 1);
		label.Text = word;
		const edge = edged(label);
		sign.Parent = this.gui;
		const rise = new TweenInfo(0.7, Enum.EasingStyle.Quad, Enum.EasingDirection.Out);
		TweenService.Create(sign, rise, { StudsOffsetWorldSpace: new Vector3(0, 5.8, 0) }).Play();
		TweenService.Create(label, rise, { TextTransparency: 1 }).Play();
		TweenService.Create(edge, rise, { Transparency: 1 }).Play();
		Debris.AddItem(sign, 0.75);
	}

	/** Somebody stands open: strike now. Gone the moment it is too late. */
	public lightStrike(seconds: number): void {
		const ends = os.clock() + seconds;
		this.litUntil = ends;
		if (!this.ordering) this.firePlate.setMain(true);
		if (!this.isTouch()) this.setHint("Click to strike back");
		task.delay(seconds, () => {
			if (this.litUntil !== ends) return;
			this.litUntil = 0;
			this.firePlate.setMain(this.ordering);
			if (!this.isTouch() && !this.ordering) this.setHint(undefined);
		});
	}

	/** While an order is being aimed, confirming it takes the place of Strike and Fire. */
	public setAttackLabel(text: string, ordering: boolean): void {
		this.fire.Text = text;
		if (ordering === this.ordering) return;
		this.ordering = ordering;
		this.firePlate.setMain(ordering);
		this.layout();
	}

	/** The second button: a guard up close, the sights with a gun. */
	public setAim(on: boolean, gun: boolean, blocked: boolean, ordering: boolean): void {
		const show = on && gun && !this.carrying;
		this.crosshair.Visible = (show && !blocked) || (ordering && this.isTouch());
		this.crosshair.BackgroundColor3 = ordering ? BRASS : CREAM;
		this.blocked.Visible = show && blocked && !ordering;
		this.aim.Text = gun ? "Aim" : "Guard";
		this.aim.TextColor3 = on ? BRASS : CREAM;
	}

	/** What the selected recruit would do at the place being pointed at. */
	public setHint(text: string | undefined): void {
		this.hint.Text = text ?? "";
		this.hint.Visible = text !== undefined;
	}

	/** While the wheel is open the right side belongs to it. */
	public setWheel(open: boolean): void {
		if (open === this.wheelOpen) return;
		this.wheelOpen = open;
		this.layout();
	}

	/** Missing when nobody waits for a signal. */
	public setGo(text: string | undefined, everyone: boolean): void {
		this.go.Visible = text !== undefined;
		if (text === undefined) return;
		this.go.Text = this.isTouch() ? text : `${text}  (C)`;
		this.goPlate.setMain(everyone);
	}

	/** One big line in the middle, only while learning something. */
	public setLesson(text: string | undefined): void {
		this.lesson.Text = text ?? "";
		this.lesson.Visible = text !== undefined;
	}

	public setCrew(slot: number, card: CrewCard | undefined): void {
		const { button, weapon, name, line, bar: health, edge, print } = this.portraits[slot - 1];
		button.Visible = card !== undefined;
		if (card === undefined) return;
		const problem = card.problem !== "";
		const fighting = this.setting === "fight" || this.setting === "sneak";
		// The first words say what they do. The rest is for the order wheel.
		const [does] = card.out ? [card.status] : card.status.split(" · ");
		// With the Boss is where they belong, so nobody has to read it.
		const busy = fighting && does !== "" && does !== "With you";
		name.Text = card.name;
		weapon.Text = WEAPONS[card.weapon].label;
		line.Text = card.selected ? "Waits for your word" : problem ? card.problem : busy || card.out ? does : "";
		line.TextColor3 = problem || card.out ? BAD : card.selected ? BRASS : CREAM;
		weapon.Visible = line.Text === "";
		const hurt = card.health < MAX_HEALTH;
		fillTo(health, card.health / MAX_HEALTH);
		(health.Parent as Frame).Visible = fighting || hurt;
		edge.Color = card.selected ? BRASS : CREAM;
		edge.Thickness = card.selected ? 4 : 2;
		print.ImageColor3 = card.out ? Color3.fromRGB(120, 116, 112) : new Color3(1, 1, 1);
		this.drawFace(slot, card.name);
	}

	/** Their photograph, taken again only when they have something else on. */
	private drawFace(slot: number, name: string): void {
		const who = this.faces.find((each) => each.name === name)?.person;
		const before = this.drawn.get(slot);
		const look = who && `${name} ${who.face} ${who.marks} ${PARTS.map((part) => who.outfit[part]).join(" ")}`;
		if (who === undefined || look === undefined || before?.look === look) return;
		before?.figure.Destroy();
		const { print } = this.portraits[slot - 1];
		this.drawn.set(slot, { look, figure: pose(print, who) });
		focus(print, false, 0, 1.1);
	}

	private roundButton(name: string, text: string): TextButton {
		const { button } = plate(this.gui, name, text, 14);
		button.AnchorPoint = new Vector2(1, 1);
		this.roundOff(button);
		return button;
	}

	/** Dark glass with a thin ring, so the street stays in sight under both thumbs. */
	private roundOff(button: TextButton): void {
		round(button, new UDim(0.5, 0));
		pad(button, 1, 0).PaddingTop = new UDim(0, 3);
		const ring = outline(button, CREAM, 1.5);
		ring.Transparency = 0.45;
		button.BackgroundTransparency = 0.4;
	}

	private portrait(slot: number): Portrait {
		const { width, height, photo, gap } = CARD;
		const button = new Instance("TextButton");
		button.Name = `Crew${slot}`;
		button.Text = "";
		button.BackgroundTransparency = 1;
		button.Size = UDim2.fromOffset(width, height);
		button.Position = UDim2.fromOffset((slot - 1) * (width + gap), 0);
		button.Visible = false;
		button.Parent = this.crew;
		const print = new Instance("ViewportFrame");
		print.Name = "Photo";
		print.Size = UDim2.fromOffset(photo, height - 4);
		print.Position = UDim2.fromOffset(2, 2);
		print.BackgroundColor3 = Color3.fromRGB(120, 98, 72);
		print.BorderSizePixel = 0;
		for (const [property, value] of pairs(LAMP)) print[property as "Ambient"] = value as Color3;
		print.Parent = button;
		const edge = outline(print, CREAM, 2);
		const left = photo + 11;
		const across = width - left;
		const name = words(button, "Name", 19, HEADING);
		name.Position = UDim2.fromOffset(left, 4);
		name.Size = UDim2.fromOffset(across, 20);
		name.TextTruncate = Enum.TextTruncate.AtEnd;
		edged(name);
		const line = words(button, "Status", 15, STRONG);
		line.Position = UDim2.fromOffset(left, 32);
		line.Size = UDim2.fromOffset(across, 30);
		line.TextWrapped = true;
		line.TextYAlignment = Enum.TextYAlignment.Top;
		edged(line);
		// The words are small, and what a thumb can hit is not.
		const weapon = new Instance("TextButton");
		weapon.Name = "Weapon";
		weapon.BackgroundTransparency = 1;
		weapon.Position = UDim2.fromOffset(left, 24);
		weapon.Size = UDim2.fromOffset(across, 44);
		weapon.FontFace = STRONG;
		weapon.TextSize = 15;
		weapon.TextColor3 = FADED;
		weapon.TextXAlignment = Enum.TextXAlignment.Left;
		weapon.TextYAlignment = Enum.TextYAlignment.Top;
		pad(weapon, 0, 0).PaddingTop = new UDim(0, 8);
		weapon.Parent = button;
		edged(weapon);
		const key = keyCap(button, `${slot}`, 12);
		key.BackgroundTransparency = 0;
		key.AnchorPoint = new Vector2(0.5, 0.5);
		key.Position = UDim2.fromOffset(4, 4);
		const health = bar(button, UDim2.fromOffset(left, 25), UDim2.fromOffset(across - 10, 4));
		return { button, weapon, name, line, edge, print, key, bar: health };
	}

	private showButtons(): void {
		const touch = this.isTouch();
		const small = this.isSmall();
		const { ordering, wheelOpen, setting } = this;
		const calm = setting === "home" || setting === "strip" || setting === "bag";
		const driving = setting === "wheel" || setting === "rolling";
		this.status.Visible = !driving && !(calm && small) && !(wheelOpen && small);
		// Unhurt and at home, only what is in hand is worth a word.
		const counts = !calm || !this.whole;
		this.healthText.Visible = counts;
		(this.healthBar.Parent as Frame).Visible = counts;
		this.weapon.TextColor3 = counts ? CREAM : FADED;
		this.ammo.Visible = this.gunOut;
		this.reserve.Visible = this.gunOut;
		const { beside, edge, over } = this.weaponPlace;
		this.weapon.Position = new UDim2(edge, this.gunOut ? beside : 0, 1, over - (this.gunOut ? 20 : 2));
		const said = !calm || os.clock() - this.saidAt < ADVICE_SECONDS;
		// On a phone both photographs stand here while the wheel is open.
		this.task.Visible = said && !(wheelOpen && touch && small);
		this.room.Visible = this.menus && !wheelOpen;
		const sneaks = setting === "sneak";
		const attack = touch && (sneaks || setting === "fight" || setting === "bag") && !this.carrying && !ordering;
		this.fire.Visible = !wheelOpen && (attack || (touch && ordering));
		this.cancel.Visible = touch && ordering && !wheelOpen;
		// Nobody swings at somebody they have not seen, so there is nothing to step out of.
		this.step.Visible = attack && !sneaks;
		this.draw.Visible = attack && this.gun !== undefined;
		this.draw.Text = this.gunOut ? "Put away" : "Gun";
		this.aim.Visible = attack && (!sneaks || this.gunOut);
		this.toss.Visible = attack && sneaks && !this.gunOut;
		this.shoulder.Visible = attack && this.gunOut;
		this.reload.Visible = attack && this.gunOut;
		this.run.Visible = touch && !ordering && !driving;
		for (const { key } of this.portraits) key.Visible = !touch;
		const out = this.portraits.some((each) => each.button.Visible && !each.weapon.Visible);
		this.regroup.Visible = !wheelOpen && !calm && !driving && out;
		this.showKeys(touch || wheelOpen);
		this.showContext();
	}

	/** Keys come up when they change, a few times. Somebody who plays knows them soon. */
	private showKeys(away: boolean): void {
		const which = this.ordering ? "order" : this.setting === "fight" && this.gunOut ? "gun" : this.setting;
		const now = os.clock();
		if (which !== this.keysShown) {
			this.keysShown = which;
			this.keysFrom = now;
			const seen = this.keysSeen.get(which) ?? 0;
			this.keysSeen.set(which, seen + 1);
			this.keysFor = seen < KEY_TIMES || which === "order" ? KEY_SECONDS : 0;
			this.keysUntil = undefined;
			const list = KEYS[which];
			this.keyRows.forEach(({ row, cap, word }, index) => {
				const hint = list[index] as Hint | undefined;
				row.Visible = hint !== undefined;
				if (hint === undefined) return;
				row.Position = UDim2.fromOffset(0, -(list.size() - 1 - index) * 32);
				[cap.Text, word.Text] = hint;
			});
		}
		// They wait for somebody whose hands are on the keys: loading takes a while.
		const begun = this.pressedAt > this.keysFrom || now - this.keysFrom > PATIENCE;
		if (this.keysUntil === undefined && !away && begun) this.keysUntil = now + this.keysFor;
		this.keys.Visible = !away && this.keysFor > 0 && (this.keysUntil === undefined || now < this.keysUntil);
	}

	/**
	 * [button, phone, tablet], each as [size, from the right, from the bottom].
	 * Roblox's jump button takes 25 to 95 by 20 to 90 on a phone, and 50 to 170
	 * by 90 to 210 on anything larger.
	 */
	private touchSpots(): ReadonlyArray<readonly [TextButton, Spot, Spot]> {
		return [
			[this.fire, [74, 108, 14], [100, 190, 90]],
			[this.step, [56, 118, 98], [76, 196, 204]],
			[this.draw, [48, 146, 164], [62, 230, 290]],
			[this.aim, [58, 26, 102], [76, 72, 224]],
			[this.run, [52, 186, 88], [68, 290, 190]],
			[this.reload, [48, 30, 170], [62, 78, 314]],
			[this.shoulder, [48, 88, 170], [62, 156, 296]],
			// Where the guard is in a fight.
			[this.toss, [58, 26, 102], [76, 72, 224]],
		];
	}

	private isSmall(): boolean {
		return isCompact(this.gui.AbsoluteSize);
	}

	private layout(): void {
		const small = this.isSmall();
		this.lesson.Position = UDim2.fromScale(0.5, small ? 0.42 : 0.26);
		this.lesson.TextSize = small ? 26 : 34;
		this.layoutThumbs(small);
		this.layoutAction(small);
		this.layoutTop(small, this.gui.AbsoluteSize.X);
		this.layoutStatus(small);
		this.layoutPeople(small);
		this.showButtons();
	}

	private layoutThumbs(small: boolean): void {
		for (const [button, phone, tablet] of this.touchSpots()) {
			const [size, right, bottom] = small ? phone : tablet;
			button.Size = UDim2.fromOffset(size, size);
			button.Position = new UDim2(1, -right, 1, -bottom);
			button.TextSize = small ? (size < 50 ? 13 : 15) : size < 65 ? 15 : 19;
		}
		round(this.fire, this.ordering ? new UDim(0, 3) : new UDim(0.5, 0));
		if (this.ordering) {
			this.fire.Size = UDim2.fromOffset(small ? 132 : 180, small ? 54 : 70);
			this.fire.TextSize = small ? 19 : 25;
		}
		this.cancel.Size = UDim2.fromOffset(small ? 92 : 120, small ? 44 : 56);
		this.cancel.Position = small ? new UDim2(1, -108, 1, -78) : new UDim2(1, -190, 1, -170);
	}

	/** The action: beside the right thumb, or the key and a few words low in the middle for a mouse. */
	private layoutAction(small: boolean): void {
		const touch = this.isTouch();
		const { context, contextKey, contextWords, work } = this;
		contextKey.Visible = !touch;
		contextWords.Visible = !touch;
		context.TextSize = small ? 17 : 21;
		this.contextPlate.setMain(touch);
		context.BackgroundTransparency = touch ? 0 : 1;
		if (!touch) {
			context.AnchorPoint = new Vector2(0.5, 1);
			context.Size = UDim2.fromOffset(340, 48);
			context.Position = new UDim2(0.5, 0, 1, -96);
			contextKey.AnchorPoint = new Vector2(1, 0.5);
			contextKey.Position = new UDim2(0.3, 0, 0.5, 0);
			contextWords.RichText = true;
			contextWords.Position = new UDim2(0.3, 12, 0, 0);
			contextWords.Size = UDim2.fromScale(0.9, 1);
			work.Position = new UDim2(0.5, 0, 1, -92);
			return;
		}
		context.AnchorPoint = new Vector2(1, 1);
		context.Size = UDim2.fromOffset(small ? 132 : 180, small ? 54 : 70);
		context.Position = small ? new UDim2(1, -192, 1, -14) : new UDim2(1, -304, 1, -90);
		work.Position = UDim2.fromScale(0.5, 0.56);
	}

	/** What to do stands beside Roblox's own buttons, and the way into the back room under them. */
	private layoutTop(small: boolean, across: number): void {
		const menu = GuiService.TopbarInset.Min.X + 10;
		const room = across - menu - CARD.width * 2 - 40;
		const wide = math.clamp(room, 190, small ? 290 : 460);
		this.message.TextSize = small ? 16 : 20;
		this.progress.TextSize = small ? 14 : 17;
		this.task.Size = UDim2.fromOffset(wide, 50);
		this.task.Position = UDim2.fromOffset(menu, small ? 6 : 9);
		const keyed = !this.isTouch();
		this.roomKey.Visible = keyed;
		this.roomKey.AnchorPoint = new Vector2(0, 0.5);
		this.roomKey.Position = new UDim2(0, 4, 0.5, -2);
		this.room.Text = keyed ? "       Back room" : "Back room";
		this.room.Size = UDim2.fromOffset(small ? 104 : keyed ? 150 : 126, small ? 44 : 42);
		this.room.Position = UDim2.fromOffset(small ? 8 : 14, small ? 74 : 70);
		this.room.TextSize = small ? 16 : 18;
	}

	/** At the right edge for a mouse. On a phone that corner belongs to a thumb, so it is at the left, over the other one. */
	private layoutStatus(small: boolean): void {
		const { status, weapon, healthText, ammo, reserve } = this;
		const touch = this.isTouch();
		const left = touch;
		const side = left ? Enum.TextXAlignment.Left : Enum.TextXAlignment.Right;
		const wide = small ? 170 : 250;
		status.Size = UDim2.fromOffset(wide, small ? 64 : 84);
		status.AnchorPoint = new Vector2(left ? 0 : 1, left ? 0 : 1);
		status.Position = left ? UDim2.fromOffset(small ? 12 : 20, small ? 70 : 84) : new UDim2(1, -28, 1, -24);
		// Ammunition on the outside, where it is found without looking for it.
		const figure = small ? 36 : 48;
		const over = -14;
		ammo.TextSize = figure;
		ammo.TextXAlignment = side;
		ammo.AnchorPoint = new Vector2(left ? 0 : 1, 1);
		ammo.Size = UDim2.fromOffset(70, figure);
		ammo.Position = new UDim2(left ? 0 : 1, 0, 1, over);
		const beside = figure + 14;
		reserve.TextSize = small ? 15 : 18;
		reserve.TextXAlignment = side;
		reserve.AnchorPoint = new Vector2(left ? 0 : 1, 1);
		reserve.Size = UDim2.fromOffset(90, 20);
		reserve.Position = new UDim2(left ? 0 : 1, left ? beside : -beside, 1, over - 2);
		weapon.TextSize = small ? 17 : 22;
		weapon.TextXAlignment = side;
		weapon.TextYAlignment = Enum.TextYAlignment.Bottom;
		weapon.AnchorPoint = new Vector2(left ? 0 : 1, 1);
		weapon.Size = UDim2.fromOffset(small ? 100 : 130, 44);
		this.weaponPlace = { beside: left ? beside : -beside, edge: left ? 0 : 1, over };
		healthText.TextSize = small ? 19 : 26;
		healthText.TextXAlignment = left ? Enum.TextXAlignment.Right : Enum.TextXAlignment.Left;
		healthText.Size = new UDim2(1, 0, 0, 28);
		healthText.AnchorPoint = new Vector2(0, 1);
		healthText.Position = new UDim2(0, 0, 1, over);
		this.pips.forEach((pip, index) => {
			pip.Position = left ? new UDim2(0, index * 25, 0, 0) : new UDim2(1, -20 - index * 25, 0, 0);
		});
		this.keys.Position = new UDim2(1, -28, 1, small ? -96 : -124);
	}
	private weaponPlace = { beside: 0, edge: 0, over: 0 };

	/** The crew stands top right for thumbs. On PC the player list is there, so they are bottom left. */
	private layoutPeople(small: boolean): void {
		const touch = this.isTouch();
		const { width, height, gap } = CARD;
		this.crew.Size = UDim2.fromOffset(width * 2 + gap, height);
		this.crew.AnchorPoint = touch ? new Vector2(1, 0) : new Vector2(0, 1);
		// Both stay in sight beside an open wheel.
		const aside = this.wheelOpen ? (small ? 320 : 480) : 6;
		this.crew.Position = touch ? new UDim2(1, -aside, 0, 8) : new UDim2(0, 24, 1, -22);
		this.go.Size = UDim2.fromOffset(small ? 184 : 240, small ? 44 : 50);
		this.go.AnchorPoint = touch ? new Vector2(1, 0) : new Vector2(0.5, 1);
		this.go.Position = touch ? new UDim2(1, -122, 0, height + 14) : new UDim2(0.5, 0, 1, -152);
		this.regroup.Text = touch ? "Regroup" : "G  Regroup";
		this.regroup.Size = UDim2.fromOffset(touch ? 104 : 118, touch ? 44 : 34);
		this.regroup.AnchorPoint = this.crew.AnchorPoint;
		this.regroup.Position = touch ? new UDim2(1, -10, 0, height + 14) : new UDim2(0, 24, 1, -height - 38);
	}
}
