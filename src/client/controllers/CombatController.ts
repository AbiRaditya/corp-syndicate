/**
 * Striking, guarding, aiming and shooting. Only ever asks the server, but
 * draws the player's own moves at once, by the same rules the server uses.
 */

import { BodyPoser } from "client/combat/BodyPoser";
import { isCalm } from "client/combat/comfort";
import { Impact } from "client/combat/Impact";
import { bind } from "client/input";
import { Hud } from "client/ui/Hud";
import { commandSlots, FighterView, flat, lookAlong, myRaid, myWhereabouts, watchMood } from "client/world";
import { inMeleeReach } from "shared/combat/combatRules";
import { FightEvent } from "shared/combat/events";
import {
	chainStep,
	finishStrike,
	HEAVY_HOLD_SECONDS,
	newStance,
	OPEN_SECONDS,
	PLAIN_SKILL,
	settle,
	startStrike,
	stun,
} from "shared/combat/melee";
import { GunId, GUNS, isGun, MELEE, MeleeId, Strike } from "shared/combat/weapons";
import { RemoteName, waitForRemote } from "shared/remotes";
import { FIGHT_CONTEXT, startSidestep, STEP_ACTION } from "shared/sim/sidestep";
import { startSwings } from "shared/sim/swing";
import { DRIVE_SLOPE, DRIVE_TOP } from "shared/sim/driving";

const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");
const gameSettings = UserSettings().GetService("UserGameSettings");

const player = Players.LocalPlayer;
const NORMAL_VIEW = 70;
const AIM_VIEW = 52;
const NORMAL_ZOOM = 24;
const PARRY_CLOSER = 9;
const PARRY_SECONDS = 0.45;
const AIM_ZOOM = 9;
const SHOULDER = 2.2;
const BESIDE = 2;
const HIGHER = 1.1;
/** Thumbs are less precise than a mouse, so a near miss counts as pointing at a rival. */
const TOUCH_ASSIST_DEGREES = 7;
/** Firing from the hip on a phone has no dot to go by, so it is more forgiving. */
const TOUCH_HIP_DEGREES = 22;
const TOUCH_ASSIST_RANGE = 75;
/** A press just before the last strike is over still counts. */
const EARLY_SECONDS = 0.3;
/** Any distance will do: only the direction counts. */
const SWINGS_AHEAD = 10;
/** A rival this near leaves no time to read. */
const PRESSED_WITHIN = 20;
/** Close enough for a lesson to be about you. */
const LESSON_REACH = 14;

interface Aimed {
	readonly point: Vector3;
	/** Id of the fighter there, if it is one. */
	readonly at?: string;
}
/** Shots leave from here, as on the server. */
const CHEST = new Vector3(0, 1.2, 0);
/** The server answers within this, or not at all. */
const ECHO_SECONDS = 1;

export class CombatController {
	private aiming = false;
	private guarding = false;
	private side = 1;
	private fighters: ReadonlyArray<FighterView> = [];
	/** What this screen believes the player is in the middle of. The server has the last word. */
	private readonly stance = newStance();
	private pressedAt: number | undefined;
	private waiting: Strike | undefined;
	private waitingUntil = 0;
	private readonly strikes = waitForRemote(RemoteName.Strike);
	private readonly shots = waitForRemote(RemoteName.Shoot);
	private readonly guards = waitForRemote(RemoteName.Guard);
	/** What was in their hands a moment ago, and whether they were giving an order. */
	private hands = "";
	private parriedAt = -math.huge;
	private nextShotAt = 0;
	/** Rounds in the gun as last heard, and shots since. */
	private ammoSeen = 0;
	private firedSince = 0;
	/** When each shot was drawn that the server has not answered yet. */
	private readonly unconfirmed = new Array<number>();
	private aside = Vector3.zero;
	/** While a recruit is selected the attack button confirms the order instead. */
	public onConfirm: (() => void) | undefined;
	/** Something other than a person that a strike would land on, from where this body stands. */
	public meets: (root: BasePart) => boolean = () => false;
	/** The other mouse button forgets about it. */
	public onCancel: (() => void) | undefined;

