/**
 * Draws how everybody moves in a fight, on each player's own screen. Nothing
 * here moves anyone or decides a hit: it turns joints on top of the walking
 * that Roblox already plays, and shakes them when something lands.
 */

import {
	BROKEN,
	GUARDS,
	Joint,
	JOINTS,
	OPEN,
	PISTOL_LOW,
	PISTOL_UP,
	RELOADING,
	RELOADING_BELT,
	SHOTGUN_LOW,
	SHOTGUN_UP,
	SPRAWLS,
	STANCES,
	Swing,
	swingOf,
	throwOf,
} from "shared/combat/poses";
import { Cueing } from "client/combat/Cueing";
import { FighterView } from "client/world";
import { FightEvent } from "shared/combat/events";
import { GunId, isGun, isImprovised, isShotgun, MeleeId, Strike } from "shared/combat/weapons";
import { HELD, HeldId } from "shared/props/held";
import { FacePlayer } from "client/face/FacePlayer";
import { ExpressionId } from "shared/face/expressions";
import { feelingInFight, feelingOf, feelingOnWatch } from "shared/face/feelings";
import { EasePose, LEG_JOINTS, LegJoint } from "shared/family/home/beats";
import { beatAt, hopAt, readGesture } from "shared/family/home/gestures";
import { Manner, readManner } from "shared/family/home/signature";

const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** Farther away nobody can tell, and phones have better things to do. */
const FARTHEST = 70;
/** How quickly a body follows its pose, per second. */
const EASY = 13;
const SNAP = 34;
/** Somebody turning their head because they feel like it. */
const LAZY = 6;
const FLAT = new Vector3(1, 0, 1);
const MOVING = 1;
const STRIDE_BEAT = 7;
/** Nobody looks straight behind them. */
const MOST_TURN = 64;
const HIT_LEAD = 0.07;
const WITH_CUE: EasePose = { RightShoulder: [30, 0, 10], RightElbow: [66, 0, 0] };
const THROUGH_SECONDS = 0.2;
/** All that weight has to go somewhere, and comes back slowly. */
const HEAVY_THROUGH_SECONDS = 0.38;
/** Both stand still for a moment when a blow lands. Only what you see: the fight itself goes on. */
const LIGHT_PAUSE = 0.06;
const HEAVY_PAUSE = 0.1;
/** One hand goes to the belt and back this often while loading. */
const RELOAD_BEAT = 0.5;
/** A strike of your own is drawn at once. The server's word on it comes this much later at most. */
const ECHO_SECONDS = 0.6;
/** After a parry everybody else moves like this for a moment. Only on this screen: the fight itself goes on. */
const SLOW = 0.25;
const SLOW_SECONDS = 0.45;
/** Off their feet for a moment: down, lying there, and up. Only what one sees of a stagger that is as long. */
const TUMBLE_SECONDS = 1.05;
const TUMBLE_FALLS = 0.2;
const TUMBLE_LIES = 0.62;
const LYING_DEEP = 2;
const STIFFNESS = 210;
const DAMPING = 17;
const MOST_BEND = 58;
/** How long a blow shows on somebody's face. */
const HURTS = 0.7;
/** And how long somebody is pleased with themselves. */
const GLOATS = 1.8;
/** Far enough away to be straight ahead, in studs. */
const AHEAD = 20;
/** How hard each gun jumps in the hand. */
const KICK: Record<GunId, number> = { revolver: 1.3, pistol: 1, sawnoff: 2, shotgun: 1.7 };

interface Bone {
	readonly joint: AnimationConstraint;
	angles: Vector3;
	weight: number;
	/** Knocked out of place by a hit, and how fast it is moving. */
	bend: Vector3;
	speed: Vector3;
}

interface Playing {
	readonly swing: Swing;
	readonly strike: Strike;
	readonly startedAt: number;
	readonly landsAt: number;
}

