/**
 * Everybody without a story has a face and clothes of their own, always the same for the same name. The server dresses
 * them by the same rule in world/CrewModels, so whoever is on a card is also the one who stands in the yard.
 */

import { Person } from "shared/family/wardrobe/finished";
import { FACES } from "shared/family/wardrobe/items";
import { drawOutfit } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

export function strangerFrom(name: string): Person {
	let seed = 7;
	for (const [code] of utf8.codes(name)) seed = (seed * 31 + code) % 1_000_003;
	const rng = new Rng(seed * 7919);
	const { id, ages } = FACES[rng.nextInteger(0, FACES.size() - 1)];
	const age = rng.nextInteger(ages[0], math.min(ages[1], 70));
	return { outfit: drawOutfit(age, rng, { face: id }), complexion: rng.nextInteger(0, 7), face: id };
}