	constructor(
		private readonly hud: Hud,
		private readonly poser: BodyPoser,
		private readonly impact: Impact,
	) {
		const reload = waitForRemote(RemoteName.Reload);
		const loadout = waitForRemote(RemoteName.Loadout);
		const draw = waitForRemote(RemoteName.Draw);

		bind(
			{ name: "Attack", key: Enum.KeyCode.MouseLeftButton, button: hud.fire },
			() => this.press(),
			() => this.release(),
		);
		bind({ name: "Reload", key: Enum.KeyCode.R, button: hud.reload }, () => reload.FireServer());
		bind({ name: "Draw", key: Enum.KeyCode.V, button: hud.draw }, () => draw.FireServer());
		bind({ name: "Shoulder", key: Enum.KeyCode.Q, button: hud.shoulder }, () => {
			this.side = -this.side;
		});
		bind(
			{ name: "Aim", key: Enum.KeyCode.MouseRightButton },
			() => this.second(true),
			() => this.second(false),
		);
		// A guard is held up. Holding a thumb on Aim would leave none for the camera, so that one toggles.
		bind(
			{ name: "TouchAim", button: hud.aim },
			() => (this.hasGunOut() ? this.setAim(!this.aiming) : this.setGuard(true)),
			() => this.setGuard(false),
		);
		task.spawn(() => {
			const step = player.WaitForChild(FIGHT_CONTEXT).WaitForChild(STEP_ACTION);
			const touch = new Instance("InputBinding");
			touch.UIButton = hud.step;
			touch.Parent = step;
		});
		// The same steps the server takes, so that nobody waits for it. It tells the others.
		startSidestep(() => {});
		startSwings();
		hud.weapon.Activated.Connect(() => loadout.FireServer(0));
		hud.portraits.forEach((portrait, index) =>
			portrait.weapon.Activated.Connect(() => loadout.FireServer(commandSlots()[index])),
		);
		waitForRemote(RemoteName.Fight).OnClientEvent.Connect((event) => {
			this.feel(event as FightEvent);
			this.teach(event as FightEvent);
			this.confirmShot(event as FightEvent);
			poser.tell(event as FightEvent);
			impact.tell(event as FightEvent);
		});
		impact.onStruck = (from, heavy) => hud.showHitFrom(from, heavy);
		impact.onThreat = (from, seconds) => hud.warnFrom(from, seconds);
		impact.onWord = (id, word) => hud.sayAbove(this.fighters.find((each) => each.id === id)?.root, word);
		RunService.RenderStepped.Connect((dt) => {
			this.moveCamera(dt);
			this.act();
		});
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.fighters = fighters;
		const me = this.me();
		if (me === undefined) return;
		const gunOut = isGun(me.weapon);
		const hands = `${me.weapon} ${me.holding} ${this.onConfirm !== undefined}`;
		// Changing weapons, putting something down or giving an order never ends in a swing nobody meant.
		if (hands !== this.hands) this.letGo(me);
		this.hands = hands;
		if (this.aiming && (me.holding !== "" || me.down || !gunOut)) this.setAim(false);
		if (this.guarding && (me.holding !== "" || me.down || gunOut)) this.setGuard(false);
		this.hud.setBoss(me);
		const raid = myRaid();
		const seat = me.model?.PrimaryPart;
		if (seat?.GetAttribute(DRIVE_TOP) !== undefined)
			this.hud.setSetting(seat.GetAttribute(DRIVE_SLOPE) !== undefined ? "rolling" : "wheel");
		else if (raid !== undefined)
			this.hud.setSetting(raid.peaceful ? "quiet job" : watchMood() === "quiet" ? "sneak" : "fight");
		// Gloves on, in the yard: the same buttons as in a fight.
		else if (me.encounter !== 0) this.hud.setSetting("fight");
		else this.hud.setSetting(myWhereabouts() === "strip" ? "strip" : "home");
		const ordering = this.onConfirm !== undefined;
		this.hud.setAttackLabel(ordering ? "Confirm" : gunOut ? "Fire" : "Strike", ordering);
		this.hud.setAim(this.aiming || this.guarding, gunOut, this.aiming && this.isBlocked(me), ordering);
	}

	/** Somebody on the other side is close enough to matter. */
	public isPressed(): boolean {
		const me = this.me();
		if (me?.root === undefined || me.encounter === 0 || me.down) return false;
		const at = me.root.Position;
		return this.fighters.some(
			(each) =>
				!each.mine &&
				!each.down &&
				!each.sittingOut &&
				each.encounter === me.encounter &&
				each.team !== me.team &&
				each.root !== undefined &&
				each.root.Position.sub(at).Magnitude < PRESSED_WITHIN,
		);
	}

