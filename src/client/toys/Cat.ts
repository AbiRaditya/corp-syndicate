/** Moves the cat's legs, head and tail. Where she is comes from the server; this only makes her look alive. */

import { CAT_TAG } from "shared/tags";

const CollectionService = game.GetService("CollectionService");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");
const SEEN = 70;
/** Asleep, every so many frames are enough. */
const SELDOM = 4;
const PURRS = 3.2;
const STEPS = 15;
const turn = (x: number, y = 0, z = 0) => CFrame.Angles(math.rad(x), math.rad(y), math.rad(z));
const about = (joint: Vector3, by: CFrame) => new CFrame(joint).mul(by).mul(new CFrame(joint.mul(-1)));

const HIPS = new Vector3(0, 0.4, 0.4);
const NECK = new Vector3(0, 0.84, -0.42);
const TAIL = new Vector3(0, 0.74, 0.62);
/** From the floor to where a leg turns. */
const LEG = new Vector3(0, 0.34, 0);
/** Turns the tail from up to straight back. */
const LEVEL = 47;

type Kind = "trunk" | "head" | "tail" | "left front" | "right front" | "left back" | "right back";
interface Limb {
	readonly part: BasePart;
	readonly kind: Kind;
	/** Where it is on her when she simply stands there. */
	readonly rest: CFrame;
}

/** How everything stands right now, measured from between her paws. */
interface Stand {
	readonly trunk: CFrame;
	readonly neck: CFrame;
	readonly tail: CFrame;
	/** Left and right, in front and behind. */
	readonly front: readonly [CFrame, CFrame];
	readonly back: readonly [CFrame, CFrame];
}

function kindOf(name: string): Kind {
	if (name.sub(1, 4) === "Head") return "head";
	if (name.sub(1, 4) === "Tail") return "tail";
	if (name.sub(1, 3) !== "Leg") return "trunk";
	const left = name.sub(-2) === "-1";
	if (name.sub(4, 8) === "Front") return left ? "left front" : "right front";
	return left ? "left back" : "right back";
}

function learn(model: Model): ReadonlyArray<Limb> | undefined {
	const pivot = model.GetPivot();
	const limbs = new Array<Limb>();
	for (const part of model.GetChildren())
		if (part.IsA("BasePart") && part !== model.PrimaryPart)
			limbs.push({ part, kind: kindOf(part.Name), rest: pivot.ToObjectSpace(part.CFrame) });
	// She may not be all here yet.
	return limbs.size() === model.GetAttribute("Limbs") ? limbs : undefined;
}

const sink = (low: number) => new CFrame(0, -low, 0);

function standing(does: string, t: number, petted: boolean): Stand {
	if (does === "walks") {
		const swing = math.sin(t * STEPS) * 38;
		const bob = sink(math.abs(math.sin(t * STEPS)) * 0.04);
		const [one, other] = [turn(swing), turn(-swing)];
		return {
			trunk: bob,
			neck: turn(-4),
			tail: turn(14, math.sin(t * 5) * 16),
			front: [one, other],
			back: [other, one],
		};
	}
	if (does === "sleeps") {
		// Paws in front, chin on them, and her tail around her.
		const low = sink(0.33 - math.sin(t * 1.6) * 0.012);
		const paw = sink(0.24).mul(turn(82));
		const neck = petted ? turn(-4, 12, 8) : turn(-34, 16, 10);
		return { trunk: low, neck, tail: turn(0, 104).mul(turn(LEVEL + 10)), front: [paw, paw], back: [paw, paw] };
	}
	if (does === "drinks") {
		const laps = math.sin(t * 14) * 3;
		const reach = turn(24);
		return {
			trunk: about(HIPS, turn(-15)),
			neck: turn(-44 + laps),
			tail: turn(6, math.sin(t * 2.2) * 22),
			front: [reach, reach],
			back: [new CFrame(), new CFrame()],
		};
	}
	// Sitting, with an eye on everybody.
	const looks = petted ? 0 : math.sin(t * 0.7) * 34;
	const folded = new CFrame(0, -0.14, 0.02).mul(turn(74));
	const up = new CFrame(0, 0, 0.1);
	return {
		trunk: sink(0.16).mul(about(HIPS, turn(36))),
		neck: turn(petted ? -14 : -32, looks, petted ? 12 : 0),
		tail: turn(0, 70 + math.sin(t * 2) * 24).mul(turn(LEVEL + 34)),
		front: [up, up],
		back: [folded, folded],
	};
}

function frameOf({ kind, rest }: Limb, { back, front, neck, tail, trunk }: Stand): CFrame {
	if (kind === "trunk") return trunk.mul(rest);
	if (kind === "head") return trunk.mul(about(NECK, neck)).mul(rest);
	if (kind === "tail") return trunk.mul(about(TAIL, tail)).mul(rest);
	const [left, right] = kind === "left front" || kind === "right front" ? front : back;
	const joint = new Vector3(rest.X, 0, rest.Z).add(LEG);
	return about(joint, kind === "left front" || kind === "left back" ? left : right).mul(rest);
}

export function startCat(): void {
	const known = new Map<Instance, ReadonlyArray<Limb>>();
	let frame = 0;
	CollectionService.GetInstanceRemovedSignal(CAT_TAG).Connect((each) => known.delete(each));
	// After everything that moves her as a whole.
	RunService.BindToRenderStep("Cat", Enum.RenderPriority.Last.Value, () => {
		frame += 1;
		for (const cat of CollectionService.GetTagged(CAT_TAG)) {
			if (!cat.IsA("Model") || cat.PrimaryPart === undefined) continue;
			const does = (cat.GetAttribute("Does") as string | undefined) ?? "sleeps";
			if (does === "sleeps" && frame % SELDOM !== 0) continue;
			const pivot = cat.GetPivot();
			const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
			if (pivot.Position.sub(eye).Magnitude > SEEN) continue;
			const limbs = known.get(cat) ?? learn(cat);
			if (limbs === undefined) continue;
			known.set(cat, limbs);
			const petted = (cat.GetAttribute("Petted") as number | undefined) ?? 0;
			const stand = standing(does, os.clock(), Workspace.GetServerTimeNow() - petted < PURRS);
			for (const limb of limbs) limb.part.CFrame = pivot.mul(frameOf(limb, stand));
		}
	});
}
