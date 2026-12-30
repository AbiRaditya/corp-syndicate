/**
 * Hands on a cue. Other gestures turn joints and take whatever is in the hand
 * along. Here it is the other way round: the cue lies where the shot needs it,
 * and hips, back, arms and eyes are worked out from that. At ease it stands on
 * the floor beside them.
 */

import { CueStick } from "client/cueStick";
import { RADIUS } from "shared/family/pool/physics";
import { CUE_LONG, gapAt, rightOf, slopeFor, stanceFor, STRIKES_AFTER } from "shared/family/pool/stance";
import { PLAIN, readStyle, Style } from "shared/family/pool/style";
import { CUE_KIND, CueAttribute, PROP, TOUCH } from "shared/tags";

const RunService = game.GetService("RunService");
const UP = Vector3.yAxis;
/** Per second: down to the table, in a hurry when the ball is about to go, and up again. */
const BENDS = 9;
const HURRIES = 18;
const RISES = 4.5;
/** On the way up the cue comes back from the ball first, this far and this fast. */
const DRAWS_BACK = 1.3;
const DRAWS_BACK_IN = 0.3;
/** One foot in front of the other, in degrees at the hip and the knee. */
const FRONT_LEG = [20, -26] as const;
const BACK_LEG = [-18, -8] as const;
const FAR_BACK_LEG = [-34, -4] as const;
const FAR = 4.9;
/** The hand that lies flat is this much under the cue. */
const UNDER = 0.19;
/** How far apart the two hands are on it at least, and how little may stick out behind. */
const HANDS_APART = 1.7;
const BEHIND_HAND = 0.75;
const LONGEST = 7.4;
/** Nobody ever stretches an arm all the way. */
const STRETCH = 0.985;
const FORGOTTEN = 20;
const TWIRL_SECONDS = 0.95;

type Limb = "Left" | "Right";

interface Shot {
	readonly white: Vector3;
	readonly way: Vector3;
	readonly middle: Vector3;
}

export interface CueBody {
	readonly model: Model;
	readonly root: BasePart;
	readonly humanoid: Humanoid;
	readonly hips: AnimationConstraint | undefined;
	readonly jointOf: (name: string) => AnimationConstraint | undefined;
	/** What they are doing with themselves, as gestures.ts writes it. */
	readonly gesture: unknown;
}

interface Hold {
	readonly body: CueBody;
	/** Made while drawing. Whatever is made while the simulation runs, it takes back again. */
	stick?: CueStick;
	/** 1 is all the way down at the table. */
	down: number;
	shot: Shot | undefined;
	/** For how long they have been lining up, and since the final stroke began. */
	practised: number;
	struck: number | undefined;
	/** For how long they have been on their way up. */
	risen: number;
	style: Style;
	/** A ball they have their hand on, and how far they are down to it. */
	ball: Model | undefined;
	bows: number;
	/** For how long the cue has been going round. */
	twirled: number;
	/** How far behind the ball the back hand is, and how much the cue climbs. */
	grip: number;
	slope: number;
	/** Frames since a body last asked for it. The clock is not the same while bodies are worked out. */
	unseen: number;
}

const FRESH = {
	...{ down: 0, shot: undefined, practised: 0, struck: undefined, risen: 0, grip: 4, slope: 0.1, unseen: 0 },
	...{ style: PLAIN, ball: undefined, bows: 0, twirled: 0 },
};

const flat = (v: Vector3) => ({ x: v.X, z: v.Z });

/** The part a joint moves, from the part it hangs on and how the joint is turned. */
function hang(parent: CFrame, joint: AnimationConstraint, transform = joint.Transform): CFrame {
	const [a, b] = [joint.Attachment0!, joint.Attachment1!];
	return parent.mul(a.CFrame).mul(transform).mul(b.CFrame.Inverse());
}

/** How a joint has to be turned for its part to face a certain way. */
function turnFor(parent: CFrame, joint: AnimationConstraint, wanted: CFrame): CFrame {
	const [a, b] = [joint.Attachment0!, joint.Attachment1!];
	return parent.mul(a.CFrame).Rotation.Inverse().mul(wanted.Rotation).mul(b.CFrame.Rotation);
}

export class Cueing {
	private readonly holds = new Map<Model, Hold>();

	constructor() {
		RunService.PreRender.Connect((dt) => this.draw(dt));
	}

	/** Whether they have a cue in their hands. */
	public holdsCue(model: Model): boolean {
		return model.FindFirstChild(PROP)?.GetAttribute("Kind") === CUE_KIND;
	}

