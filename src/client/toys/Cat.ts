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
const rad = math.rad;

interface Limb {
	readonly part: BasePart;
	/** Where it is on her, and what it turns about. */
	readonly rest: CFrame;
	readonly joint: Vector3;
}
interface Animal {
	readonly limbs: ReadonlyArray<Limb>;
}

const HEAD = new Vector3(0, 0.84, -0.46);
const TAIL = new Vector3(0, 0.72, 0.6);

function jointOf(name: string, rest: CFrame): Vector3 {
	if (name.sub(1, 4) === "Head") return HEAD;
	if (name.sub(1, 4) === "Tail") return TAIL;
	return name.sub(1, 3) === "Leg" ? rest.Position.add(new Vector3(0, 0.3, 0)) : Vector3.zero;
}

function learn(model: Model): Animal | undefined {
	const pivot = model.GetPivot();
	const limbs = new Array<Limb>();
	for (const part of model.GetChildren()) {
		if (!part.IsA("BasePart")) continue;
		const rest = pivot.ToObjectSpace(part.CFrame);
		limbs.push({ part, rest, joint: jointOf(part.Name, rest) });
	}
	return limbs.size() >= 10 ? { limbs } : undefined;
}

/** How far everything is turned, and how far all of her sinks. */
function pose(name: string, does: string, t: number, petted: boolean): readonly [CFrame, number] {
	const leg = name.sub(1, 3) === "Leg";
	if (does === "walks") {
		const front = name.sub(4, 8) === "Front";
		const right = name.sub(-2) !== "-1";
		const swing = math.sin(t * STEPS + (front === right ? 0 : math.pi));
		if (leg) return [CFrame.Angles(swing * 0.75, 0, 0), 0];
		if (name.sub(1, 4) === "Tail") return [CFrame.Angles(rad(22), math.sin(t * 5) * 0.3, 0), 0];
		return [CFrame.Angles(math.sin(t * STEPS * 2) * 0.03, 0, 0), 0];
	}
	if (does === "sleeps") {
		// Curled up: legs tucked in, chin down, tail round her.
		const breath = math.sin(t * 1.6) * 0.015;
		if (leg) return [new CFrame(), -0.2];
		if (name.sub(1, 4) === "Head")
			return [CFrame.Angles(petted ? rad(6) : rad(-28), rad(petted ? 10 : 24), 0), 0.08 - breath];
		if (name.sub(1, 4) === "Tail") return [CFrame.Angles(rad(46), rad(64), 0), 0.1];
		return [new CFrame(), -breath];
	}
	if (does === "drinks") {
		if (name.sub(1, 4) === "Head") return [CFrame.Angles(rad(-52) + math.sin(t * 14) * 0.05, 0, 0), 0.1];
		if (name.sub(1, 4) === "Tail") return [CFrame.Angles(0, math.sin(t * 2.2) * 0.5, 0), 0];
		return [CFrame.Angles(rad(leg ? 0 : -6), 0, 0), 0];
	}
	// Sitting, with an eye on everybody.
	const looks = math.sin(t * 0.7) * 0.5;
	if (name.sub(1, 4) === "Head")
		return [CFrame.Angles(petted ? rad(20) : 0, petted ? 0 : looks, petted ? 0.2 : 0), 0];
	if (name.sub(1, 4) === "Tail") return [CFrame.Angles(rad(38), rad(40) + math.sin(t * 2) * 0.35, 0), 0.34];
	if (name.sub(1, 7) === "LegBack") return [CFrame.Angles(rad(56), 0, 0), 0.16];
	return [new CFrame(), leg ? 0 : 0.05];
}

export function startCat(): void {
	const known = new Map<Instance, Animal>();
	let frame = 0;
	CollectionService.GetInstanceRemovedSignal(CAT_TAG).Connect((each) => known.delete(each));
	// After everything that moves her as a whole.
	RunService.BindToRenderStep("Cat", Enum.RenderPriority.Last.Value, () => {
		frame += 1;
		const cats = CollectionService.GetTagged(CAT_TAG);
		if (cats.size() === 0) return;
		const eye = Workspace.CurrentCamera?.CFrame.Position ?? Vector3.zero;
		const now = Workspace.GetServerTimeNow();
		for (const cat of cats) {
			if (!cat.IsA("Model") || cat.PrimaryPart === undefined) continue;
			const pivot = cat.GetPivot();
			if (pivot.Position.sub(eye).Magnitude > SEEN) continue;
			const does = (cat.GetAttribute("Does") as string | undefined) ?? "sleeps";
			if (does === "sleeps" && frame % SELDOM !== 0) continue;
			const animal = known.get(cat) ?? learn(cat);
			if (animal === undefined) continue;
			known.set(cat, animal);
			const petted = now - ((cat.GetAttribute("Petted") as number | undefined) ?? 0) < PURRS;
			const t = os.clock();
			for (const { joint, part, rest } of animal.limbs) {
				// Her body is what the others are measured from.
				if (part === cat.PrimaryPart) continue;
				const [turn, low] = pose(part.Name, does, t, petted);
				part.CFrame = pivot
					.mul(new CFrame(joint.sub(new Vector3(0, low, 0))))
					.mul(turn)
					.mul(new CFrame(joint.mul(-1)))
					.mul(rest);
			}
		}
	});
}