/** A hip or a knee as well, for whoever is at ease. */
type AnyJoint = Joint | LegJoint;
interface Wanted {
	readonly pose: EasePose;
	readonly speed: number;
	readonly low?: number;
	readonly side?: number;
}

interface Doll {
	readonly model: Model;
	readonly root: BasePart;
	readonly animator: Animator | undefined;
	readonly humanoid: Humanoid;
	readonly bones: Map<AnyJoint, Bone>;
	/** What holds the hips to the ground, for ducking and dancing. */
	readonly hips: AnimationConstraint | undefined;
	readonly jointOf: (name: string) => AnimationConstraint | undefined;
	low: number;
	side: number;
	/** How the hips were before they were moved, and how they were left. */
	plain: CFrame;
	shifted: CFrame | undefined;
	gesture: unknown;
	gestureSince: number;
	view: FighterView;
	playing: Playing | undefined;
	/** Your own guard, up before the server has heard of it. */
	guarding: boolean;
	/** Holding the button down for a heavy strike, on your own body. */
	chargeSince: number | undefined;
	aimUntil: number;
	stepUntil: number;
	lean: number;
	/** Everything about them stands still until then, for the weight of a hit. */
	frozenUntil: number;
	/** Until when something hurts, and until when they enjoy having put somebody down. */
	hurtUntil: number;
	gloatsUntil: number;
	/** When something has last swept them off their feet, and which way. */
	tumbledAt: number;
	tumblesTo: Vector3;
	/** The last strike that was drawn before the server confirmed it. */
	ownStrikeAt: number;
}

function toVector([x, y, z]: readonly [number, number, number]): Vector3 {
	return new Vector3(x, y, z);
}

function toTurn(degrees: Vector3): CFrame {
	return CFrame.Angles(math.rad(degrees.X), math.rad(degrees.Y), math.rad(degrees.Z));
}

export class BodyPoser {
	private readonly dolls = new Map<string, Doll>();
	public readonly cues = new Cueing();
	/** Whether the player is aiming down the sights. */
	public aiming = false;
	private slowUntil = 0;
	/** What a cinematic has somebody do, by their body. It comes before their own mood. */
	public readonly staged = new Map<Instance, string>();

	constructor(private readonly faces: FacePlayer) {
		// Anywhere else, Roblox's own animation is laid over this again.
		RunService.BindToSimulation((dt: number) => this.step(dt), Enum.StepFrequency.Hz60);
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		const present = new Set<string>();
		for (const fighter of fighters) {
			const doll = this.dollOf(fighter);
			if (doll === undefined) continue;
			doll.view = fighter;
			present.add(fighter.id);
		}
		for (const [id] of this.dolls) if (!present.has(id)) this.dolls.delete(id);
	}

	private dollOf(fighter: FighterView): Doll | undefined {
		const known = this.dolls.get(fighter.id);
		if (known !== undefined && known.model === fighter.model && known.root.Parent !== undefined) return known;
		const { model, root } = fighter;
		const humanoid = model?.FindFirstChildOfClass("Humanoid");
		if (model === undefined || root === undefined || humanoid === undefined) return undefined;
		const bones = new Map<AnyJoint, Bone>();
		const joints = new Map<string, AnimationConstraint>();
		let hips: AnimationConstraint | undefined;
		for (const each of model.GetDescendants()) {
			if (!each.IsA("AnimationConstraint")) continue;
			joints.set(each.Name, each);
			if (each.Name === "Root") hips = each;
			const name = JOINTS.find((joint) => joint === each.Name) ?? LEG_JOINTS.find((joint) => joint === each.Name);
			if (name === undefined) continue;
			bones.set(name, { joint: each, angles: Vector3.zero, weight: 0, bend: Vector3.zero, speed: Vector3.zero });
		}
		if (!JOINTS.every((joint) => bones.has(joint))) return undefined;
		const doll: Doll = {
			model,
			root,
			humanoid,
			animator: humanoid.FindFirstChildOfClass("Animator"),
			bones,
			hips,
			jointOf: (name) => joints.get(name),
			low: 0,
			side: 0,
			plain: new CFrame(),
			shifted: undefined,
			gesture: undefined,
			gestureSince: 0,
			view: fighter,
			playing: undefined,
			guarding: false,
			chargeSince: undefined,
			aimUntil: 0,
			hurtUntil: 0,
			gloatsUntil: 0,
			stepUntil: 0,
			lean: 0,
			frozenUntil: 0,
			ownStrikeAt: -math.huge,
			tumbledAt: -math.huge,
			tumblesTo: Vector3.zero,
		};
		this.dolls.set(fighter.id, doll);
		return doll;
	}

