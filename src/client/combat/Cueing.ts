/**
 * Hands on a cue. Other gestures turn joints and take whatever is in the hand
 * along. Here it is the other way round: the cue lies where the shot needs it,
 * and hips, back, arms and eyes are worked out from that. At ease it stands on
 * the floor beside them.
 */

import { CueStick } from "client/cueStick";
import { RADIUS } from "shared/family/pool/physics";
import { CUE_LONG, gapAt, rightOf, slopeFor, stanceFor } from "shared/family/pool/stance";
import { CUE_KIND, CueAttribute, PROP } from "shared/tags";

const RunService = game.GetService("RunService");
const UP = Vector3.yAxis;
/** Per second, down to the table and up again. */
const BENDS = 11;
/** How far apart the two hands are on it at least, and how little may stick out behind. */
const HANDS_APART = 1.7;
const BEHIND_HAND = 0.75;
const LONGEST = 7.4;
/** Nobody ever stretches an arm all the way. */
const STRETCH = 0.985;
const FORGOTTEN = 20;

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
}

interface Hold {
	readonly body: CueBody;
	/** Made while drawing. Whatever is made while the simulation runs, it takes back again. */
	stick?: CueStick;
	/** 1 is all the way down at the table. */
	down: number;
	shot: Shot | undefined;
	/** Since when they have been striking, or lining up. */
	since: number;
	strikes: boolean;
	tip: Vector3;
	butt: Vector3;
	/** Frames since a body last asked for it. The clock is not the same while bodies are worked out. */
	unseen: number;
}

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
		RunService.PreRender.Connect(() => this.draw());
	}

	/** Whether they have a cue in their hands. */
	public holdsCue(model: Model): boolean {
		return model.FindFirstChild(PROP)?.GetAttribute("Kind") === CUE_KIND;
	}

	/** Where the hips go for a shot, on top of how they stand. Nothing when they are not at the table. */
	public lean(body: CueBody, strikes: boolean, now: number, dt: number): CFrame | undefined {
		const { model, root } = body;
		const prop = model.FindFirstChild(PROP);
		if (prop?.GetAttribute("Kind") !== CUE_KIND) return undefined;
		let hold = this.holds.get(model);
		if (hold === undefined) {
			const idle = {
				down: 0,
				shot: undefined,
				since: now,
				strikes: false,
				tip: Vector3.zero,
				butt: Vector3.zero,
			};
			hold = { body, unseen: 0, ...idle };
			this.holds.set(model, hold);
		}
		hold.unseen = 0;
		const line = prop.GetAttribute(CueAttribute.Shot);
		const middle = prop.GetAttribute(CueAttribute.Table);
		const aims = typeIs(line, "CFrame") && typeIs(middle, "Vector3");
		if (aims) {
			if (hold.shot === undefined || (strikes && !hold.strikes)) {
				hold.since = now;
				hold.strikes = strikes;
			}
			hold.shot = { white: line.Position, way: line.LookVector, middle };
		}
		hold.down += ((aims ? 1 : 0) - hold.down) * (1 - math.exp(-BENDS * dt));
		if (!aims && hold.down < 0.02) {
			hold.down = 0;
			hold.shot = undefined;
		}
		if (hold.shot === undefined) return undefined;
		const { middle: at, way, white } = hold.shot;
		const inTable = (v: Vector3) => flat(v.sub(at));
		const stance = stanceFor(inTable(white), flat(way), inTable(root.Position));
		const to = new Vector3(at.X + stance.at.x, root.Position.Y, at.Z + stance.at.z);
		const right = rightOf(flat(way));
		const angle = math.rad(stance.turned);
		const faces = way.mul(math.cos(angle)).add(new Vector3(right.x, 0, right.z).mul(math.sin(angle)));
		const wanted = CFrame.lookAt(to, to.add(faces));
		return new CFrame().Lerp(root.CFrame.Orthonormalize().ToObjectSpace(wanted), hold.down);
	}

	/** Back, head and both arms, once the hips are where they belong. */
	public reach(body: CueBody, now: number): void {
		const hold = this.holds.get(body.model);
		if (hold?.shot === undefined || hold.down <= 0) return;
		const { hips, jointOf, root } = body;
		const [waist, neck] = [jointOf("Waist"), jointOf("Neck")];
		if (hips === undefined || waist === undefined || neck === undefined) return;
		const { down, shot, since, strikes } = hold;
		const { middle, way, white } = shot;
		const lower = hang(root.CFrame, hips);
		// Farther down when the ball is farther away.
		const behind = white.sub(lower.Position).Dot(way);
		const bend = -math.clamp(46 + (behind - 3) * 13, 46, 72);
		waist.Transform = waist.Transform.Lerp(CFrame.Angles(math.rad(bend), 0, 0), down);
		const chest = hang(lower, waist);

		const slope = slopeFor(flat(white.sub(middle)), flat(way));
		const on = (back: number) => white.sub(way.mul(back)).add(UP.mul(slope * back));
		const gap = RADIUS + gapAt(strikes, now - since);
		const shoulder = (side: Limb) =>
			chest.mul(jointOf(`${side}Shoulder`)?.Attachment0?.CFrame ?? new CFrame()).Position;
		const [left, right] = [shoulder("Left"), shoulder("Right")];
		const grip = math.clamp(white.sub(right).Dot(way) + 0.25, 3, LONGEST - BEHIND_HAND - 0.4);
		const bridge = math.clamp(white.sub(left).Dot(way) - 1.5, 0.85, grip - HANDS_APART);
		hold.tip = on(gap);
		hold.butt = on(math.max(gap + CUE_LONG, grip + gap + BEHIND_HAND));

		// Eyes along the cue.
		const head = chest.mul(neck.Attachment0!.CFrame).Position;
		const looks = CFrame.lookAt(head, white.add(way.mul(1.5)));
		neck.Transform = neck.Transform.Lerp(turnFor(chest, neck, looks), down);
		// The bridge lies on the cloth or on the wood, just under the cue. The other elbow is up in the air.
		this.arm(body, "Left", chest, on(bridge).sub(UP.mul(0.1)), UP.mul(0.5).sub(way), way, down);
		this.arm(body, "Right", chest, on(grip + gap), UP.sub(way.mul(0.5)), way, down);
	}

	/** Bends one arm so that its hand gets there. `elbow` is the side the elbow points to. */
	private arm(
		{ jointOf }: CueBody,
		side: Limb,
		chest: CFrame,
		target: Vector3,
		elbow: Vector3,
		way: Vector3,
		down: number,
	): void {
		const [first, second, third] = [jointOf(`${side}Shoulder`), jointOf(`${side}Elbow`), jointOf(`${side}Wrist`)];
		if (first === undefined || second === undefined || third === undefined) return;
		const from = chest.mul(first.Attachment0!.CFrame).Position;
		const upper = second.Attachment0!.Position.sub(first.Attachment1!.Position).Magnitude;
		const lower = third.Attachment0!.Position.sub(second.Attachment1!.Position).Magnitude;
		// The hand itself is on the cue, and the wrist a little before it.
		const wrist = target.sub(target.sub(from).Unit.mul(third.Attachment1!.Position.Magnitude * 0.7));
		const way2 = wrist.sub(from);
		const far = math.clamp(way2.Magnitude, math.abs(upper - lower) + 0.05, (upper + lower) * STRETCH);
		const ahead = way2.Unit;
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
		// Fingers towards the ball for the bridge, around the cue for the other.
		const fingers = side === "Left" ? way : UP.mul(-1);
		const palm = side === "Left" ? UP : way;
		const y = fingers.mul(-1);
		const z = palm.sub(y.mul(palm.Dot(y))).Unit;
		turns(third, forearm, CFrame.fromMatrix(Vector3.zero, y.Cross(z), y, z));
	}

	/** The cues themselves, drawn from where the hands have ended up. */
	private draw(): void {
		for (const [model, hold] of this.holds) {
			hold.unseen += 1;
			const { body, butt, down, tip } = hold;
			const hand = model.FindFirstChild("RightHand");
			if (hold.unseen > FORGOTTEN || model.Parent === undefined || hand === undefined || !hand.IsA("BasePart")) {
				hold.stick?.destroy();
				this.holds.delete(model);
				continue;
			}
			const { humanoid, root } = body;
			const floor = root.Position.Y - root.Size.Y / 2 - humanoid.HipHeight;
			const held = hand.Position;
			const reach = math.clamp(held.Y - floor, 2.2, 3.5);
			const straight = UP.add(root.CFrame.LookVector.mul(0.05)).Unit;
			const restTip = held.add(straight.mul(CUE_LONG - reach));
			const restButt = held.sub(straight.mul(reach));
			hold.stick ??= new CueStick();
			hold.stick.lay(restTip.Lerp(tip, down), restButt.Lerp(butt, down), hand.LocalTransparencyModifier);
		}
	}
}