	/** The final stroke. The ball is told by the same message, so both of them count from here. */
	public strike(model: Model): void {
		const hold = this.holds.get(model);
		if (hold !== undefined) hold.struck = 0;
	}

	/** Where the hips go for a shot, on top of how they stand. Nothing when they are not at the table. */
	public lean(body: CueBody, dt: number): CFrame | undefined {
		const { model, root } = body;
		const prop = model.FindFirstChild(PROP);
		if (prop?.GetAttribute("Kind") !== CUE_KIND) return undefined;
		let hold = this.holds.get(model);
		if (hold === undefined) {
			hold = { ...FRESH, body };
			this.holds.set(model, hold);
		}
		hold.unseen = 0;
		const line = prop.GetAttribute(CueAttribute.Shot);
		const middle = prop.GetAttribute(CueAttribute.Table);
		const aims = typeIs(line, "CFrame") && typeIs(middle, "Vector3");
		if (aims) {
			if (hold.shot === undefined || hold.risen > 0) {
				hold.practised = 0;
				// A stroke of long ago belongs to another shot.
				if (hold.struck !== undefined && hold.struck > STRIKES_AFTER) hold.struck = undefined;
			}
			hold.risen = 0;
			hold.style = readStyle(prop.GetAttribute(CueAttribute.Style));
			hold.shot = { white: line.Position, way: line.LookVector, middle };
		} else if (hold.shot !== undefined && hold.risen === 0) hold.risen = 0.001;
		const speed = !aims ? RISES : hold.struck !== undefined ? HURRIES : BENDS;
		// The cue comes back first, and only then does the back.
		if (aims || hold.risen > DRAWS_BACK_IN * 0.6)
			hold.down += ((aims ? 1 : 0) - hold.down) * (1 - math.exp(-speed * dt));
		if (!aims && hold.down < 0.02) {
			hold.down = 0;
			hold.shot = undefined;
			hold.struck = undefined;
		}
		const touch = prop.FindFirstChild(TOUCH);
		const ball = touch?.IsA("ObjectValue") === true ? touch.Value : undefined;
		if (ball?.IsA("Model") === true) hold.ball = ball;
		hold.bows += ((ball !== undefined ? 1 : 0) - hold.bows) * (1 - math.exp(-BENDS * 0.7 * dt));
		if (ball === undefined && hold.bows < 0.02) [hold.ball, hold.bows] = [undefined, 0];
		if (hold.ball !== undefined) return this.leanOver(root, hold.ball, hold.bows);
		if (hold.shot === undefined) return undefined;
		const { middle: at, way, white } = hold.shot;
		const inTable = (v: Vector3) => flat(v.sub(at));
		const stance = stanceFor(inTable(white), flat(way), inTable(root.Position));
		// Feet apart, so a little lower.
		const to = new Vector3(at.X + stance.at.x, root.Position.Y - 0.1, at.Z + stance.at.z);
		const right = rightOf(flat(way));
		const angle = math.rad(stance.turned);
		const faces = way.mul(math.cos(angle)).add(new Vector3(right.x, 0, right.z).mul(math.sin(angle)));
		const wanted = CFrame.lookAt(to, to.add(faces));
		return new CFrame().Lerp(root.CFrame.Orthonormalize().ToObjectSpace(wanted), hold.down);
	}

	/** A step closer to a ball that is not theirs to touch. */
	private leanOver(root: BasePart, ball: Model, bows: number): CFrame {
		const way = ball
			.GetPivot()
			.Position.sub(root.Position)
			.mul(new Vector3(1, 0, 1));
		const to = root.Position.add(way.Unit.mul(math.clamp(way.Magnitude - 2.4, 0, 0.9)));
		return new CFrame().Lerp(root.CFrame.Orthonormalize().ToObjectSpace(CFrame.lookAt(to, to.add(way))), bows);
	}

	/** Bent over the table, one hand on the ball, and their eyes on whoever might notice. */
	private slide(body: CueBody, ball: Model, bows: number): void {
		const { hips, jointOf, root } = body;
		const waist = jointOf("Waist");
		if (hips === undefined || waist === undefined) return;
		const lower = hang(root.CFrame, hips);
		const at = ball.GetPivot().Position;
		const far = at.sub(lower.Position).mul(new Vector3(1, 0, 1)).Magnitude;
		const bend = -math.clamp(30 + (far - 1.6) * 24, 30, 74);
		waist.Transform = waist.Transform.Lerp(CFrame.Angles(math.rad(bend), 0, 0), bows);
		const chest = hang(lower, waist);
		this.leg(body, "Left", FRONT_LEG, bows);
		this.leg(body, "Right", BACK_LEG, bows);
		const flatHand = CFrame.lookAt(Vector3.zero, chest.LookVector.mul(new Vector3(1, 0, 1)).Unit);
		this.arm(body, "Left", chest, at.add(UP.mul(RADIUS + 0.14)), flatHand, UP, bows);
	}