	// ── What happens to them ───────────────────────────────────────────────

	/** Your own strike, the moment you press. */
	public strikeNow(id: string, weapon: MeleeId, strike: Strike, step: number, seconds: number): void {
		const doll = this.dolls.get(id);
		if (doll === undefined) return;
		const now = os.clock();
		doll.ownStrikeAt = now;
		doll.chargeSince = undefined;
		doll.playing = { swing: swingOf(weapon, strike, step), strike, startedAt: now, landsAt: now + seconds };
	}

	/** Somebody draws back to throw. */
	public hurl(id: string, thing: HeldId, windup: number): void {
		const doll = this.dolls.get(id);
		if (doll === undefined) return;
		const now = os.clock();
		doll.chargeSince = undefined;
		doll.playing = { swing: throwOf(thing), strike: "heavy", startedAt: now, landsAt: now + windup };
	}

	/** Your own shot, the moment you press. */
	public shotNow(id: string, gun: GunId): void {
		const doll = this.dolls.get(id);
		if (doll !== undefined) this.fired(doll, gun);
	}

	private fired(doll: Doll, gun: GunId): void {
		doll.aimUntil = math.max(doll.aimUntil, os.clock() + 0.6);
		this.kick(doll, KICK[gun]);
	}

	/** Drawing back for a heavy strike, for as long as the button is held. */
	public charge(id: string, on: boolean): void {
		const doll = this.dolls.get(id);
		if (doll !== undefined) doll.chargeSince = on ? os.clock() : undefined;
	}

	public guardNow(id: string, on: boolean): void {
		const doll = this.dolls.get(id);
		if (doll !== undefined) doll.guarding = on;
	}

	public tell(event: FightEvent): void {
		const now = os.clock();
		const doll = this.dolls.get(event.id);
		if (event.kind === "contact") {
			this.shake(event, now);
			return;
		}
		if (doll === undefined) return;
		if (event.kind === "strike") {
			if (now - doll.ownStrikeAt < ECHO_SECONDS) return;
			doll.playing = {
				swing: swingOf(event.weapon, event.strike, event.step),
				strike: event.strike,
				startedAt: now,
				landsAt: now + event.seconds,
			};
		} else if (event.kind === "aim") doll.aimUntil = now + event.seconds + 0.35;
		else if (event.kind === "shot") {
			// The player's own gun has jumped already.
			if (!(doll.view.mine && doll.view.slot === 0)) this.fired(doll, event.gun);
		} else if (event.kind === "step") {
			const side = doll.root.CFrame.VectorToObjectSpace(event.way);
			doll.stepUntil = now + 0.22;
			doll.lean = -side.X * 16;
		}
	}

	/** The gun jumps in their hands. */
	public kick(doll: Doll, size: number): void {
		this.jolt(doll, "RightShoulder", new Vector3(520 * size, 0, 0));
		this.jolt(doll, "LeftShoulder", new Vector3(420 * size, 0, 0));
		this.jolt(doll, "RightElbow", new Vector3(260 * size, 0, 0));
		this.jolt(doll, "Waist", new Vector3(-90 * size, 0, 0));
	}

	private jolt(doll: Doll, joint: Joint, speed: Vector3): void {
		const bone = doll.bones.get(joint);
		if (bone !== undefined) bone.speed = bone.speed.add(speed);
	}

