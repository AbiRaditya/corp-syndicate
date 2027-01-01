/** What somebody in the crowd looks like, by their number. The same number is the same person on every screen. */

import { Person } from "shared/family/wardrobe/finished";
import { COMPLEXION_COLORS, FACES } from "shared/family/wardrobe/items";
import { drawOutfit } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

const CLOTH = ["ash", "coal", "slate", "umber"];
const SHIRTS = ["cream", "ash", "slate"];
const known = new Map<number, Person>();

export function workerOf(look: number): Person {
	const before = known.get(look);
	if (before !== undefined) return before;
	const rng = new Rng(look * 104_729);
	const face = FACES[rng.nextInteger(0, FACES.size() - 1)].id;
	const own = drawOutfit(rng.nextInteger(22, 58), rng, { face });
	const cloth = CLOTH[rng.nextInteger(0, CLOTH.size() - 1)];
	const shirt = SHIRTS[rng.nextInteger(0, SHIRTS.size() - 1)];
	const person: Person = {
		face,
		complexion: rng.nextInteger(0, COMPLEXION_COLORS.size() - 1),
		outfit: {
			...own,
			jacket: rng.nextNumber() < 0.5 ? "work shirt" : "none",
			jacketColor: shirt,
			shirtColor: shirt,
			pattern: "plain",
			legs: "overalls",
			trousersColor: cloth,
			shoes: "boots",
			hat: rng.nextNumber() < 0.25 ? "hard hat" : "work cap",
			hatColor: cloth,
			neck: "none",
			lapel: "none",
			ears: "none",
			glasses: "none",
		},
	};
	known.set(look, person);
	return person;
}

const PLAIN = ["crowd/worker man", "crowd/worker woman", "crowd/worker man 2", "crowd/worker woman 2"];
/** The light model that does for them in a crowd. */
export function plainOf(look: number): string {
	return PLAIN[look % PLAIN.size()];
}
