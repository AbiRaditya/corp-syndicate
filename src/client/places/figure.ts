/**
 * A body for somebody in a crowd: fifteen parts that are put where they belong
 * in one go. No Humanoid, no physics, and nothing of it ever reaches the server.
 */

import { buildFigure } from "shared/family/wardrobe/dress";
import { Person } from "shared/family/wardrobe/finished";
import { Chore, Whereabouts } from "shared/places/crowd";

const rad = math.rad;
const turn = (x: number, y = 0, z = 0) => CFrame.Angles(rad(x), rad(y), rad(z));
/** How far somebody gets with both legs. */
const STRIDE = 7.5;

/** A limb or a part of the trunk: where it turns, and what it turns about. */
interface Bone {
	readonly joint: Vector3;
	readonly on?: string;
}
/** Where the middle of a head is, on somebody who stands at zero. */
const HEAD_MIDDLE = new Vector3(0, 4.62, 0);
/** Every one comes after the one it hangs on. */
const BONES: ReadonlyArray<readonly [string, Bone]> = [
	["LowerTorso", { joint: new Vector3(0, 2, 0) }],
	["UpperTorso", { joint: new Vector3(0, 2.3, 0), on: "LowerTorso" }],
	["Head", { joint: new Vector3(0, 4.1, 0), on: "UpperTorso" }],
	["LeftUpperArm", { joint: new Vector3(-1.3, 3.8, 0), on: "UpperTorso" }],
	["RightUpperArm", { joint: new Vector3(1.3, 3.8, 0), on: "UpperTorso" }],
	["LeftLowerArm", { joint: new Vector3(-1.47, 3, 0), on: "LeftUpperArm" }],
	["RightLowerArm", { joint: new Vector3(1.47, 3, 0), on: "RightUpperArm" }],
	["LeftHand", { joint: new Vector3(-1.47, 2.3, 0), on: "LeftLowerArm" }],
	["RightHand", { joint: new Vector3(1.47, 2.3, 0), on: "RightLowerArm" }],
	["LeftUpperLeg", { joint: new Vector3(-0.5, 2, 0), on: "LowerTorso" }],
	["RightUpperLeg", { joint: new Vector3(0.5, 2, 0), on: "LowerTorso" }],
	["LeftLowerLeg", { joint: new Vector3(-0.5, 1, 0), on: "LeftUpperLeg" }],
	["RightLowerLeg", { joint: new Vector3(0.5, 1, 0), on: "RightUpperLeg" }],
	["LeftFoot", { joint: new Vector3(-0.5, 0.2, 0), on: "LeftLowerLeg" }],
	["RightFoot", { joint: new Vector3(0.5, 0.2, 0), on: "RightLowerLeg" }],
];

export type Pose = Partial<Record<string, CFrame>>;

const swing = (t: number) => math.sin(t * math.pi * 2);

/** What a body does at this moment of it. */
export function poseOf(chore: Chore, t: number, gone: number): Pose {
	if (chore === "walk" || chore === "carry") {
		const step = swing(gone / STRIDE);
		const legs: Pose = {
			LeftUpperLeg: turn(step * 30),
			RightUpperLeg: turn(-step * 30),
			LeftLowerLeg: turn(-math.max(0, -step) * 42),
			RightLowerLeg: turn(-math.max(0, step) * 42),
			UpperTorso: turn(-3, step * 5),
		};
		if (chore === "carry")
			return {
				...legs,
				LeftUpperArm: turn(62),
				RightUpperArm: turn(62),
				LeftLowerArm: turn(24),
				RightLowerArm: turn(24),
			};
		return {
			...legs,
			LeftUpperArm: turn(-step * 26),
			RightUpperArm: turn(step * 26),
			LeftLowerArm: turn(12),
			RightLowerArm: turn(12),
		};
	}
	const breath = swing(t / 3.4) * 1.5;
	switch (chore) {
		case "shovel": {
			const s = swing(t / 2.6);
			return {
				UpperTorso: turn(-18 + s * 12, s * 24),
				LeftUpperArm: turn(38 + s * 22),
				RightUpperArm: turn(26 + s * 26),
				LeftLowerArm: turn(34),
				RightLowerArm: turn(40),
				LeftUpperLeg: turn(14),
				RightUpperLeg: turn(-12),
			};
		}
		case "hammer": {
			const s = (t / 1.5) % 1;
			const up = s < 0.6 ? s / 0.6 : 1 - (s - 0.6) / 0.14;
			const arm = math.max(0, up);
			return {
				UpperTorso: turn(-10 + arm * 8),
				RightUpperArm: turn(36 + arm * 98),
				RightLowerArm: turn(30),
				LeftUpperArm: turn(34),
				LeftLowerArm: turn(40),
			};
		}
		case "lever": {
			const s = swing(t / 5);
			return {
				UpperTorso: turn(-4 + s * 6),
				RightUpperArm: turn(64 + s * 24),
				RightLowerArm: turn(18),
				LeftUpperArm: turn(-8),
			};
		}
		case "eat": {
			const s = math.max(0, swing(t / 4.2));
			return {
				Head: turn(-8 + s * 4),
				RightUpperArm: turn(34 + s * 20),
				RightLowerArm: turn(50 + s * 58),
				LeftUpperArm: turn(30),
				LeftLowerArm: turn(44),
			};
		}
		case "talk": {
			const s = swing(t / 2.3);
			return {
				Head: turn(swing(t / 3.1) * 4, s * 9),
				RightUpperArm: turn(22 + s * 14, 0, 8),
				RightLowerArm: turn(52 + s * 20),
				LeftUpperArm: turn(4),
			};
		}
		case "wave":
			return { RightUpperArm: turn(150, 0, 14), RightLowerArm: turn(20 + swing(t / 0.7) * 24), Head: turn(6) };
		default:
			return {
				UpperTorso: turn(breath),
				Head: turn(-breath, swing(t / 7) * 14),
				LeftUpperArm: turn(2, 0, -5),
				RightUpperArm: turn(2, 0, 5),
			};
	}
}