	/** A moment to enjoy, and to use. */
	public slowDown(): void {
		this.slowUntil = os.clock() + SLOW_SECONDS;
	}

	private shake(event: Extract<FightEvent, { kind: "contact" }>, now: number): void {
		const { armored, contact, gives, heavy, push, weapon } = event;
		const target = this.dolls.get(event.id);
		const attacker = this.dolls.get(event.by);
		const pause = heavy ? HEAVY_PAUSE : LIGHT_PAUSE;
		if (attacker !== undefined && !isGun(weapon) && event.thing === undefined) {
			attacker.frozenUntil = now + pause;
			const { playing } = attacker;
			if (playing !== undefined) {
				const { back, hit, through } = playing.swing;
				// The swing goes on where it stopped, or bounces off whatever stopped it.
				const after = contact === "blocked" ? back : through;
				attacker.playing = { ...playing, swing: { back, hit, through: after }, landsAt: now + pause - 0.03 };
			}
		}
		if (attacker !== undefined && contact === "parried") {
			this.jolt(attacker, "RightShoulder", new Vector3(500, 0, 700));
			this.jolt(attacker, "Waist", new Vector3(-300, -200, 0));
		}
		if (event.down && attacker !== undefined) attacker.gloatsUntil = now + GLOATS;
		if (target === undefined) return;
		target.frozenUntil = now + pause;
		if (event.tumbles === true) {
			target.tumbledAt = now + pause;
			target.tumblesTo = push;
		}
		if (contact === "hit" || contact === "broken") target.hurtUntil = now + (heavy ? HURTS * 1.6 : HURTS);
		// Whatever they had begun, nothing comes of it.
		if (event.stops === true || event.reels === true) target.playing = undefined;
		// Joints that give way are moved by the server, and look the same to everyone.
		if (gives) return;
		const way = target.root.CFrame.VectorToObjectSpace(push);
		if (contact === "blocked" || contact === "parried") {
			const size = contact === "parried" ? 200 : 380;
			this.jolt(target, "RightShoulder", new Vector3(-size, 0, 0));
			this.jolt(target, "LeftShoulder", new Vector3(-size, 0, 0));
			this.jolt(target, "Waist", new Vector3(-way.Z * 0.35 * size, 0, -way.X * 0.35 * size));
			return;
		}
		// Whatever pushes them back bends them back, and their head follows late and goes farther.
		const size = armored ? 180 : heavy ? 1200 : isGun(weapon) ? 620 : 480;
		const bend = new Vector3(-way.Z, 0, -way.X);
		const twist = (math.random() - 0.5) * size * 0.7;
		this.jolt(target, "Waist", bend.mul(size).add(new Vector3(0, twist, 0)));
		task.delay(0.03, () => {
			this.jolt(target, "Neck", bend.mul(size * 1.25).add(new Vector3(0, twist * 1.3, 0)));
			this.jolt(target, "RightShoulder", new Vector3(-size * 0.6, 0, size * 0.5));
			this.jolt(target, "LeftShoulder", new Vector3(-size * 0.6, 0, -size * 0.5));
			this.jolt(target, "RightElbow", new Vector3(-size * 0.4, 0, 0));
		});
	}

	// ── Every frame ────────────────────────────────────────────────────────

