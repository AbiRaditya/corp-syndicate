/**
 * Everything on screen while playing: the instruments of the getaway car, brought out onto the street. What matters now
 * is there, and the rest goes away by itself. The round buttons are for thumbs, and the keys show while they are new.
 */

import { BRASS, DIM, HEADING, IVORY, SHOUT, STRONG } from "client/ui/family/theme";
import { openScreen } from "client/ui/curtain";
import { Action } from "client/ui/field/Action";
import { Cargo, cargoPlace } from "client/ui/field/Cargo";
import { Crew, CrewCard, Known } from "client/ui/field/Crew";
import { Danger } from "client/ui/field/Danger";
import { Keys, Setting } from "client/ui/field/Keys";
import { Mood, Objective } from "client/ui/field/Objective";
import { isTouch, Stage } from "client/ui/field/Stage";
import { dressTouchControls, Thumb, Thumbs } from "client/ui/field/Thumbs";
import { healthPlace, Vitals } from "client/ui/field/Vitals";
import { capitals } from "client/ui/letters";
import { strike } from "client/ui/motion";
import { capsule, edged, keyCap, measured, plate, words } from "client/ui/plates";
import { FighterView } from "client/world";
import { GunId, isGun } from "shared/combat/weapons";
import { Night } from "shared/night/night";

const RunService = game.GetService("RunService");
const StarterGui = game.GetService("StarterGui");
const TextChatService = game.GetService("TextChatService");

/** At home, what could be done next is said and then left alone. */
const ADVICE_SECONDS = 14;
/** From the edges of the screen. */
const EDGE = { large: 24, small: 8 };
/** Roblox's own buttons end above this line. */
const UNDER_MENU = { large: 62, small: 58 };

export type { CrewCard, Known } from "client/ui/field/Crew";
export type { Setting } from "client/ui/field/Keys";

export class Hud {
	private readonly stage = new Stage("StreetHud");
	private readonly thumbs = new Thumbs(this.stage);
	private readonly action = new Action(this.stage);
	private readonly crew = new Crew(this.stage);
	private readonly vitals = new Vitals(this.stage);
	private readonly objective = new Objective(this.stage);
	private readonly keys = new Keys(this.stage);
	private readonly danger = new Danger(this.stage);
	private readonly cargo = new Cargo(this.stage);

	public readonly context = this.action.button;
	public readonly fire = this.thumbs.button("Strike");
	public readonly step = this.thumbs.button("Step");
	public readonly draw = this.thumbs.button("Gun");
	public readonly aim = this.thumbs.button("Guard");
	public readonly reload = this.thumbs.button("Reload");
	public readonly shoulder = this.thumbs.button("Swap");
	public readonly run = this.thumbs.button("Run");
	public readonly toss = this.thumbs.button("Toss");
	public readonly portraits = this.crew.cards;
	public readonly weapon = this.vitals.weapon;
	public readonly regroup = plate(this.stage.frame, "Regroup", "Regroup", 17).button;
	private readonly regroupKey = keyCap(this.regroup, "G", 14);
	/** Stops aiming an order, and leaves the recruit to what they were doing. */
	public readonly cancel = plate(this.stage.frame, "CancelOrder", "Cancel", 17).button;
	/** Sends everyone who is ready. */
	private readonly goPlate = plate(this.stage.frame, "Go", "Go", 20);
	public readonly go = this.goPlate.button;
	/** The way into the back room. */
	public readonly room = plate(this.stage.frame, "BackRoom", "Back room", 18).button;
	private readonly roomKey = keyCap(this.room, "B", 15);

	private readonly hint = capsule(this.stage.frame, "Hint");
	private readonly hintWords = words(this.hint, "Words", 18, STRONG);
	private readonly lesson = words(this.stage.frame, "Lesson", 38, SHOUT, IVORY);