	/** Back, head, legs and both arms, once the hips are where they belong. */
	public reach(body: CueBody): void {
		const hold = this.holds.get(body.model);
		if (hold?.ball !== undefined && hold.bows > 0) {
			this.slide(body, hold.ball, hold.bows);
			return;
		}
		if (hold?.shot === undefined || hold.down <= 0) return;
		const { hips, jointOf, root } = body;
		const [waist, neck] = [jointOf("Waist"), jointOf("Neck")];
		if (hips === undefined || waist === undefined || neck === undefined) return;
		const { down, shot } = hold;
		const { middle, way, white } = shot;
		const lower = hang(root.CFrame, hips);
		// Farther down when the ball is farther away.
		const behind = white.sub(lower.Position).Dot(way);
		const bend = -math.clamp(38 + (behind - 3.4) * 15, 38, 70);
		waist.Transform = waist.Transform.Lerp(CFrame.Angles(math.rad(bend), 0, 0), down);
		const chest = hang(lower, waist);
		this.leg(body, "Left", FRONT_LEG, down);
		this.leg(body, "Right", behind > FAR ? FAR_BACK_LEG : BACK_LEG, down);

		const slope = slopeFor(flat(white.sub(middle)), flat(way));
		const on = (back: number) => white.sub(way.mul(back)).add(UP.mul(slope * back));
		const shoulder = (side: Limb) =>
			chest.mul(jointOf(`${side}Shoulder`)?.Attachment0?.CFrame ?? new CFrame()).Position;
		const [left, right] = [shoulder("Left"), shoulder("Right")];
		// The upper arm goes back, and the forearm hangs from it.
		const grip = math.clamp(white.sub(right).Dot(way) + 0.8, 3, LONGEST - BEHIND_HAND - 0.4);
		const bridge = math.clamp(white.sub(left).Dot(way) - 1.65, 0.95, grip - HANDS_APART);
		hold.grip = grip;
		hold.slope = slope;

		// Eyes along the cue.
		const head = chest.mul(neck.Attachment0!.CFrame).Position;
		const looks = CFrame.lookAt(head, white.add(way.mul(1.5)));
		// Some of them are asleep before they have hit it.
		const { practised, struck, style } = hold;
		const sinks = struck === undefined ? style.nods * math.max(0, math.sin(practised * 1.7 - 0.6)) : 0;
		const eyes = turnFor(chest, neck, looks).mul(CFrame.Angles(math.rad(-sinks), 0, 0));
		neck.Transform = neck.Transform.Lerp(eyes, down);
		// The bridge lies flat, and the cue on top of it. The other hand is around the cue, under its elbow.
		const flatHand = CFrame.lookAt(Vector3.zero, way);
		this.arm(body, "Left", chest, on(bridge).sub(UP.mul(UNDER)), flatHand, UP.mul(0.6).sub(way), down);
		this.arm(body, "Right", chest, on(grip + this.gapOf(hold)), flatHand, UP.mul(0.5).sub(way), down);
	}

	/** How far the tip is from the ball right now. */
	private gapOf({ practised, risen, struck, style }: Hold): number {
		const gap = struck !== undefined ? gapAt(true, struck, style) : gapAt(false, practised, style);
		return RADIUS + gap + DRAWS_BACK * math.min(1, risen / DRAWS_BACK_IN);
	}

	private leg({ jointOf }: CueBody, side: Limb, [hip, knee]: readonly [number, number], down: number): void {
		const turns = [
			[jointOf(`${side}Hip`), hip],
			[jointOf(`${side}Knee`), knee],
			[jointOf(`${side}Ankle`), -(hip + knee)],
		] as const;
		for (const [joint, angle] of turns)
			if (joint !== undefined) joint.Transform = joint.Transform.Lerp(CFrame.Angles(math.rad(angle), 0, 0), down);
	}