	private poseFor(doll: Doll, now: number): Wanted | undefined {
		const { view, playing } = doll;
		if (now - doll.tumbledAt < TUMBLE_SECONDS) return { pose: SPRAWLS, speed: EASY };
		if (view.phase === "broken") return { pose: BROKEN, speed: SNAP };
		if (view.phase === "open") return { pose: OPEN, speed: SNAP };
		if (playing !== undefined) {
			if (now < playing.landsAt - HIT_LEAD) return { pose: playing.swing.back, speed: SNAP * 0.7 };
			if (now < playing.landsAt + 0.03) return { pose: playing.swing.hit, speed: SNAP * 1.7 };
			const heavy = playing.strike === "heavy";
			if (now < playing.landsAt + (heavy ? HEAVY_THROUGH_SECONDS : THROUGH_SECONDS))
				return { pose: playing.swing.through, speed: heavy ? SNAP * 0.6 : SNAP };
			doll.playing = undefined;
		}
		if (view.holding !== "") return undefined;
		if (doll.chargeSince !== undefined && !isGun(view.weapon)) {
			// Hold back a moment, so a quick tap does not twitch first.
			if (now - doll.chargeSince > 0.1) return { pose: swingOf(view.weapon, "heavy", 0).back, speed: EASY };
		}
		if ((view.phase === "guard" || doll.guarding) && !isGun(view.weapon))
			return { pose: GUARDS[view.weapon], speed: SNAP };
		const ease = view.phase === "" ? this.easeFor(doll, now) : undefined;
		if (ease !== undefined) return ease;
		if (!view.drawn) return undefined;
		if (isGun(view.weapon)) {
			if (view.reloading) {
				const belt = now % RELOAD_BEAT < RELOAD_BEAT * 0.45;
				return { pose: belt ? RELOADING_BELT : RELOADING, speed: EASY * 1.3 };
			}
			const up = now < doll.aimUntil || (this.aiming && view.mine && view.slot === 0);
			if (!isShotgun(view.weapon)) return { pose: up ? PISTOL_UP : PISTOL_LOW, speed: up ? SNAP : EASY };
			return { pose: up ? SHOTGUN_UP : SHOTGUN_LOW, speed: up ? SNAP : EASY };
		}
		// At ease on the move, ready when somebody could swing at them.
		const arms = isImprovised(view.weapon) && HELD[view.weapon].big;
		return view.encounter !== 0 || arms ? { pose: STANCES[view.weapon], speed: EASY } : undefined;
	}

	/** Whatever they do with themselves when there is nothing to fight. */
	private easeFor(doll: Doll, now: number): Wanted | undefined {
		const mood = this.staged.get(doll.model) ?? doll.view.mood;
		if (mood !== doll.gesture) {
			doll.gesture = mood;
			doll.gestureSince = now;
		}
		const { root, view } = doll;
		const gesture = readGesture(mood);
		const beat = gesture !== undefined ? beatAt(gesture, now - doll.gestureSince) : undefined;
		if (beat === undefined && view.encounter !== 0) return undefined;
		const manner = view.drawn ? undefined : readManner(view.manner);
		const speed = root.AssemblyLinearVelocity.mul(FLAT).Magnitude;
		let pose = beat?.pose;
		if (pose === undefined && manner !== undefined)
			pose = speed > MOVING ? this.striding(manner.walk, now) : manner.rest;
		// One hand around the cue, in front of them, walking or not.
		if (beat === undefined && this.cues.holdsCue(doll.model)) pose = { ...pose, ...WITH_CUE };
		const eyes = this.eyesOf(doll);
		if (speed > MOVING || eyes === undefined) {
			return pose !== undefined ? { pose, low: beat?.low, side: beat?.side, speed: EASY } : undefined;
		}
		// Whatever their hands are doing, their face is turned to whoever they are with.
		const { X, Z } = root.CFrame.PointToObjectSpace(eyes);
		const [nod, , tilt] = pose?.Neck ?? [0, 0, 0];
		const [, bodyTurn] = pose?.Waist ?? [0, 0, 0];
		const turn = math.clamp(math.deg(math.atan2(-X, -Z)) - bodyTurn, -MOST_TURN, MOST_TURN);
		// Somebody who throws their head about does not stop for that.
		const own = math.abs(pose?.Neck?.[1] ?? 0) > 8 ? pose!.Neck! : ([nod, turn, tilt] as const);
		const { low, side } = beat ?? {};
		return { pose: { ...pose, Neck: own }, low, side, speed: beat !== undefined ? EASY : LAZY };
	}

