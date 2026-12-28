/** Everything on screen. The buttons are for thumbs; PC players see a key list instead. */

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

const DARK = Color3.fromRGB(28, 26, 28);
const LIGHT = Color3.fromRGB(255, 240, 214);
const READY = Color3.fromRGB(146, 40, 48);
const GOLD = Color3.fromRGB(236, 182, 44);
const STEEL = Color3.fromRGB(150, 168, 190);
const MOST_PIPS = 3;
const STRUCK_SECONDS = 0.7;
const GREEN = Color3.fromRGB(110, 178, 104);
const WARNING = Color3.fromRGB(255, 150, 120);

const FIGHT_KEYS =
	"Click strike, hold for a heavy one   Right click guard\nF sidestep   Shift run\n1 / 2 pick a recruit, then click   G regroup";
const GUN_KEYS =
	"Click fire   Right click aim   Q swap side\nR reload   V put away   F sidestep   Shift run\n1 / 2 pick a recruit, then click   G regroup";
const CREW_KEYS = "1 / 2 pick a recruit, then click   G regroup";

/** Where the Boss is, as far as the controls go. A quiet job is one without fighting. */
export type Setting = "fight" | "quiet job" | "home" | "strip";
const KEYS: Record<Setting, string> = {
	fight: FIGHT_KEYS,
	"quiet job": `Shift run\n${CREW_KEYS}`,
	home: `B family   T raid   Shift run\n${CREW_KEYS}`,
	strip: "B family   T raid   Shift run",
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

function round(target: Instance, radius: UDim): void {
	const corner = new Instance("UICorner");
	corner.CornerRadius = radius;
	corner.Parent = target;
}

function style(target: TextLabel | TextButton, size: number): void {
	target.BackgroundColor3 = DARK;
	target.BackgroundTransparency = 0.25;
	target.BorderSizePixel = 0;
	target.TextColor3 = LIGHT;
	target.Font = Enum.Font.GothamBold;
	target.TextSize = size;
}

function makeLabel(parent: Instance, size: number): TextLabel {
	const label = new Instance("TextLabel");
	style(label, size);
	label.Parent = parent;
	return label;
}

function plain(label: TextLabel, left = true): TextLabel {
	label.BackgroundTransparency = 1;
	if (left) label.TextXAlignment = Enum.TextXAlignment.Left;
	return label;
}

function bar(parent: Instance, position: UDim2, size: UDim2): Frame {
	const back = new Instance("Frame");
	back.Position = position;
	back.Size = size;
	back.BackgroundColor3 = Color3.fromRGB(70, 64, 62);
	back.BorderSizePixel = 0;
	back.Parent = parent;
	const fill = new Instance("Frame");
	fill.Size = UDim2.fromScale(1, 1);
	fill.BackgroundColor3 = GREEN;
	fill.BorderSizePixel = 0;
	fill.Parent = back;
	return fill;
}

export class Hud {
	private readonly gui = new Instance("ScreenGui");
	public readonly context = this.roundButton("Context", "Take");
	public readonly fire = this.roundButton("Fire", "Fire");
	public readonly step = this.roundButton("Step", "Step");
	public readonly draw = this.roundButton("Draw", "Gun");
	public readonly aim = this.roundButton("Aim", "Aim");
	public readonly reload = this.roundButton("Reload", "Reload");
	public readonly shoulder = this.roundButton("Shoulder", "Swap side");
	public readonly run = this.roundButton("Run", "Run");
	public readonly portraits: ReadonlyArray<Portrait> = [this.portrait(1), this.portrait(2)];
	public readonly regroup = new Instance("TextButton");
	public readonly weapon = new Instance("TextButton");
	public readonly raid = new Instance("TextButton");
	private readonly progress = makeLabel(this.gui, 16);
	private readonly message = makeLabel(this.gui, 18);
	private readonly keys = plain(makeLabel(this.gui, 14), false);
	private readonly hint = makeLabel(this.gui, 18);
	private readonly crosshair = new Instance("Frame");
	private readonly lesson = makeLabel(this.gui, 24);
	private readonly blocked = plain(makeLabel(this.gui, 26), false);
	private readonly status = new Instance("Frame");
	private readonly statusScale = new Instance("UIScale");
	private readonly crewScale: ReadonlyArray<UIScale>;
	private readonly healthBar: Frame;
	private readonly healthText: TextLabel;
	private readonly ammo: TextLabel;
	private readonly armorBar: Frame;
	private readonly pips = new Array<Frame>();
	private readonly struck = new Instance("Frame");
	private struckFrom: Vector3 | undefined;
	private struckAt = 0;
	private gunOut = false;
	private gun: GunId | undefined;
	private readonly work = new Instance("Frame");
	private readonly workFill = new Instance("Frame");
	private carrying = false;
	private setting: Setting = "home";
	private ordering = false;

	constructor() {
		this.gui.Name = "StreetHud";
		this.gui.ResetOnSpawn = false;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;

		this.progress.Size = UDim2.fromOffset(250, 32);
		this.progress.Position = new UDim2(0.5, 0, 0, 10);
		this.progress.AnchorPoint = new Vector2(0.5, 0);
		round(this.progress, new UDim(0, 8));
		style(this.raid, 16);
		this.raid.Name = "Raid";
		this.raid.Text = "Raid";
		this.raid.BackgroundColor3 = READY;
		this.raid.Size = UDim2.fromOffset(84, 32);
		this.raid.Position = new UDim2(0.5, 133, 0, 10);
		this.raid.Parent = this.gui;
		round(this.raid, new UDim(0, 8));
		// In the middle of the screen: a thumb hides the button itself.
		this.work.Name = "Work";
		this.work.AnchorPoint = new Vector2(0.5, 0);
		this.work.Position = new UDim2(0.5, 0, 0.62, 0);
		this.work.Size = UDim2.fromOffset(170, 10);
		this.work.BackgroundColor3 = DARK;
		this.work.BorderSizePixel = 0;
		this.work.Visible = false;
		this.work.Parent = this.gui;
		round(this.work, new UDim(0.5, 0));
		this.workFill.BackgroundColor3 = GOLD;
		this.workFill.BorderSizePixel = 0;
		this.workFill.Parent = this.work;
		round(this.workFill, new UDim(0.5, 0));
		this.message.Size = UDim2.fromOffset(340, 28);
		this.message.Position = new UDim2(0.5, 0, 0, 46);
		this.message.AnchorPoint = new Vector2(0.5, 0);
		this.message.Visible = false;
		// Advice can be a long sentence, so it shrinks to fit rather than spilling out.
		this.message.TextScaled = true;
		const fit = new Instance("UITextSizeConstraint");
		fit.MaxTextSize = 18;
		fit.MinTextSize = 11;
		fit.Parent = this.message;
		const sides = new Instance("UIPadding");
		sides.PaddingLeft = new UDim(0, 10);
		sides.PaddingRight = new UDim(0, 10);
		sides.PaddingTop = new UDim(0, 5);
		sides.PaddingBottom = new UDim(0, 5);
		sides.Parent = this.message;
		round(this.message, new UDim(0, 8));

		this.hint.AutomaticSize = Enum.AutomaticSize.X;
		this.hint.Size = UDim2.fromOffset(0, 30);
		this.hint.Position = new UDim2(0.5, 0, 0.5, 34);
		this.hint.AnchorPoint = new Vector2(0.5, 0);
		this.hint.Visible = false;
		const inset = new Instance("UIPadding");
		inset.PaddingLeft = new UDim(0, 12);
		inset.PaddingRight = new UDim(0, 12);
		inset.Parent = this.hint;
		round(this.hint, new UDim(0, 8));

		this.lesson.AutomaticSize = Enum.AutomaticSize.X;
		this.lesson.Size = UDim2.fromOffset(0, 44);
		this.lesson.Position = UDim2.fromScale(0.5, 0.3);
		this.lesson.AnchorPoint = new Vector2(0.5, 0.5);
		this.lesson.BackgroundColor3 = READY;
		this.lesson.BackgroundTransparency = 0.1;
		this.lesson.Visible = false;
		const room = new Instance("UIPadding");
		room.PaddingLeft = new UDim(0, 18);
		room.PaddingRight = new UDim(0, 18);
		room.Parent = this.lesson;
		round(this.lesson, new UDim(0, 10));
		this.crosshair.Size = UDim2.fromOffset(8, 8);
		this.crosshair.Position = UDim2.fromScale(0.5, 0.5);
		this.crosshair.AnchorPoint = new Vector2(0.5, 0.5);
		this.crosshair.BackgroundColor3 = LIGHT;
		this.crosshair.Visible = false;
		this.crosshair.Parent = this.gui;
		round(this.crosshair, new UDim(0.5, 0));
		this.blocked.Text = "X";
		this.blocked.TextColor3 = Color3.fromRGB(255, 70, 60);
		this.blocked.Size = UDim2.fromOffset(30, 30);
		this.blocked.Position = UDim2.fromScale(0.5, 0.5);
		this.blocked.AnchorPoint = new Vector2(0.5, 0.5);
		this.blocked.Visible = false;

		this.status.Size = UDim2.fromOffset(280, 54);
		this.status.Position = new UDim2(0.5, 0, 1, -12);
		this.status.AnchorPoint = new Vector2(0.5, 1);
		this.status.BackgroundColor3 = DARK;
		this.status.BackgroundTransparency = 0.25;
		this.statusScale.Parent = this.status;
		this.status.Parent = this.gui;
		round(this.status, new UDim(0, 8));
		this.healthBar = bar(this.status, UDim2.fromOffset(12, 32), UDim2.fromOffset(256, 12));
		this.armorBar = bar(this.status, UDim2.fromOffset(12, 27), UDim2.fromOffset(256, 4));
		this.armorBar.BackgroundColor3 = STEEL;
		for (let i = 0; i < MOST_PIPS; i++) {
			const pip = new Instance("Frame");
			pip.Size = UDim2.fromOffset(16, 6);
			pip.Position = UDim2.fromOffset(196 + i * 20, 13);
			pip.BorderSizePixel = 0;
			pip.Parent = this.status;
			round(pip, new UDim(0.5, 0));
			this.pips.push(pip);
		}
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
		RunService.RenderStepped.Connect(() => this.turnStruck());
		this.healthText = plain(makeLabel(this.status, 16));
		this.healthText.Position = UDim2.fromOffset(12, 6);
		this.healthText.Size = UDim2.fromOffset(70, 20);
		style(this.weapon, 14);
		this.weapon.Name = "Weapon";
		this.weapon.Position = UDim2.fromOffset(82, 4);
		this.weapon.Size = UDim2.fromOffset(100, 24);
		this.weapon.Parent = this.status;
		round(this.weapon, new UDim(0, 6));
		this.ammo = plain(makeLabel(this.status, 16));
		this.ammo.TextXAlignment = Enum.TextXAlignment.Right;
		this.ammo.Position = UDim2.fromOffset(184, 6);
		this.ammo.Size = UDim2.fromOffset(84, 20);

		style(this.regroup, 14);
		this.regroup.Name = "Regroup";
		this.regroup.Text = "Regroup";
		this.regroup.Size = UDim2.fromOffset(170, 34);
		this.regroup.Position = UDim2.fromOffset(12, 176);
		this.regroup.Parent = this.gui;
		this.crewScale = [this.portraits[0].button, this.portraits[1].button, this.regroup].map((target) => {
			const shrink = new Instance("UIScale");
			shrink.Parent = target;
			return shrink;
		});
		round(this.regroup, new UDim(0, 8));

		this.keys.Size = UDim2.fromOffset(330, 60);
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

	public isTouch(): boolean {
		return UserInputService.PreferredInput === Enum.PreferredInput.Touch;
	}

	public setContext(text: string, ready: boolean, hold = false): void {
		const key = this.isTouch() ? "" : hold ? "\n[hold E]" : "\n[E]";
		this.context.Text = `${hold && this.isTouch() ? "Hold: " : ""}${text}${key}`;
		this.context.BackgroundColor3 = ready ? READY : DARK;
		this.context.TextTransparency = ready ? 0 : 0.5;
		// A button that does nothing is only in the way while strolling about.
		this.context.Visible = ready || this.setting === "fight";
	}

	/** How far along the action is, 0 to 1, or undefined when nothing is being done. */
	public setProgress(share: number | undefined): void {
		this.work.Visible = share !== undefined;
		this.workFill.Size = UDim2.fromScale(share ?? 0, 1);
	}

	public setRun(on: boolean, allowed: boolean): void {
		this.run.Text = on && allowed ? "Running" : "Run";
		this.run.BackgroundColor3 = on && allowed ? READY : DARK;
		this.run.TextTransparency = allowed ? 0 : 0.6;
	}

	/** The line at the top: the family's balance, or how a raid is going. */
	public setHeadline(text: string): void {
		this.progress.Text = text;
	}

	/** Attack controls only show where people fight, and nothing about the crew when they are not around. */
	public setSetting(setting: Setting): void {
		this.setting = setting;
		this.showButtons();
	}

	public setMessage(text: string | undefined): void {
		this.message.Text = text ?? "";
		this.message.Visible = text !== undefined;
	}

	public setBoss(me: FighterView): void {
		const { health, maxHealth, armor, maxArmor, weapon, gun, ammo, reserve, blocks, maxBlocks, phase } = me;
		this.healthText.Text = armor > 0 ? `${health} +${armor}` : tostring(health);
		this.healthBar.Size = UDim2.fromScale(health / maxHealth, 1);
		this.healthBar.BackgroundColor3 = health <= maxHealth * 0.3 ? Color3.fromRGB(206, 74, 62) : GREEN;
		this.armorBar.Size = UDim2.fromScale(maxArmor > 0 ? armor / maxArmor : 0, 1);
		(this.armorBar.Parent as Frame).Visible = maxArmor > 0;
		this.weapon.Text = WEAPONS[weapon].label;
		this.gunOut = isGun(weapon);
		this.gun = gun;
		if (!this.gunOut) this.ammo.Text = "";
		else this.ammo.Text = me.reloading ? "Reloading" : `${ammo} / ${reserve}`;
		// How much more the guard can take.
		this.pips.forEach((pip, index) => {
			pip.Visible = !this.gunOut && this.setting === "fight" && index < maxBlocks;
			const whole = index < blocks && phase !== "broken";
			pip.BackgroundColor3 = whole ? (phase === "guard" ? GOLD : STEEL) : Color3.fromRGB(70, 64, 62);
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

	private turnStruck(): void {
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
		sign.Size = UDim2.fromOffset(150, 30);
		sign.StudsOffsetWorldSpace = new Vector3(0, 2.6, 0);
		sign.AlwaysOnTop = true;
		sign.LightInfluence = 0;
		sign.Adornee = who;
		const label = plain(makeLabel(sign, 18), false);
		label.Size = UDim2.fromScale(1, 1);
		label.Text = word;
		label.TextColor3 = GOLD;
		label.TextStrokeTransparency = 0.35;
		sign.Parent = this.gui;
		const rise = new TweenInfo(0.7, Enum.EasingStyle.Quad, Enum.EasingDirection.Out);
		TweenService.Create(sign, rise, { StudsOffsetWorldSpace: new Vector3(0, 4, 0) }).Play();
		TweenService.Create(label, rise, { TextTransparency: 1, TextStrokeTransparency: 1 }).Play();
		Debris.AddItem(sign, 0.75);
	}

	public setAttackLabel(text: string, ordering: boolean): void {
		this.ordering = ordering;
		this.fire.Text = text;
		this.fire.BackgroundColor3 = ordering ? GOLD : READY;
		this.fire.TextColor3 = ordering ? DARK : LIGHT;
	}

	/** The second button: a guard up close, the sights with a gun. */
	public setAim(on: boolean, gun: boolean, blocked: boolean, ordering: boolean): void {
		const show = on && gun && !this.carrying;
		this.crosshair.Visible = (show && !blocked) || (ordering && this.isTouch());
		this.crosshair.BackgroundColor3 = ordering ? GOLD : LIGHT;
		this.blocked.Visible = show && blocked && !ordering;
		this.aim.Text = gun ? "Aim" : "Guard";
		this.aim.BackgroundColor3 = on ? READY : DARK;
	}

	/** What the selected recruit would do at the place being pointed at. */
	public setHint(text: string | undefined): void {
		this.hint.Text = text ?? "";
		this.hint.Visible = text !== undefined;
	}

	/** One big line in the middle, only while learning something. */
	public setLesson(text: string | undefined): void {
		this.lesson.Text = text ?? "";
		this.lesson.Visible = text !== undefined;
	}

	public setCrew(slot: number, card: CrewCard | undefined): void {
		const portrait = this.portraits[slot - 1];
		portrait.button.Visible = card !== undefined;
		if (card === undefined) return;
		portrait.name.Text = this.isTouch() ? card.name : `${slot}  ${card.name}`;
		portrait.weapon.Text = WEAPONS[card.weapon].label;
		portrait.line.Text = card.problem !== "" ? card.problem : card.status;
		portrait.line.TextColor3 = card.problem !== "" ? WARNING : LIGHT;
		portrait.bar.Size = UDim2.fromScale(card.health / MAX_HEALTH, 1);
		portrait.edge.Enabled = card.selected;
		portrait.button.BackgroundTransparency = card.out ? 0.6 : 0.25;
	}

	private roundButton(name: string, text: string): TextButton {
		const button = new Instance("TextButton");
		style(button, 14);
		button.Name = name;
		button.Text = text;
		button.TextWrapped = true;
		button.AnchorPoint = new Vector2(1, 1);
		button.Parent = this.gui;
		round(button, new UDim(0.5, 0));
		return button;
	}

	private portrait(slot: number): Portrait {
		const button = new Instance("TextButton");
		style(button, 14);
		button.Name = `Crew${slot}`;
		button.Text = "";
		button.Size = UDim2.fromOffset(170, 52);
		button.Position = UDim2.fromOffset(12, 60 + (slot - 1) * 58);
		button.Visible = false;
		button.Parent = this.gui;
		round(button, new UDim(0, 8));
		const name = plain(makeLabel(button, 15));
		name.Position = UDim2.fromOffset(10, 4);
		name.Size = UDim2.fromOffset(80, 18);
		const line = plain(makeLabel(button, 12));
		line.Position = UDim2.fromOffset(10, 22);
		line.Size = UDim2.fromOffset(152, 16);
		line.TextTruncate = Enum.TextTruncate.AtEnd;
		const weapon = new Instance("TextButton");
		style(weapon, 12);
		weapon.BackgroundColor3 = Color3.fromRGB(70, 64, 62);
		weapon.Position = UDim2.fromOffset(94, 3);
		weapon.Size = UDim2.fromOffset(70, 19);
		weapon.Parent = button;
		round(weapon, new UDim(0, 5));
		const edge = new Instance("UIStroke");
		edge.Color = GOLD;
		edge.Thickness = 3;
		edge.ApplyStrokeMode = Enum.ApplyStrokeMode.Border;
		edge.Enabled = false;
		edge.Parent = button;
		return {
			button,
			weapon,
			name,
			line,
			edge,
			bar: bar(button, UDim2.fromOffset(10, 42), UDim2.fromOffset(152, 5)),
		};
	}

	private showButtons(): void {
		const touch = this.isTouch();
		const attack = touch && this.setting === "fight" && !this.carrying;
		this.fire.Visible = attack || (touch && this.ordering);
		this.step.Visible = attack;
		this.draw.Visible = attack && this.gun !== undefined;
		this.draw.Text = this.gunOut ? "Put away" : WEAPONS[this.gun ?? "pistol"].label;
		this.aim.Visible = attack;
		this.shoulder.Visible = attack && this.gunOut;
		this.reload.Visible = attack && this.gunOut;
		this.run.Visible = touch;
		this.keys.Visible = !touch;
		this.keys.Text = this.setting === "fight" && this.gunOut ? GUN_KEYS : KEYS[this.setting];
		this.regroup.Visible = this.setting !== "strip";
	}

	/**
	 * [button, phone, tablet], each as [size, from the right, from the bottom].
	 * Roblox's jump button takes 25 to 95 by 20 to 90 on a phone, and 50 to 170
	 * by 90 to 210 on anything larger.
	 */
	private touchSpots(): ReadonlyArray<readonly [TextButton, Spot, Spot]> {
		return [
			[this.fire, [74, 108, 14], [100, 190, 90]],
			[this.context, [64, 192, 14], [86, 304, 90]],
			[this.step, [56, 118, 98], [76, 196, 204]],
			[this.draw, [46, 146, 164], [62, 230, 290]],
			[this.aim, [56, 26, 102], [76, 72, 224]],
			[this.run, [50, 186, 88], [68, 290, 190]],
			[this.reload, [46, 30, 170], [62, 78, 314]],
			[this.shoulder, [46, 88, 170], [62, 156, 296]],
		];
	}

	private layout(): void {
		const screen = this.gui.AbsoluteSize;
		const small = math.min(screen.X, screen.Y) <= 500;
		for (const [button, phone, tablet] of this.touchSpots()) {
			const [size, right, bottom] = small ? phone : tablet;
			button.Size = UDim2.fromOffset(size, size);
			button.Position = new UDim2(1, -right, 1, -bottom);
			button.TextSize = small ? 13 : 16;
		}
		if (!this.isTouch()) {
			this.context.Size = UDim2.fromOffset(92, 92);
			this.context.Position = new UDim2(1, -40, 1, -96);
		}
		// On a phone, centre the health panel in the space between the thumbstick and the buttons.
		this.statusScale.Scale = small ? 0.74 : 1;
		this.status.Position = small ? new UDim2(0.5, -73, 1, -8) : new UDim2(0.5, 0, 1, -12);
		// Phones steer with the bottom left corner; on PC that corner is free and the chat has the top.
		const touch = this.isTouch();
		const top = touch ? new UDim(0, math.max(GuiService.TopbarInset.Height, 48) + 8) : new UDim(1, -166);
		const shrink = small ? 0.82 : 1;
		for (const each of this.crewScale) each.Scale = shrink;
		this.portraits.forEach((portrait, index) => {
			portrait.button.Position = new UDim2(new UDim(0, 12), top.add(new UDim(0, index * 58 * shrink)));
		});
		this.regroup.Position = new UDim2(new UDim(0, 12), top.add(new UDim(0, 116 * shrink)));
		this.showButtons();
	}
}