	/** What the dot is on, while the player aims. */
	public aimsAt(): Vector3 | undefined {
		return this.aiming ? this.aimPoint() : undefined;
	}

	/** Where a click or the centre dot is pointing. */
	public pointer(): Vector2 {
		if (this.aiming || this.hud.isTouch()) return Workspace.CurrentCamera!.ViewportSize.div(2);
		const mouse = UserInputService.GetMouseLocation();
		return new Vector2(mouse.X, mouse.Y);
	}

	private me(): FighterView | undefined {
		return this.fighters.find((each) => each.mine && each.slot === 0);
	}

	private hasGunOut(): boolean {
		const me = this.me();
		return me !== undefined && isGun(me.weapon);
	}

	/** Free to attack or defend, as far as this screen knows. */
	private ableTo(me: FighterView | undefined): me is FighterView {
		return me !== undefined && me.encounter !== 0 && me.holding === "" && !me.down && !me.sittingOut;
	}

	// ── The attack button ──────────────────────────────────────────────────

	private press(): void {
		if (this.onConfirm !== undefined) {
			this.onConfirm();
			return;
		}
		const me = this.me();
		if (!this.ableTo(me)) return;
		if (isGun(me.weapon)) {
			this.shoot(me, me.weapon);
			return;
		}
		this.pressedAt = os.clock();
		this.poser.charge(me.id, true);
	}

	/** Heard and felt at once. The server still decides whether and what it hits. */
	private shoot(me: FighterView, gun: GunId): void {
		const { point, at } = this.aimed();
		this.shots.FireServer(point, at);
		const now = os.clock();
		// Changes on its way back from the server would make an empty gun go off.
		if (me.ammo !== this.ammoSeen) {
			this.ammoSeen = me.ammo;
			this.firedSince = 0;
		}
		if (me.reloading || me.ammo - this.firedSince <= 0 || now < this.nextShotAt || me.root === undefined) return;
		this.firedSince += 1;
		this.nextShotAt = now + GUNS[gun].interval;
		const chest = me.root.Position.add(CHEST);
		const way = point.sub(chest);
		if (way.Magnitude < 0.5) return;
		this.unconfirmed.push(now);
		this.poser.shotNow(me.id, gun);
		this.impact.shotNow(gun, chest.add(way.Unit.mul(2.4)), point);
	}

	/** A shot of ours that this screen had not expected is still heard and felt, a moment late. */
	private confirmShot(event: FightEvent): void {
		if (event.kind !== "shot" || event.id !== this.me()?.id) return;
		const now = os.clock();
		while (this.unconfirmed.size() > 0 && now - this.unconfirmed[0] > ECHO_SECONDS) this.unconfirmed.shift();
		if (this.unconfirmed.shift() !== undefined) return;
		this.poser.shotNow(event.id, event.gun);
		this.impact.shotNow(event.gun, event.from, event.ends[0] ?? event.from);
	}

	/** Whatever was being held or waited for no longer counts. It takes a fresh press. */
	private letGo(me: FighterView): void {
		if (this.pressedAt !== undefined) this.poser.charge(me.id, false);
		this.pressedAt = undefined;
		this.waiting = undefined;
	}

	/** Let go in time and it is a light strike. Holding on commits to a heavy one. */
	private release(): void {
		const since = this.pressedAt;
		if (since === undefined) return;
		this.pressedAt = undefined;
		this.want("light");
	}

	private act(): void {
		const now = os.clock();
		if (this.pressedAt !== undefined && now - this.pressedAt >= HEAVY_HOLD_SECONDS) {
			this.pressedAt = undefined;
			this.want("heavy");
		}
		if (this.waiting === undefined) return;
		if (now > this.waitingUntil) {
			this.waiting = undefined;
			return;
		}
		const strike = this.waiting;
		if (this.strikeNow(strike)) this.waiting = undefined;
	}

	private want(strike: Strike): void {
		const me = this.me();
		if (me !== undefined) this.poser.charge(me.id, false);
		if (this.strikeNow(strike)) return;
		this.waiting = strike;
		this.waitingUntil = os.clock() + EARLY_SECONDS;
	}