	/** What their head is turned to. In a cinematic that is straight ahead, unless it says otherwise. */
	private eyesOf({ model, root, view }: Doll): Vector3 | undefined {
		const asked = this.faces.staged.get(model);
		if (asked !== undefined) return asked.looksAt ?? root.CFrame.mul(new Vector3(0, 0, -AHEAD));
		return typeIs(view.eyes, "Vector3") ? view.eyes : undefined;
	}

	/** The shoulders of a walk. The feet are Roblox's. */
	private striding({ pose, roll }: Manner["walk"], now: number): EasePose {
		if (roll === 0) return pose;
		const [x, y] = pose.Waist ?? [0, 0, 0];
		const swing = math.sin(now * STRIDE_BEAT);
		return { ...pose, Waist: [x, y + swing * roll, swing * roll * 0.5] };
	}

	/** A gesture that is over no longer shows on their face either. */
	private feelingAtEase({ gesture, gestureSince }: Doll, now: number): ExpressionId | undefined {
		const id = readGesture(gesture);
		return id !== undefined && beatAt(id, now - gestureSince) !== undefined ? feelingOf(id) : undefined;
	}

	/** What somebody is doing, for their face to go along with. */
	private look(doll: Doll, now: number): void {
		const { model, playing, view } = doll;
		const { feels, eyes } = this.faces;
		const fights = view.encounter !== 0 && (view.drawn || now < doll.aimUntil || playing !== undefined);
		const charges = doll.chargeSince !== undefined && now - doll.chargeSince > 0.1;
		// Whoever calls for help is not angry yet, and whoever sleeps feels nothing at all.
		const calls = view.alert === "alarmed" && !view.down && now >= doll.hurtUntil;
		const feeling =
			(view.alert === "asleep" ? "asleep" : calls ? this.feelingAtEase(doll, now) : undefined) ??
			feelingInFight({
				fights,
				down: view.down && !view.carried,
				hurt: view.carried || view.sittingOut || now < doll.hurtUntil,
				strikes: charges ? "heavy" : playing?.strike,
				guards: view.phase === "guard" || doll.guarding,
				open: view.phase === "broken" || view.phase === "open",
				aims: now < doll.aimUntil || (this.aiming && view.mine && view.slot === 0),
				gloats: now < doll.gloatsUntil,
			}) ??
			this.feelingAtEase(doll, now) ??
			(view.alert !== undefined ? feelingOnWatch(view.alert) : undefined);
		if (feeling === undefined) feels.delete(model);
		else feels.set(model, feeling);
		if (typeIs(view.eyes, "Vector3")) eyes.set(model, view.eyes);
		else eyes.delete(model);
	}

	private step(dt: number): void {
		const now = os.clock();
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		for (const [, doll] of this.dolls) {
			this.look(doll, now);
			if (doll.humanoid.PlatformStand || doll.root.Parent === undefined) continue;
			if (doll.root.Position.sub(eye).Magnitude > FARTHEST || doll.animator?.EvaluationThrottled === true)
				continue;
			const frozen = now < doll.frozenUntil;
			const own = doll.view.mine && doll.view.slot === 0;
			const pace = now < this.slowUntil && !own ? SLOW : 1;
			const wanted = this.poseFor(doll, now);
			// Looking up or down raises the gun, not the whole body.
			const pitch = wanted !== undefined && isGun(doll.view.weapon) ? this.pitchOf(doll) : 0;
			for (const [name, bone] of doll.bones) {
				if (!frozen) this.move(doll, name, bone, wanted, pitch, now, dt * pace);
				const settled = bone.weight < 0.01 && bone.bend.Magnitude < 0.2;
				if (settled) continue;
				const { joint } = bone;
				joint.Transform = joint.Transform.Lerp(toTurn(bone.angles), bone.weight).mul(toTurn(bone.bend));
			}
			doll.low += ((wanted?.low ?? 0) - doll.low) * (1 - math.exp(-EASY * dt));
			doll.side += ((wanted?.side ?? 0) - doll.side) * (1 - math.exp(-EASY * dt));
			const up = hopAt(doll.gesture, now - doll.gestureSince) - doll.low;
			const [drop, turn] = this.tumbling(doll, now);
			this.shift(doll, up - drop, turn ?? this.cues.lean(doll, dt));
			this.cues.reach(doll);
		}
	}

