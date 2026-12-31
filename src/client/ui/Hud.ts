/** Everything on screen while playing. The buttons are for thumbs; PC players see a key list instead. */

import { openScreen } from "client/ui/curtain";
import { capitals } from "client/ui/letters";
import {
	BODY,
	BRASS,
	CORAL,
	CREAM,
	FIGURES,
	HEADING,
	INK,
	isCompact,
	MINT,
	PINE,
	STRONG,
	TRACK,
} from "client/ui/family/theme";
import { outline, pad, panel, plate, round, words } from "client/ui/plates";
import { FighterView } from "client/world";
import { GunId, isGun, WeaponId, WEAPONS } from "shared/combat/weapons";
import { MAX_HEALTH } from "shared/config/balance";

const Debris = game.GetService("Debris");
const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const StarterGui = game.GetService("StarterGui");
const TweenService = game.GetService("TweenService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

const STEEL = Color3.fromRGB(150, 176, 190);
const HURT = Color3.fromRGB(226, 88, 70);
const MOST_PIPS = 3;
const STRUCK_SECONDS = 0.7;

const FIGHT_KEYS =
	"Click strike, hold for a heavy one   Right click guard\nF sidestep   Shift run\n1 / 2 orders for a recruit   G regroup";
const GUN_KEYS =
	"Click fire   Right click aim   Q swap side\nR reload   V put away   F sidestep   Shift run\n1 / 2 orders for a recruit   G regroup";
const CREW_KEYS = "1 / 2 orders for a recruit   G regroup";
/** Fighting waits while an order is being aimed, so its keys are not shown either. */
const ORDER_KEYS = "Click to choose\nRight click to cancel";

/** Where the Boss is, as far as the controls go. A quiet job is one without fighting. */
export type Setting = "fight" | "quiet job" | "home" | "strip" | "wheel" | "rolling";
const KEYS: Record<Setting, string> = {
	fight: FIGHT_KEYS,
	"quiet job": `Shift run\n${CREW_KEYS}`,
	home: `B back room   T raids   Shift run\n${CREW_KEYS}`,
	strip: "B back room   T raids   Shift run",
	wheel: "W gas   A D steer   S brake, press again to reverse\nSpace handbrake   H horn   L lights",
	/** A car without an engine has no gas, and nothing to back up with. */
	rolling: "A D steer   S brake\nSpace handbrake   H horn   L lights",
};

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

interface Portrait {
	readonly button: TextButton;
	readonly weapon: TextButton;
	readonly name: TextLabel;
	readonly line: TextLabel;
	readonly bar: Frame;
	readonly edge: UIStroke;
}

function bar(parent: Instance, position: UDim2, size: UDim2): Frame {
	const back = new Instance("Frame");
	back.Position = position;
	back.Size = size;
	back.BackgroundColor3 = TRACK;
	back.BorderSizePixel = 0;
	back.Parent = parent;
	const fill = new Instance("Frame");
	fill.Size = UDim2.fromScale(1, 1);
	fill.BackgroundColor3 = MINT;
	fill.BorderSizePixel = 0;
	fill.Parent = back;
	return fill;
}

/** A line of its own over the street, as wide as its words. */
function banner(parent: Instance, name: string, size: number, font = STRONG): TextLabel {
	const label = words(parent, name, size, font);
	label.AutomaticSize = Enum.AutomaticSize.X;
	label.AnchorPoint = new Vector2(0.5, 0);
	label.BackgroundColor3 = INK;
	label.BackgroundTransparency = 0.14;
	label.TextXAlignment = Enum.TextXAlignment.Center;
	label.Visible = false;
	pad(label, 14, 0);
	round(label, 4);
	return label;
}

/** One recruit: the card picks them, the part on the right changes their weapon. */
const CARD = { width: 146, height: 50, weapon: 48, gap: 6 };

export class Hud {
	private readonly gui = new Instance("ScreenGui");
	private readonly contextPlate = plate(this.gui, "Context", "", 16);
	private readonly firePlate = plate(this.gui, "Fire", "STRIKE", 16);
	public readonly context = this.contextPlate.button;
	public readonly fire = this.firePlate.button;
	public readonly step = this.roundButton("Step", "Step");
	public readonly draw = this.roundButton("Draw", "Gun");
	public readonly aim = this.roundButton("Aim", "Guard");
	public readonly reload = this.roundButton("Reload", "Reload");
	public readonly shoulder = this.roundButton("Shoulder", "Swap");
	public readonly run = this.roundButton("Run", "Run");
	private readonly crew = new Instance("Frame");
	public readonly portraits: ReadonlyArray<Portrait> = [this.portrait(1), this.portrait(2)];
	public readonly regroup = plate(this.gui, "Regroup", "REGROUP", 16).button;
	/** Stops aiming an order, and leaves the recruit to what they were doing. */
	public readonly cancel = plate(this.gui, "CancelOrder", "CANCEL", 17).button;
	/** Sends everyone who is ready. */
	private readonly goPlate = plate(this.gui, "Go", "GO", 18);
	public readonly go = this.goPlate.button;
	private wheelOpen = false;
	private litUntil = 0;
	/** What is asked of the Boss, and under it the way into the back room. */
	private readonly task = panel(this.gui, "Task");
	private readonly progress = words(this.task, "Headline", 14, FIGURES, BRASS);
	private readonly message = words(this.task, "Message", 17, STRONG);
	private readonly menus = new Instance("Frame");
	private readonly roomPlate = plate(this.menus, "BackRoom", "BACK ROOM", 18);
	public readonly room = this.roomPlate.button;
	public readonly raid = plate(this.menus, "Raid", "RAIDS", 18).button;
	private readonly keys = words(this.gui, "Keys", 15, BODY);
	private readonly hint = banner(this.gui, "Hint", 18);
	private readonly lesson = banner(this.gui, "Lesson", 32, HEADING);
	private readonly crosshair = new Instance("Frame");
	private readonly blocked = words(this.gui, "Blocked", 26, STRONG, HURT);
	private readonly status = panel(this.gui, "Boss");
	public readonly weapon = plate(this.status, "Weapon", "", 15).button;
	private readonly healthBar = bar(this.status, UDim2.fromOffset(14, 32), UDim2.fromOffset(136, 9));
	private readonly armorBar = bar(this.status, UDim2.fromOffset(14, 27), UDim2.fromOffset(136, 4));
	private readonly healthText = words(this.status, "Health", 16, STRONG);
	private readonly ammo = words(this.status, "Ammo", 15, FIGURES, BRASS);
	private readonly pips = new Array<Frame>();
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
	private carrying = false;
	private setting: Setting = "home";
	private ordering = false;
	/** There is something to do with the action button. */
	private ready = false;

	constructor() {
		this.gui.Name = "StreetHud";
		this.gui.ResetOnSpawn = false;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		for (const button of [this.context, this.regroup, this.cancel, this.go, this.room, this.raid, this.weapon]) {
			round(button, 4);
		}
		this.fire.AnchorPoint = new Vector2(1, 1);
		this.cancel.AnchorPoint = new Vector2(1, 1);
		round(this.fire, new UDim(0.5, 0));

		this.task.AutomaticSize = Enum.AutomaticSize.Y;
		this.progress.Position = UDim2.fromOffset(14, 6);
		this.progress.TextTruncate = Enum.TextTruncate.AtEnd;
		this.message.Position = UDim2.fromOffset(14, 23);
		this.message.Size = new UDim2(1, -22, 0, 0);
		this.message.AutomaticSize = Enum.AutomaticSize.Y;
		this.message.TextWrapped = true;
		this.message.TextYAlignment = Enum.TextYAlignment.Top;
		pad(this.message, 0, 0).PaddingBottom = new UDim(0, 7);

		this.menus.Name = "Menus";
		this.menus.BackgroundTransparency = 1;
		this.menus.Parent = this.gui;
		this.roomPlate.setMain(true);

		// In the middle of the screen: a thumb hides the button itself.
		this.work.Name = "Work";
		this.work.AnchorPoint = new Vector2(0.5, 0);
		this.work.Position = new UDim2(0.5, 0, 0.56, 0);
		this.work.Size = UDim2.fromOffset(170, 10);
		this.work.BackgroundColor3 = INK;
		this.work.BorderSizePixel = 0;
		this.work.Visible = false;
		this.work.Parent = this.gui;
		outline(this.work);
		this.workFill.BackgroundColor3 = BRASS;
		this.workFill.BorderSizePixel = 0;
		this.workFill.Parent = this.work;

		this.hint.Size = UDim2.fromOffset(0, 34);
		this.hint.Position = new UDim2(0.5, 0, 0.5, 34);
		outline(this.hint, BRASS);
		this.lesson.Size = UDim2.fromOffset(0, 54);
		this.lesson.TextColor3 = BRASS;
		outline(this.lesson, BRASS, 2);

		this.crosshair.Name = "Dot";
		this.crosshair.Size = UDim2.fromOffset(8, 8);
		this.crosshair.Position = UDim2.fromScale(0.5, 0.5);
		this.crosshair.AnchorPoint = new Vector2(0.5, 0.5);
		this.crosshair.BorderSizePixel = 0;
		this.crosshair.Visible = false;
		this.crosshair.Parent = this.gui;
		round(this.crosshair, new UDim(0.5, 0));
		this.blocked.Text = "X";
		this.blocked.TextXAlignment = Enum.TextXAlignment.Center;
		this.blocked.Size = UDim2.fromOffset(30, 30);
		this.blocked.Position = UDim2.fromScale(0.5, 0.5);
		this.blocked.AnchorPoint = new Vector2(0.5, 0.5);
		this.blocked.Visible = false;

		// The Boss: health, what is in hand, and only what matters about it now.
		this.status.Size = UDim2.fromOffset(238, 50);
		this.healthText.Position = UDim2.fromOffset(14, 7);
		this.healthText.Size = UDim2.fromOffset(90, 16);
		this.armorBar.BackgroundColor3 = STEEL;
		for (let i = 0; i < MOST_PIPS; i++) {
			const pip = new Instance("Frame");
			pip.Name = `Pip${i + 1}`;
			pip.Size = UDim2.fromOffset(14, 7);
			pip.Position = UDim2.fromOffset(100 + i * 18, 11);
			pip.BorderSizePixel = 0;
			pip.Parent = this.status;
			this.pips.push(pip);
		}
		this.ammo.TextXAlignment = Enum.TextXAlignment.Right;
		this.ammo.Position = UDim2.fromOffset(80, 7);
		this.ammo.Size = UDim2.fromOffset(70, 16);
		this.weapon.AnchorPoint = new Vector2(1, 0);
		this.weapon.Position = new UDim2(1, -3, 0, 3);
		this.weapon.Size = UDim2.fromOffset(76, 44);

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
		edge.BackgroundColor3 = Color3.fromRGB(255, 104, 84);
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
		const arrow = new Instance("TextLabel");
		arrow.AnchorPoint = new Vector2(0.5, 0);
		arrow.Position = UDim2.fromScale(0.5, 0);
		arrow.Size = UDim2.fromOffset(44, 40);
		arrow.BackgroundTransparency = 1;
		arrow.Text = "▲";
		arrow.TextSize = 38;
		arrow.TextColor3 = Color3.fromRGB(255, 96, 72);
		arrow.TextStrokeTransparency = 0.3;
		arrow.Parent = this.threat;
		RunService.RenderStepped.Connect(() => this.turnStruck());

		this.crew.Name = "Crew";
		this.crew.BackgroundTransparency = 1;
		this.crew.Parent = this.gui;

		this.keys.Size = UDim2.fromOffset(400, 60);
		this.keys.Position = new UDim2(1, -16, 1, -14);
		this.keys.AnchorPoint = new Vector2(1, 1);
		this.keys.TextXAlignment = Enum.TextXAlignment.Right;
		this.keys.TextYAlignment = Enum.TextYAlignment.Bottom;
		this.keys.TextStrokeTransparency = 0.5;

		this.layout();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(() => this.layout());
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(() => this.layout());
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(() => this.layout());
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		// No tools in this game, and the number keys pick recruits.
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false);
	}

	/** Out of the way for as long as something else is going on. */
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
		const touch = this.isTouch();
		const how = touch ? (hold ? "Hold: " : "") : hold ? "Hold E · " : "E · ";
		this.context.Text = capitals(`${how}${text}`);
		this.contextPlate.setMain(ready);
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
		this.run.Text = on && allowed ? "RUNNING" : "RUN";
		this.run.TextColor3 = on && allowed ? BRASS : CREAM;
		this.run.TextTransparency = allowed ? 0 : 0.6;
	}

	/** The small line at the top: the family's balance, or how a raid is going. */
	public setHeadline(text: string): void {
		this.progress.Text = capitals(text);
	}

	/** Attack controls only show where people fight, and nothing about the crew when they are not around. */
	public setSetting(setting: Setting): void {
		this.setting = setting;
		this.showButtons();
	}

	/** What to do now, under the small line. */
	public setMessage(text: string | undefined): void {
		this.message.Text = text ?? "";
		this.message.Visible = text !== undefined;
	}

	/** The back room is closed while there is work to do outside. */
	public showMenus(visible: boolean): void {
		if (visible === this.menus.Visible) return;
		this.menus.Visible = visible;
		this.layout();
	}

	public setBoss(me: FighterView): void {
		const { health, maxHealth, armor, maxArmor, weapon, gun, ammo, reserve, blocks, maxBlocks, phase } = me;
		this.healthText.Text = armor > 0 ? `${health} +${armor}` : `${health} / ${maxHealth}`;
		this.healthBar.Size = UDim2.fromScale(health / maxHealth, 1);
		this.healthBar.BackgroundColor3 = health <= maxHealth * 0.3 ? HURT : MINT;
		this.armorBar.Size = UDim2.fromScale(maxArmor > 0 ? armor / maxArmor : 0, 1);
		(this.armorBar.Parent as Frame).Visible = maxArmor > 0;
		this.weapon.Text = me.reloading ? "LOADING" : WEAPONS[weapon].label.upper();
		this.gunOut = isGun(weapon);
		this.gun = gun;
		this.ammo.Text = this.gunOut ? `${ammo} / ${reserve}` : "";
		// How much more the guard can take, once that is the question.
		const guarding = phase === "guard" || phase === "broken" || blocks < maxBlocks;
		this.pips.forEach((pip, index) => {
			pip.Visible = !this.gunOut && this.setting === "fight" && guarding && index < maxBlocks;
			const whole = index < blocks && phase !== "broken";
			pip.BackgroundColor3 = whole ? (phase === "guard" ? BRASS : STEEL) : TRACK;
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
		const label = words(sign, "Word", 21, HEADING, BRASS);
		label.TextXAlignment = Enum.TextXAlignment.Center;
		label.Size = UDim2.fromScale(1, 1);
		label.Text = capitals(word);
		label.TextStrokeTransparency = 0.35;
		sign.Parent = this.gui;
		const rise = new TweenInfo(0.7, Enum.EasingStyle.Quad, Enum.EasingDirection.Out);
		TweenService.Create(sign, rise, { StudsOffsetWorldSpace: new Vector3(0, 5.8, 0) }).Play();
		TweenService.Create(label, rise, { TextTransparency: 1, TextStrokeTransparency: 1 }).Play();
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
		this.fire.Text = capitals(text);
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
		this.aim.Text = gun ? "AIM" : "GUARD";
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
		this.go.Text = capitals(this.isTouch() ? text : `C  ${text}`);
		this.goPlate.setMain(everyone);
	}

	/** One big line in the middle, only while learning something. */
	public setLesson(text: string | undefined): void {
		this.lesson.Text = capitals(text ?? "");
		this.lesson.Visible = text !== undefined;
	}

	public setCrew(slot: number, card: CrewCard | undefined): void {
		const { button, weapon, name, line, bar: health, edge } = this.portraits[slot - 1];
		button.Visible = card !== undefined;
		if (card === undefined) return;
		const problem = card.problem !== "";
		name.Text = capitals(this.isTouch() ? card.name : `${slot}  ${card.name}`);
		weapon.Text = WEAPONS[card.weapon].label.upper();
		line.Text = card.selected ? "Selected" : problem ? card.problem : card.status;
		line.TextColor3 = card.selected ? BRASS : problem ? CORAL : CREAM;
		health.Size = UDim2.fromScale(card.health / MAX_HEALTH, 1);
		health.BackgroundColor3 = card.health <= MAX_HEALTH * 0.3 ? HURT : MINT;
		edge.Enabled = card.selected;
		button.BackgroundTransparency = card.out ? 0.55 : 0.14;
	}

	private roundButton(name: string, text: string): TextButton {
		const { button } = plate(this.gui, name, capitals(text), 14);
		button.AnchorPoint = new Vector2(1, 1);
		round(button, new UDim(0.5, 0));
		return button;
	}

	private portrait(slot: number): Portrait {
		const button = new Instance("TextButton");
		button.Name = `Crew${slot}`;
		button.Text = "";
		button.BackgroundColor3 = PINE;
		button.BackgroundTransparency = 0.14;
		button.BorderSizePixel = 0;
		button.Size = UDim2.fromOffset(CARD.width, CARD.height);
		button.Position = UDim2.fromOffset((slot - 1) * (CARD.width + CARD.gap), 0);
		button.Visible = false;
		button.Parent = this.crew;
		round(button, 4);
		const across = CARD.width - CARD.weapon - 18;
		const name = words(button, "Name", 18, HEADING);
		name.Position = UDim2.fromOffset(9, 3);
		name.Size = UDim2.fromOffset(across, 18);
		name.TextTruncate = Enum.TextTruncate.AtEnd;
		const line = words(button, "Status", 13);
		line.Position = UDim2.fromOffset(9, 32);
		line.Size = UDim2.fromOffset(across, 14);
		line.TextTruncate = Enum.TextTruncate.AtEnd;
		const { button: weapon } = plate(button, "Weapon", "", 13);
		weapon.AnchorPoint = new Vector2(1, 0);
		weapon.Position = new UDim2(1, -3, 0, 3);
		weapon.Size = UDim2.fromOffset(CARD.weapon, CARD.height - 6);
		round(weapon, 4);
		const edge = outline(button, BRASS, 3);
		edge.Enabled = false;
		return {
			button,
			weapon,
			name,
			line,
			edge,
			bar: bar(button, UDim2.fromOffset(9, 24), UDim2.fromOffset(across, 5)),
		};
	}

	private showButtons(): void {
		const touch = this.isTouch();
		const { ordering, wheelOpen } = this;
		const calm = this.setting === "home" || this.setting === "strip";
		const driving = this.setting === "wheel" || this.setting === "rolling";
		this.status.Visible = !driving && !(calm && this.isSmall());
		// On a phone both portraits stand here while the wheel is open.
		this.task.Visible = !(wheelOpen && touch && this.isSmall());
		const attack = touch && this.setting === "fight" && !this.carrying && !ordering;
		this.fire.Visible = !wheelOpen && (attack || (touch && ordering));
		this.cancel.Visible = touch && ordering && !wheelOpen;
		this.step.Visible = attack;
		this.draw.Visible = attack && this.gun !== undefined;
		this.draw.Text = capitals(this.gunOut ? "Put away" : WEAPONS[this.gun ?? "pistol"].label);
		this.aim.Visible = attack;
		this.shoulder.Visible = attack && this.gunOut;
		this.reload.Visible = attack && this.gunOut;
		this.run.Visible = touch && !ordering && !driving;
		this.keys.Visible = !touch && !wheelOpen;
		const gunKeys = this.setting === "fight" && this.gunOut;
		this.keys.Text = ordering ? ORDER_KEYS : gunKeys ? GUN_KEYS : KEYS[this.setting];
		this.regroup.Visible =
			!wheelOpen && this.setting !== "strip" && this.portraits.some((each) => each.button.Visible);
		this.showContext();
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
		];
	}

	private isSmall(): boolean {
		return isCompact(this.gui.AbsoluteSize);
	}

	private layout(): void {
		const small = this.isSmall();
		this.lesson.Position = UDim2.fromScale(0.5, small ? 0.42 : 0.26);
		this.layoutThumbs(small);
		this.layoutAction(small);
		this.layoutTop(small, this.gui.AbsoluteSize.X);
		this.layoutPeople(small);
		this.showButtons();
	}

	private layoutThumbs(small: boolean): void {
		for (const [button, phone, tablet] of this.touchSpots()) {
			const [size, right, bottom] = small ? phone : tablet;
			button.Size = UDim2.fromOffset(size, size);
			button.Position = new UDim2(1, -right, 1, -bottom);
			button.TextSize = small ? 15 : 19;
		}
		const corner = this.fire.FindFirstChildOfClass("UICorner");
		if (corner !== undefined) corner.CornerRadius = this.ordering ? new UDim(0, 5) : new UDim(0.5, 0);
		if (this.ordering) {
			this.fire.Size = UDim2.fromOffset(small ? 132 : 180, small ? 54 : 70);
			this.fire.TextSize = small ? 19 : 25;
		}
		this.cancel.Size = UDim2.fromOffset(small ? 92 : 120, small ? 44 : 56);
		this.cancel.Position = small ? new UDim2(1, -108, 1, -78) : new UDim2(1, -190, 1, -170);
	}

	/** The action: beside the right thumb, or low in the middle for a mouse. */
	private layoutAction(small: boolean): void {
		this.context.TextSize = small ? 16 : 21;
		if (!this.isTouch()) {
			this.context.AnchorPoint = new Vector2(0.5, 1);
			this.context.Size = UDim2.fromOffset(260, 48);
			this.context.Position = new UDim2(0.5, 0, 1, -76);
			return;
		}
		this.context.AnchorPoint = new Vector2(1, 1);
		this.context.Size = UDim2.fromOffset(small ? 132 : 180, small ? 54 : 70);
		this.context.Position = small ? new UDim2(1, -192, 1, -14) : new UDim2(1, -304, 1, -90);
	}

	/** What to do stands beside Roblox's own buttons for thumbs, because the crew is on the right. On PC in the middle. */
	private layoutTop(small: boolean, across: number): void {
		const menu = GuiService.TopbarInset.Min.X + 8;
		const left = small || this.isTouch();
		const wide = left ? math.clamp(across - menu - CARD.width * 2 - 34, 190, small ? 300 : 440) : 440;
		const top = new Vector2(left ? 0 : 0.5, 0);
		this.progress.TextSize = small ? 13 : 15;
		this.progress.Size = new UDim2(1, -22, 0, small ? 13 : 15);
		this.message.TextSize = small ? 15 : 19;
		this.task.Size = UDim2.fromOffset(wide, 26);
		this.task.AnchorPoint = top;
		this.task.Position = left ? UDim2.fromOffset(menu, 6) : new UDim2(0.5, 0, 0, 8);
		const tall = small ? 44 : 46;
		const [room, raids] = small ? [104, 76] : [150, 100];
		this.menus.AnchorPoint = top;
		this.menus.Size = UDim2.fromOffset(room + raids + 8, tall);
		this.menus.Position = left ? UDim2.fromOffset(menu, small ? 78 : 86) : new UDim2(0.5, 0, 0, 82);
		this.room.Size = UDim2.fromOffset(room, tall);
		this.raid.Position = UDim2.fromOffset(room + 8, 0);
		this.raid.Size = UDim2.fromOffset(raids, tall);
	}

	/** The crew stands top right for thumbs. On PC the player list is there, so they go bottom left. */
	private layoutPeople(small: boolean): void {
		const touch = this.isTouch();
		this.status.AnchorPoint = small ? new Vector2(0, 0) : new Vector2(0.5, 1);
		// On a phone at the very edge, out of the way of whoever stands in front of you, below the menus if they are there.
		this.status.Position = small ? UDim2.fromOffset(8, this.menus.Visible ? 130 : 78) : new UDim2(0.5, 0, 1, -14);
		this.crew.Size = UDim2.fromOffset(CARD.width * 2 + CARD.gap, CARD.height);
		this.crew.AnchorPoint = touch ? new Vector2(1, 0) : new Vector2(0, 1);
		// Both portraits stay in sight beside an open wheel.
		const aside = this.wheelOpen ? (small ? 320 : 480) : 10;
		this.crew.Position = touch ? new UDim2(1, -aside, 0, 8) : new UDim2(0, 12, 1, -14);
		this.go.Size = UDim2.fromOffset(small ? 184 : 240, small ? 44 : 50);
		this.go.AnchorPoint = touch ? new Vector2(1, 0) : new Vector2(0.5, 1);
		this.go.Position = touch ? new UDim2(1, -122, 0, CARD.height + 14) : new UDim2(0.5, 0, 1, -132);
		this.regroup.Size = UDim2.fromOffset(104, 44);
		this.regroup.AnchorPoint = this.crew.AnchorPoint;
		this.regroup.Position = touch ? new UDim2(1, -10, 0, CARD.height + 14) : new UDim2(0, 12, 1, -CARD.height - 22);
	}
}