	private strikeNow(strike: Strike): boolean {
		const me = this.me();
		if (!this.ableTo(me) || isGun(me.weapon) || me.phase === "broken" || me.phase === "open") return false;
		const { weapon } = me;
		const now = os.clock();
		const lands = startStrike(this.stance, weapon, strike, now);
		if (lands === undefined) return false;
		this.strikes.FireServer(strike, this.swingPoint(me));
		this.poser.strikeNow(me.id, weapon, strike, chainStep(this.stance), lands - now);
		this.impact.swing(me, weapon, strike, lands - now, chainStep(this.stance));
		task.delay(lands - now, () => {
			const landed = os.clock();
			finishStrike(this.stance, weapon, this.wouldTouch(weapon), landed, PLAIN_SKILL);
			settle(this.stance, landed);
		});
		return true;
	}

	/** A swing goes where they walk, or else where they face. Never where the camera happens to look. */
	private swingPoint({ root, model }: FighterView): Vector3 {
		if (root === undefined) return Vector3.zero;
		const walk = model?.FindFirstChildOfClass("Humanoid")?.MoveDirection ?? Vector3.zero;
		// Behind a guard they step sideways and keep facing ahead.
		const way = walk.Magnitude > 0.1 && !this.guarding ? walk.Unit : root.CFrame.LookVector;
		return root.Position.add(way.mul(SWINGS_AHEAD));
	}

	/** A guess, only to know when the next strike may start. */
	private wouldTouch(weapon: MeleeId): boolean {
		const me = this.me();
		if (me?.root === undefined) return false;
		const from = flat(me.root.Position);
		const facing = flat(me.root.CFrame.LookVector);
		if (this.meets(me.root)) return true;
		return this.fighters.some(
			(each) =>
				!each.mine &&
				!each.down &&
				!each.sittingOut &&
				each.encounter === me.encounter &&
				each.root !== undefined &&
				inMeleeReach(from, facing, flat(each.root.Position), MELEE[weapon].reach),
		);
	}

	/** What a blow does to this player counts on their own screen as well, or it would draw swings that never happen. */
	private feel(event: FightEvent): void {
		if (event.kind !== "contact" || event.id !== this.me()?.id) return;
		if (event.contact === "hit") {
			stun(this.stance, event.weapon, event.heavy ? "heavy" : "light", os.clock());
			if (event.stops === true) this.waiting = undefined;
		} else if (event.contact === "parried") {
			this.stance.side = event.answer;
			this.parriedAt = os.clock();
			this.poser.slowDown();
		}
	}

	/** A slow first punch comes with a word about what to do. */
	private teach(event: FightEvent): void {
		if (event.kind === "contact" && event.contact === "parried" && event.id === this.me()?.id) {
			// Exactly as long as they stand open.
			this.hud.lightStrike(OPEN_SECONDS);
		}
		if (event.kind !== "strike" || event.lesson !== true) return;
		const [from, me] = [this.fighters.find((each) => each.id === event.id)?.root, this.me()?.root];
		if (from === undefined || me === undefined || from.Position.sub(me.Position).Magnitude > LESSON_REACH) return;
		this.hud.setLesson(this.hud.isTouch() ? "Hold Guard now" : "Hold right click to guard");
		task.delay(event.seconds + 0.5, () => this.hud.setLesson(undefined));
	}

	// ── Guard and aim ──────────────────────────────────────────────────────

	private second(on: boolean): void {
		if (on && this.onConfirm !== undefined) {
			this.onCancel?.();
			return;
		}
		if (on && !this.hasGunOut()) this.setGuard(true);
		else if (on) this.setAim(true);
		else {
			this.setAim(false);
			this.setGuard(false);
		}
	}

	private setGuard(on: boolean): void {
		const me = this.me();
		const allowed = on && this.ableTo(me) && !isGun(me.weapon);
		if (allowed === this.guarding) return;
		this.guarding = allowed;
		this.guards.FireServer(allowed);
		if (me !== undefined) this.poser.guardNow(me.id, allowed);
		this.turnWithCamera();
	}

