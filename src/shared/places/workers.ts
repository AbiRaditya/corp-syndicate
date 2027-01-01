/** What somebody in the crowd looks like, by their number. The same number is the same person on every screen. */

import { Person } from "shared/family/wardrobe/finished";
import { COMPLEXION_COLORS, FACES } from "shared/family/wardrobe/items";
import { drawOutfit } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

const CLOTH = ["ash", "coal", "slate", "umber"];
const known = new Map<number, Person>();

export function workerOf(look: number): Person {
	const before = known.get(look);
	if (before !== undefined) return before;
	const rng = new Rng(look * 104_729);
	const face = FACES[rng.nextInteger(0, FACES.size() - 1)].id;
	const own = drawOutfit(rng.nextInteger(22, 58), rng, { face });
	const cloth = CLOTH[rng.nextInteger(0, CLOTH.size() - 1)];
	const person: Person = {
		face,
		complexion: rng.nextInteger(0, COMPLEXION_COLORS.size() - 1),
		outfit: {
			...own,
			jacket: "work",
			jacketColor: cloth,
			pattern: "plain",
			legs: "trousers",
			trousersColor: cloth,
			shoes: "boots",
			hat: "flat cap",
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
