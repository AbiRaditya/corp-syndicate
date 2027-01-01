/** Everybody on this screen, with or without a fight: where they are and whose side they are on. */

import { FighterView } from "client/world";
import { Figure, Who } from "shared/camera/occlusion";
import { CueAttribute, PERSON_TAG, PROP } from "shared/tags";

const CollectionService = game.GetService("CollectionService");

export interface Someone {
	readonly model: Model;
	readonly who: Who;
	/** Their fighter, if they are one. */
	readonly id: string | undefined;
}

interface Bones {
	readonly head: BasePart;
	readonly feet: ReadonlyArray<BasePart>;
}

/** Looked up once. Forgotten together with the body. */
const bones = new WeakMap<Model, Bones>();

function bonesOf(model: Model): Bones | undefined {
	const known = bones.get(model);
	if (known !== undefined && known.head.Parent === model) return known;
	const head = model.FindFirstChild("Head");
	if (head === undefined || !head.IsA("BasePart")) return undefined;
	const feet = new Array<BasePart>();
	for (const name of ["LeftFoot", "RightFoot"]) {
		const foot = model.FindFirstChild(name);
		if (foot !== undefined && foot.IsA("BasePart")) feet.push(foot);
	}
	const found = { head, feet };
	bones.set(model, found);
	return found;
}

/** Missing while they are not loaded. */
export function figureOf(model: Model): Figure | undefined {
	const found = bonesOf(model);
	if (found === undefined) return undefined;
	const { feet, head } = found;
	if (feet.isEmpty()) return { head: head.Position, feet: head.Position.sub(new Vector3(0, 4.6, 0)) };
	let middle = Vector3.zero;
	for (const foot of feet) middle = middle.add(foot.Position);
	return { head: head.Position, feet: middle.div(feet.size()) };
}

export function everybody(fighters: ReadonlyArray<FighterView>): Array<Someone> {
	const me = fighters.find((each) => each.mine && each.slot === 0);
	const out = new Array<Someone>();
	const known = new Set<Instance>();
	for (const { encounter, id, mine, model, slot, team } of fighters) {
		if (model === undefined) continue;
		known.add(model);
		const fights = me !== undefined && me.encounter !== 0 && encounter === me.encounter && team !== me.team;
		out.push({ model, id, who: mine ? (slot === 0 ? "self" : "crew") : fights ? "rival" : "other" });
	}
	for (const model of CollectionService.GetTagged(PERSON_TAG))
		if (model.IsA("Model") && !known.has(model)) out.push({ model, id: undefined, who: "other" });
	return out;
}

/** Bent over a shot, they are what there is to see. */
export function isShooting(model: Model): boolean {
	return model.FindFirstChild(PROP)?.GetAttribute(CueAttribute.Shot) !== undefined;
}