	/** Flat on their back or their face, and up again. How far down they are, and how the hips are turned. */
	private tumbling({ root, tumbledAt, tumblesTo }: Doll, now: number): readonly [number, CFrame?] {
		const since = now - tumbledAt;
		if (since < 0 || since > TUMBLE_SECONDS) return [0];
		const falls = math.clamp(since / TUMBLE_FALLS, 0, 1);
		const rises = math.clamp((since - TUMBLE_LIES) / (TUMBLE_SECONDS - TUMBLE_LIES), 0, 1);
		const share = falls * falls * (1 - rises * rises * (3 - 2 * rises));
		const way = root.CFrame.VectorToObjectSpace(tumblesTo).mul(FLAT);
		if (way.Magnitude < 0.1) return [0];
		// Legs go the other way first, and it bounces once.
		const bounce =
			falls >= 1 ? math.abs(math.sin((since - TUMBLE_FALLS) * 16)) * math.exp(-9 * (since - TUMBLE_FALLS)) : 0;
		const axis = Vector3.yAxis.Cross(way.Unit);
		return [share * LYING_DEEP - bounce * 0.9, CFrame.fromAxisAngle(axis, math.rad(86) * share)];
	}

	/** Lifts, lowers or moves the whole body, on top of whatever Roblox's own animation does with it. */
	private shift(doll: Doll, up: number, lean: CFrame | undefined): void {
		const { hips, side } = doll;
		if (hips === undefined) return;
		// Not every frame brings a new animation pose. What was added last time must not be added again.
		const plain = doll.shifted !== undefined && hips.Transform === doll.shifted ? doll.plain : hips.Transform;
		if (math.abs(up) + math.abs(side) <= 0.01 && lean === undefined) {
			if (doll.shifted !== undefined) hips.Transform = plain;
			doll.shifted = undefined;
			return;
		}
		doll.plain = plain;
		hips.Transform = (lean ?? new CFrame()).mul(plain).mul(new CFrame(side, up, 0));
		doll.shifted = hips.Transform;
	}

	private move(
		doll: Doll,
		name: AnyJoint,
		bone: Bone,
		wanted: Wanted | undefined,
		pitch: number,
		now: number,
		dt: number,
	): void {
		const target = wanted?.pose[name];
		const share = 1 - math.exp(-(wanted?.speed ?? EASY) * dt);
		if (target !== undefined) {
			let angles = toVector(target);
			if (name === "RightShoulder" || name === "LeftShoulder") angles = angles.add(new Vector3(pitch, 0, 0));
			if (name === "Waist" && now < doll.stepUntil) angles = angles.add(new Vector3(0, 0, doll.lean));
			// Nothing to ease from while the pose is not showing yet.
			bone.angles = bone.weight < 0.05 ? angles : bone.angles.Lerp(angles, share);
		}
		bone.weight += ((target !== undefined ? 1 : 0) - bone.weight) * share;
		// A stiff spring: thrown off by a hit, back in place a quarter of a second later.
		const pull = bone.bend.mul(-STIFFNESS).sub(bone.speed.mul(DAMPING));
		bone.speed = bone.speed.add(pull.mul(dt));
		bone.bend = bone.bend.add(bone.speed.mul(dt));
		if (bone.bend.Magnitude > MOST_BEND) bone.bend = bone.bend.Unit.mul(MOST_BEND);
	}

	/** Degrees the player is looking up. For anyone else the gun simply points ahead. */
	private pitchOf(doll: Doll): number {
		if (!doll.view.mine || doll.view.slot !== 0 || !this.aiming) return 0;
		const look = Workspace.CurrentCamera?.CFrame.LookVector.Y ?? 0;
		return math.clamp(math.deg(math.asin(look)), -45, 45);
	}
}