const SEATED: Pose = {
	LeftUpperLeg: turn(88),
	RightUpperLeg: turn(88),
	LeftLowerLeg: turn(-86),
	RightLowerLeg: turn(-86),
};
/** Hips this much lower than standing. */
const SEAT = 0.35;

export class Figure {
	public readonly model: Model;
	private readonly parts = new Array<{ readonly part: BasePart; readonly bone: string; readonly rest: CFrame }>();

	constructor(
		person: Person,
		plain: string | undefined,
		private readonly parent: Instance,
	) {
		this.model = buildFigure(person, true, plain);
		this.model.Name = "Worker";
		const bodies = new Array<{ readonly name: string; readonly at: Vector3 }>();
		for (const [name] of BONES) {
			const part = this.model.FindFirstChild(name);
			if (part?.IsA("BasePart") === true) bodies.push({ name, at: part.Position });
		}
		for (const part of this.model.GetDescendants()) {
			if (!part.IsA("BasePart")) continue;
			// The body under the clothes.
			if (part.Transparency === 1) {
				part.Destroy();
				continue;
			}
			part.Anchored = true;
			part.CanCollide = false;
			part.CanQuery = false;
			part.CanTouch = false;
			const own = bodies.find(
				({ name }) => part.Name === name || part.Name.sub(1, name.size() + 1) === `${name}.`,
			);
			// What hangs on a body belongs to the nearest part of it.
			const bone = own ?? this.nearest(bodies, part.Position);
			for (const each of part.GetChildren()) if (each.IsA("WeldConstraint")) each.Destroy();
			// The trunk and the legs are enough of a shadow.
			part.CastShadow = bone.name.sub(-5) === "Torso" || bone.name.sub(-3) === "Leg";
			this.parts.push({ part, bone: bone.name, rest: part.CFrame });
		}
		this.model.Parent = parent;
	}

	private nearest(
		bodies: ReadonlyArray<{ readonly name: string; readonly at: Vector3 }>,
		at: Vector3,
	): { readonly name: string } {
		let best = bodies[0];
		for (const each of bodies) if (each.at.sub(at).Magnitude < best.at.sub(at).Magnitude) best = each;
		return best;
	}

	/** Adds where everything goes to these two lists. */
	public put(
		{ at, turn: facing, gone }: Whereabouts,
		chore: Chore,
		seated: boolean,
		t: number,
		parts: Array<BasePart>,
		frames: Array<CFrame>,
	): void {
		const pose = seated ? { ...poseOf(chore, t, gone), ...SEATED } : poseOf(chore, t, gone);
		const bob = chore === "walk" || chore === "carry" ? math.abs(swing(gone / STRIDE)) * 0.12 : 0;
		const base = new CFrame(at.add(new Vector3(0, bob - (seated ? SEAT : 0), 0))).mul(turn(0, facing));
		this.bend(base, pose, (part, frame) => {
			parts.push(part);
			frames.push(frame);
		});
	}

	/** Somebody else's head and whatever is on it, in place of their own. */
	public wearHead(head: BasePart, worn: ReadonlyArray<BasePart>): void {
		const own = this.parts.filter(({ bone }) => bone === "Head");
		for (const { part } of own) part.Destroy();
		const kept = this.parts.filter(({ bone }) => bone !== "Head");
		this.parts.clear();
		for (const each of kept) this.parts.push(each);
		const middle = new CFrame(HEAD_MIDDLE);
		for (const each of [head, ...worn]) {
			const part = each.Clone();
			for (const inside of part.GetChildren())
				if (!inside.IsA("DataModelMesh") && !inside.IsA("Decal") && !inside.IsA("SurfaceAppearance"))
					inside.Destroy();
			part.Anchored = true;
			part.Parent = this.model;
			this.parts.push({ part, bone: "Head", rest: middle.mul(head.CFrame.ToObjectSpace(each.CFrame)) });
		}
	}

	/** Once, for a picture. */
	public hold(base: CFrame, pose: Pose): void {
		this.bend(base, pose, (part, frame) => (part.CFrame = frame));
	}

	private bend(base: CFrame, pose: Pose, put: (part: BasePart, frame: CFrame) => void): void {
		const moved = new Map<string, CFrame>();
		for (const [name, { joint, on }] of BONES) {
			const here = on !== undefined ? moved.get(on)! : base;
			const bend = pose[name];
			moved.set(
				name,
				bend === undefined
					? here
					: here
							.mul(new CFrame(joint))
							.mul(bend)
							.mul(new CFrame(joint.mul(-1))),
			);
		}
		for (const { part, bone, rest } of this.parts) put(part, moved.get(bone)!.mul(rest));
	}

	public hide(away: boolean): void {
		const parent = away ? undefined : this.parent;
		if (this.model.Parent !== parent) this.model.Parent = parent;
	}
}
