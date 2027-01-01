/** Puts together what the things of a room look like: the finished model, something borrowed, or a few plain parts. */

import { fromKit, hasModel, partsOf } from "server/world/Kit";
import { HELD_IDS, HeldId } from "shared/props/held";
import { BIG, BigId, Placed, sizeOf, ThingId } from "shared/props/kinds";
import { GRIPS, LOOKS } from "shared/props/looks";
import { partOf, turned } from "shared/props/parts";
import { THINGS_FOLDER } from "shared/props/events";

const ReplicatedStorage = game.GetService("ReplicatedStorage");

/** Every part of it, with its middle here. Nothing bumps into them, and no ray finds them. */
export function drawThing(id: ThingId, middle: CFrame, paint?: Placed["paint"]): Array<BasePart> {
	const { borrowed, frame, lent, shapes } = LOOKS[id];
	const own = `prop/${id}` as const;
	const model = hasModel(own) ? own : borrowed;
	const made =
		model !== undefined
			? fromKit(model, new Vector3(...sizeOf(id)), middle, paint && Color3.fromRGB(...paint))
			: undefined;
	if (made !== undefined) return partsOf(made);
	if (lent === undefined || !lent.every((each) => hasModel(each.id)))
		// The first shape is the one that is painted.
		return shapes.map((shape, index) => partOf(index === 0 && paint ? { ...shape, color: paint } : shape, middle));
	const out: Array<BasePart> = shapes
		.filter((_, index) => index < (frame ?? 0))
		.map((shape) => partOf(shape, middle));
	for (const { at, id: from, size, turn } of lent) {
		const spot = middle.mul(new CFrame(...at)).mul(CFrame.Angles(0, math.rad(turn ?? 0), 0));
		const one = fromKit(from, new Vector3(...size), spot);
		if (one !== undefined) for (const part of partsOf(one)) out.push(part);
	}
	return out;
}

/** From the grip of a right hand to the middle of the thing. */
export function gripOf(id: HeldId): CFrame {
	const { at, turn } = GRIPS[id];
	return new CFrame(...at).mul(turned(turn));
}

/** From its foot, or its hinge, or what it hangs on, to its middle. */
export function middleFrom(id: ThingId, hangs = 0): CFrame {
	const [wide, high] = sizeOf(id);
	if (id === "door") return new CFrame(wide / 2, high / 2, 0);
	if (id === "hanging") return new CFrame(0, -hangs, 0);
	return new CFrame(0, high / 2, 0);
}

/** One of everything where every screen finds it, for whatever flies or comes apart. */
export function layOutThings(): void {
	const folder = new Instance("Folder");
	folder.Name = THINGS_FOLDER;
	const ids: Array<ThingId> = [...HELD_IDS];
	for (const [id] of pairs(BIG)) ids.push(id as BigId);
	for (const id of ids) {
		const model = new Instance("Model");
		model.Name = id;
		for (const part of drawThing(id, new CFrame())) part.Parent = model;
		model.WorldPivot = new CFrame();
		model.Parent = folder;
	}
	folder.Parent = ReplicatedStorage;
}