	/** Bends one arm so that its hand gets there, turned like this. `elbow` is the side the elbow points to. */
	private arm(
		{ jointOf }: CueBody,
		side: Limb,
		chest: CFrame,
		target: Vector3,
		hand: CFrame,
		elbow: Vector3,
		down: number,
	): void {
		const [first, second, third] = [jointOf(`${side}Shoulder`), jointOf(`${side}Elbow`), jointOf(`${side}Wrist`)];
		if (first === undefined || second === undefined || third === undefined) return;
		const from = chest.mul(first.Attachment0!.CFrame).Position;
		const upper = second.Attachment0!.Position.sub(first.Attachment1!.Position).Magnitude;
		const lower = third.Attachment0!.Position.sub(second.Attachment1!.Position).Magnitude;
		const wrist = target.add(hand.VectorToWorldSpace(third.Attachment1!.Position));
		const reaching = wrist.sub(from);
		const far = math.clamp(reaching.Magnitude, math.abs(upper - lower) + 0.05, (upper + lower) * STRETCH);
		const ahead = reaching.Unit;
		const cos = math.clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1);
		const aside = elbow.sub(ahead.mul(elbow.Dot(ahead)));
		const out = aside.Magnitude > 0.01 ? aside.Unit : chest.UpVector;
		const joint = from.add(ahead.mul(upper * cos)).add(out.mul(upper * math.sqrt(1 - cos * cos)));
		const finish = from.add(ahead.mul(far));
		const [u, f] = [joint.sub(from).Unit, finish.sub(joint).Unit];
		const hinge = u.Cross(f);
		if (hinge.Magnitude < 0.001) return;
		const limb = (along: Vector3) => {
			const x = hinge.Unit;
			return CFrame.fromMatrix(Vector3.zero, x, along.mul(-1), x.Cross(along.mul(-1)));
		};
		const turns = (joint2: AnimationConstraint, parent: CFrame, wanted: CFrame) => {
			joint2.Transform = joint2.Transform.Lerp(turnFor(parent, joint2, wanted), down);
			return hang(parent, joint2);
		};
		const arm = turns(first, chest, limb(u));
		const forearm = turns(second, arm, limb(f));
		turns(third, forearm, hand);
	}

	/** The cues themselves, drawn from where the hands have ended up. */
	private draw(dt: number): void {
		for (const [model, hold] of this.holds) {
			hold.unseen += 1;
			const { body, down, grip, shot, slope } = hold;
			hold.practised += dt;
			if (hold.struck !== undefined) hold.struck += dt;
			if (hold.risen > 0) hold.risen += dt;
			const hand = model.FindFirstChild("RightHand");
			if (hold.unseen > FORGOTTEN || model.Parent === undefined || hand === undefined || !hand.IsA("BasePart")) {
				hold.stick?.destroy();
				this.holds.delete(model);
				continue;
			}
			const { humanoid, root } = body;
			const floor = root.Position.Y - root.Size.Y / 2 - humanoid.HipHeight;
			const held = hand.Position;
			// Around its own middle while it spins.
			const turning = hold.twirled > 0 && hold.twirled < 1;
			const reach = turning ? CUE_LONG / 2 : math.clamp(held.Y - floor, 2.2, 3.5);
			const spins = typeIs(body.gesture, "string") && body.gesture.sub(1, 5) === "twirl";
			hold.twirled = spins ? math.min(1, hold.twirled + dt / TWIRL_SECONDS) : 0;
			const upright = UP.add(root.CFrame.LookVector.mul(0.05)).Unit;
			const straight = CFrame.fromAxisAngle(
				root.CFrame.LookVector,
				hold.twirled * math.pi * 4,
			).VectorToWorldSpace(upright);
			const restTip = held.add(straight.mul(CUE_LONG - reach));
			const restButt = held.sub(straight.mul(reach));
			hold.stick ??= new CueStick();
			const glass = hand.LocalTransparencyModifier;
			if (shot === undefined) {
				hold.stick.lay(restTip, restButt, glass);
				continue;
			}
			const { way, white } = shot;
			const on = (back: number) => white.sub(way.mul(back)).add(UP.mul(slope * back));
			const gap = this.gapOf(hold);
			// A tremble is all over by the time it counts.
			const { practised, struck, style } = hold;
			const nervous = struck === undefined ? style.shake : 0;
			const right = way.Cross(UP);
			const shakes = right
				.mul(math.sin(practised * 31) * nervous)
				.add(UP.mul((1 + math.sin(practised * 43)) * nervous * 0.6));
			const [tip, butt] = [on(gap).add(shakes), on(math.max(gap + CUE_LONG, grip + gap + BEHIND_HAND))];
			// It stays in line for as long as they are down, and swings up only at the end.
			const share = math.clamp((down - 0.15) / 0.6, 0, 1);
			const inLine = share * share * (3 - 2 * share);
			hold.stick.lay(restTip.Lerp(tip, inLine), restButt.Lerp(butt, inLine), glass);
		}
	}
}