	private message = "";
	private progress = "";
	private saidAt = os.clock();
	private menus = false;
	private wheelOpen = false;
	private litUntil = 0;
	private gunOut = false;
	private gun: GunId | undefined;
	private carrying = false;
	private setting: Setting = "home";
	private ordering = false;
	/** There is something to do with the action button. */
	private ready = false;
	private readonly unwanted = new Set<string>();

	constructor() {
		const { cancel, go, hintWords, lesson, room, stage } = this;
		cancel.AnchorPoint = new Vector2(1, 1);
		this.action.keepBeside(this.cargo.frame);
		go.Visible = false;
		this.hint.AnchorPoint = new Vector2(0.5, 0);
		this.hint.Visible = false;
		hintWords.TextXAlignment = Enum.TextXAlignment.Center;
		lesson.AnchorPoint = new Vector2(0.5, 0);
		lesson.Size = new UDim2(0.8, 0, 0, 54);
		lesson.TextXAlignment = Enum.TextXAlignment.Center;
		lesson.Visible = false;
		edged(lesson, 1.8);
		for (const button of [room, this.regroup, go]) button.FontFace = HEADING;
		for (const key of [this.roomKey, this.regroupKey]) {
			key.AnchorPoint = new Vector2(0, 0.5);
			key.Position = new UDim2(0, 6, 0.5, 0);
		}
		stage.onLayout(() => this.layout());
		RunService.RenderStepped.Connect((dt) => {
			if (!stage.gui.Enabled) return;
			this.vitals.step(dt);
			this.action.step(dt);
			this.danger.step();
		});
		// No tools in this game, and the number keys pick recruits.
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false);
		// The crew has the corner where the chat usually opens.
		const chat = TextChatService.FindFirstChildOfClass("ChatWindowConfiguration");
		if (chat !== undefined) {
			chat.HorizontalAlignment = Enum.HorizontalAlignment.Right;
			chat.VerticalAlignment = Enum.VerticalAlignment.Center;
		}
		task.spawn(dressTouchControls);
	}

	/** Away for as long as anybody wants it to be. `who` is whoever asks. */
	public setShown(on: boolean, who: string): void {
		if (on) this.unwanted.delete(who);
		else this.unwanted.add(who);
		openScreen(this.stage.gui, this.unwanted.size() === 0);
	}

	public isTouch(): boolean {
		return isTouch();
	}

	/** `at` is what it is about, if that is known. */
	public setContext(text: string, ready: boolean, hold = false, at?: Vector3): void {
		this.action.say(text, hold);
		this.action.setPlace(at);
		this.ready = ready;
		this.showContext();
	}

	/** A button that does nothing is only in the way, and so is this one while an order is being aimed. */
	private showContext(): void {
		this.context.Visible = this.ready && !this.ordering && !this.wheelOpen;
	}

	/** How far along the action is, 0 to 1, or undefined when nothing is being done. */
	public setProgress(share: number | undefined): void {
		this.action.setProgress(share);
	}

	public setRun(on: boolean, allowed: boolean): void {
		const runs = on && allowed;
		this.run.Text = runs ? "Running" : "Run";
		this.run.TextColor3 = runs ? BRASS : IVORY;
		this.run.TextTransparency = allowed ? 0 : 0.6;
	}

	/** From 0, just tossed, to 1, ready for the next. */
	public setToss(share: number): void {
		this.toss.TextTransparency = share >= 1 ? 0 : 0.6;
	}

	/** The small line: the family's balance, or how a raid is going. */
	public setHeadline(text: string): void {
		if (text === this.progress) return;
		this.progress = text;
		this.saidAt = os.clock();
		this.objective.say(this.message, this.progress);
	}

	/** What to do now, over the small line. */
	public setMessage(text: string | undefined): void {
		if ((text ?? "") === this.message) return;
		this.message = text ?? "";
		this.saidAt = os.clock();
		this.objective.say(this.message, this.progress);
	}

	/** Whether anybody knows yet. Missing where nobody is on watch. */
	public setMood(mood: Mood | undefined): void {
		this.objective.setMood(mood);
	}

	/** What is in the car, on a night. */
	public setNight(night: Night | undefined): void {
		this.cargo.show(night);
	}

	/** Say it once more, for somebody who has just been looking at something else. */
	public remind(): void {
		this.saidAt = os.clock();
	}

	/** Attack controls only show where people fight, and nothing about the crew when they are not around. */
	public setSetting(setting: Setting): void {
		const changed = setting !== this.setting;
		if (changed) this.saidAt = os.clock();
		this.setting = setting;
		if (changed) this.layout();
		else this.showButtons();
	}

	/** The back room is closed while there is work to do outside. */
	public showMenus(visible: boolean): void {
		if (visible === this.menus) return;
		this.menus = visible;
		this.layout();
	}

	/** Who the crew are, for their windows. */
	public setFaces(faces: ReadonlyArray<Known>): void {
		this.crew.setFaces(faces);
	}

	public setBoss(me: FighterView): void {
		this.vitals.show(me, this.setting === "fight", this.isCalmHere());
		this.gunOut = isGun(me.weapon);
		this.gun = me.gun;
		this.carrying = me.holding !== "";
		this.showButtons();
	}

	public showHitFrom(from: Vector3, heavy: boolean): void {
		this.danger.struckBy(from, heavy);
	}

	public warnFrom(from: Vector3, seconds: number): void {
		this.danger.warn(from, seconds);
	}

	/** One word beside somebody: Blocked, Parry, Guard broken. */
	public sayAbove(who: BasePart | undefined, word: string): void {
		this.danger.say(who, word);
	}

	/** Somebody stands open: strike now. Gone the moment it is too late. */
	public lightStrike(seconds: number): void {
		const ends = os.clock() + seconds;
		this.litUntil = ends;
		if (isTouch()) strike(this.fire, 1.25);
		else this.setHint("Click to strike back");
		task.delay(seconds, () => {
			if (this.litUntil !== ends) return;
			this.litUntil = 0;
			if (!isTouch() && !this.ordering) this.setHint(undefined);
		});
	}

	/** While an order is being aimed, confirming it takes the place of Strike and Fire. */
	public setAttackLabel(text: string, ordering: boolean): void {
		this.fire.Text = text;
		if (ordering === this.ordering) return;
		this.ordering = ordering;
		this.layout();
	}

	/** The second button: a guard up close, the sights with a gun. */
	public setAim(on: boolean, gun: boolean, blocked: boolean, ordering: boolean): void {
		const aims = on && gun && !this.carrying;
		const orders = ordering && isTouch();
		this.danger.aim(aims || orders, aims && blocked && !ordering, ordering ? BRASS : IVORY);
		this.aim.Text = gun ? "Aim" : "Guard";
		this.aim.TextColor3 = on ? BRASS : IVORY;
	}

	/** What the selected recruit would do at the place being pointed at. */
	public setHint(text: string | undefined): void {
		const { hint, hintWords, stage } = this;
		hint.Visible = text !== undefined;
		if (text === undefined || text === hintWords.Text) return;
		hintWords.Text = text;
		hintWords.TextWrapped = true;
		const { X, Y } = measured(hintWords, stage.small ? 300 : 460, stage.zoom);
		hintWords.Size = UDim2.fromScale(1, 1);
		hint.Size = UDim2.fromOffset(X + 36, Y + 12);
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
		this.go.Text = capitals(isTouch() ? text : `C  ${text}`);
		this.goPlate.setMain(everyone);
	}

	/** One big line in the middle, only while learning something. */
	public setLesson(text: string | undefined): void {
		const said = text !== undefined ? capitals(text) : "";
		const fresh = said !== "" && said !== this.lesson.Text;
		this.lesson.Text = said;
		this.lesson.Visible = said !== "";
		if (fresh) strike(this.lesson, 1.4);
	}

	public setCrew(slot: number, card: CrewCard | undefined): void {
		this.crew.show(slot, card, this.setting === "fight" || this.setting === "sneak");
	}

	/** Nobody here wants to hurt anybody. */
	private isCalmHere(): boolean {
		return this.setting === "home" || this.setting === "strip" || this.setting === "bag";
	}

	private showButtons(): void {
		const touch = isTouch();
		const { small } = this.stage;
		const { ordering, setting, wheelOpen } = this;
		const calm = this.isCalmHere();
		const driving = setting === "wheel" || setting === "rolling";
		this.vitals.frame.Visible = !(calm && small) && !(wheelOpen && small);
		this.vitals.setDriving(driving);
		const said = !calm || os.clock() - this.saidAt < ADVICE_SECONDS;
		// On a phone both windows stand here while the wheel is open.
		const something = this.message !== "" || this.progress !== "";
		this.objective.frame.Visible = something && said && !(wheelOpen && small);
		this.room.Visible = this.menus && !wheelOpen;
		const sneaks = setting === "sneak";
		const attack =
			touch && (sneaks || setting === "fight" || setting === "bag") && !this.carrying && !ordering && !wheelOpen;
		const shown: Record<Thumb, boolean> = {
			Strike: attack || (touch && ordering && !wheelOpen),
			// Nobody swings at somebody they have not seen, so there is nothing to step out of.
			Step: attack && !sneaks,
			Gun: attack && this.gun !== undefined,
			Guard: attack && (!sneaks || this.gunOut),
			Toss: attack && sneaks && !this.gunOut,
			Swap: attack && this.gunOut,
			Reload: attack && this.gunOut,
			Run: touch && !ordering && !driving && !wheelOpen,
		};
		for (const [name, on] of pairs(shown)) this.thumbs.button(name).Visible = on;
		this.draw.Text = this.gunOut ? "Holster" : "Gun";
		this.cancel.Visible = touch && ordering && !wheelOpen;
		this.regroup.Visible = !wheelOpen && !calm && !driving && this.crew.anyBusy();
		const which = ordering ? "order" : setting === "fight" && this.gunOut ? "gun" : setting;
		this.keys.show(which, touch || wheelOpen);
		this.showContext();
	}

	private layout(): void {
		const { stage } = this;
		const { small } = stage;
		this.lesson.Position = UDim2.fromScale(0.5, small ? 0.34 : 0.24);
		this.lesson.TextSize = small ? 26 : 38;
		this.hint.Position = new UDim2(0.5, 0, 0.5, small ? 30 : 44);
		this.hintWords.TextSize = small ? 15 : 18;
		this.thumbs.layout();
		this.action.layout();
		this.crew.layout();
		this.vitals.layout();
		if (small) this.layoutPhone();
		else this.layoutLarge();
		this.layoutOrders(small);
		this.showButtons();
	}

	/** The sign in the middle, the crew in one corner and the Boss in the other. Thumbs get the lower corners of a tablet. */
	private layoutLarge(): void {
		const { crew, go, keys, objective, regroup, room, stage, vitals } = this;
		const { large: edge } = EDGE;
		const touch = isTouch();
		const top = UNDER_MENU.large;
		const driving = this.setting === "wheel" || this.setting === "rolling";
		objective.layout(470);
		// The mirror has the middle during a chase.
		objective.frame.AnchorPoint = new Vector2(driving ? 1 : 0.5, 0);
		objective.frame.Position = driving ? new UDim2(1, -edge - 38, 0, 12) : new UDim2(0.5, 0, 0, 12);
		crew.frame.AnchorPoint = Vector2.zero;
		crew.frame.Position = UDim2.fromOffset(edge, top);
		const under = top + crew.size().Y + 14;
		// The cards end in fins.
		this.action.keepUnder(new Vector2(edge + crew.size().X + 34, top + crew.size().Y));
		this.cargo.layout();
		this.cargo.frame.Position = cargoPlace(stage, under);
		const { anchor, at } = healthPlace(stage);
		vitals.frame.AnchorPoint = anchor;
		vitals.frame.Position = at;
		regroup.AnchorPoint = Vector2.zero;
		regroup.Size = UDim2.fromOffset(touch ? 146 : 166, touch ? 48 : 42);
		regroup.Position = UDim2.fromOffset(edge, under);
		this.regroupKey.Visible = !touch;
		regroup.Text = touch ? "REGROUP" : "    REGROUP";
		regroup.TextSize = 20;
		room.AnchorPoint = new Vector2(0, touch ? 0 : 1);
		room.Size = UDim2.fromOffset(touch ? 148 : 176, 46);
		room.Position = touch ? UDim2.fromOffset(edge, under) : new UDim2(0, edge, 1, -edge - vitals.size().Y - 14);
		this.roomKey.Visible = !touch;
		room.Text = touch ? "BACK ROOM" : "    BACK ROOM";
		room.TextSize = 18;
		go.Size = UDim2.fromOffset(240, 50);
		go.AnchorPoint = new Vector2(0.5, 1);
		go.Position = new UDim2(0.5, 0, 1, -112);
		go.TextSize = 20;
		keys.frame.Position = new UDim2(1, -edge, 1, -edge);
	}

	/** Everything along the top, because both lower corners belong to thumbs and the middle to whoever is fought. */
	private layoutPhone(): void {
		const { crew, go, objective, regroup, room, stage, vitals } = this;
		const { small: edge } = EDGE;
		const row = UNDER_MENU.small;
		this.cargo.layout();
		this.cargo.frame.Position = cargoPlace(stage, 0);
		const menu = math.max(stage.menuEnd() + 8, edge);
		this.action.keepUnder(Vector2.zero);
		const { X: across, Y: tall } = crew.size();
		const aside = this.wheelOpen ? 320 : edge;
		crew.frame.AnchorPoint = new Vector2(1, 0);
		crew.frame.Position = new UDim2(1, -aside, 0, 6);
		objective.frame.AnchorPoint = Vector2.zero;
		objective.frame.Position = UDim2.fromOffset(menu, 6);
		objective.layout(math.max(180, stage.size.X - across - edge - menu - 12));
		vitals.frame.AnchorPoint = Vector2.zero;
		vitals.frame.Position = healthPlace(stage).at;
		regroup.AnchorPoint = new Vector2(1, 0);
		regroup.Size = UDim2.fromOffset(112, 44);
		regroup.Position = new UDim2(1, -edge, 0, tall + 14);
		regroup.Text = "REGROUP";
		regroup.TextSize = 16;
		this.regroupKey.Visible = false;
		room.AnchorPoint = Vector2.zero;
		room.Size = UDim2.fromOffset(118, 44);
		room.Position = UDim2.fromOffset(edge, row);
		room.Text = "BACK ROOM";
		room.TextSize = 16;
		this.roomKey.Visible = false;
		go.Size = UDim2.fromOffset(170, 44);
		go.AnchorPoint = new Vector2(1, 0);
		go.Position = new UDim2(1, -edge - 120, 0, tall + 14);
		go.TextSize = 16;
	}

	/** Confirming an order takes more room than a strike. */
	private layoutOrders(small: boolean): void {
		const { cancel, fire } = this;
		if (this.ordering) {
			fire.Size = UDim2.fromOffset(small ? 132 : 180, small ? 54 : 70);
			fire.TextSize = small ? 18 : 24;
		}
		cancel.Size = UDim2.fromOffset(small ? 96 : 124, small ? 46 : 56);
		cancel.Position = small ? new UDim2(1, -104, 1, -84) : new UDim2(1, -190, 1, -172);
		cancel.TextColor3 = DIM.Lerp(IVORY, 0.6);
	}
}