	private setAim(on: boolean): void {
		const me = this.me();
		const allowed = on && me?.holding === "" && !me.down && isGun(me.weapon) && myRaid() !== undefined;
		this.aiming = allowed;
		this.poser.aiming = allowed;
		player.CameraMaxZoomDistance = allowed ? AIM_ZOOM : NORMAL_ZOOM;
		this.turnWithCamera();
	}

	/** A guard only stops what is in front, so the player faces wherever they look. */
	private turnWithCamera(): void {
		gameSettings.RotationType =
			this.aiming || this.guarding ? Enum.RotationType.CameraRelative : Enum.RotationType.MovementRelative;
	}

	// ── Pointing ───────────────────────────────────────────────────────────

	private ownModels(): Array<Instance> {
		const out = new Array<Instance>();
		for (const each of this.fighters) if (each.mine && each.model !== undefined) out.push(each.model);
		return out;
	}

	private aimPoint(): Vector3 {
		return this.aimed().point;
	}

	/** Where the shot should go, and who is there. */
	private aimed(): Aimed {
		const { position, part } = lookAlong(this.pointer(), this.ownModels());
		const there = part && this.fighters.find((each) => each.model !== undefined && part.IsDescendantOf(each.model));
		const aimed: Aimed = { point: position, at: there?.id };
		return this.hud.isTouch() ? this.assist(aimed) : aimed;
	}

	private assist(aimed: Aimed): Aimed {
		const { point } = aimed;
		const me = this.me();
		if (me?.root === undefined) return aimed;
		const from = me.root.Position;
		const wanted = point.sub(from).Unit;
		let best = aimed;
		let bestDot = math.cos(math.rad(this.aiming ? TOUCH_ASSIST_DEGREES : TOUCH_HIP_DEGREES));
		for (const each of this.fighters) {
			if (each.mine || each.down || each.root === undefined || each.encounter !== me.encounter) continue;
			const gap = each.root.Position.sub(from);
			if (gap.Magnitude > TOUCH_ASSIST_RANGE) continue;
			const dot = gap.Unit.Dot(wanted);
			if (dot > bestDot) {
				best = { point: each.root.Position, at: each.id };
				bestDot = dot;
			}
		}
		return best;
	}

	/** The camera can see past a corner that the gun cannot. */
	private isBlocked(me: FighterView): boolean {
		if (me.root === undefined) return false;
		const chest = me.root.Position.add(CHEST);
		const target = this.aimPoint();
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = this.ownModels();
		const hit = Workspace.Raycast(chest, target.sub(chest), params);
		if (hit === undefined || hit.Position.sub(target).Magnitude <= 3) return false;
		// A rival who steps in front stops the shot in the best possible way.
		return !this.fighters.some(
			(each) => !each.mine && each.model !== undefined && hit.Instance.IsDescendantOf(each.model),
		);
	}

	private moveCamera(dt: number): void {
		const camera = Workspace.CurrentCamera;
		const humanoid = player.Character?.FindFirstChildOfClass("Humanoid");
		if (camera === undefined || humanoid === undefined) return;
		// A cinematic has it.
		if (camera.CameraType === Enum.CameraType.Scriptable) return;
		const blend = 1 - math.exp(-14 * dt);
		// A little closer for a moment, to go with everybody else slowing down.
		const closer = os.clock() - this.parriedAt < PARRY_SECONDS && !isCalm() ? PARRY_CLOSER : 0;
		const view = (this.aiming ? AIM_VIEW : NORMAL_VIEW) - closer;
		camera.FieldOfView += (view - camera.FieldOfView) * blend;
		if (this.aiming) {
			humanoid.CameraOffset = humanoid.CameraOffset.Lerp(new Vector3(SHOULDER * this.side, 0.6, 0), blend);
			this.aside = Vector3.zero;
			return;
		}
		// Up close, a little to one side and higher: your own back would hide whoever you fight.
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const right = camera.CFrame.RightVector;
		const beside = this.isPressed() && !this.hasGunOut();
		const wanted = beside ? right.mul(BESIDE * this.side).add(new Vector3(0, HIGHER, 0)) : Vector3.zero;
		this.aside = this.aside.Lerp(wanted, 1 - math.exp(-5 * dt));
		// It stays where it is on the screen, whichever way they turn.
		if (root !== undefined) humanoid.CameraOffset = root.CFrame.VectorToObjectSpace(this.aside);
	}
}
