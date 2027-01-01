/** The face that belongs to a person, and how they are dressed for an occasion. */

import { Candidate, Recruit } from "shared/family/familyTypes";
import { visibleScars } from "shared/family/people/history";
import { Person } from "shared/family/wardrobe/finished";
import { FACES } from "shared/family/wardrobe/items";
import { Slot } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

/** Drawn with a woman's face. */
const HERS = new Set([
	"Rita",
	"Connie",
	"Gina",
	"Vera",
	"Carla",
	"Dina",
	"Marge",
	"Stella",
	"Bea",
	"Inez",
	"June",
	"Nadia",
	"Mei",
	"Priya",
	"Lena",
	"Yara",
	"Celeste",
	"Thea",
	"Amara",
	"Pilar",
	"Suki",
	"Greta",
	"Olive",
]);
/** These go with any face. */
const ANYONES = new Set(["Frankie", "Lou", "Sam", "Dani", "Noel", "Remy"]);

/** How far somebody is from the ages a face was drawn for. */
function yearsOff(age: number, [from, to]: readonly [number, number]): number {
	return math.max(0, from - age, age - to);
}

/** A face that goes with this name and age, and that as few others as possible already have. */
export function faceFor(name: string, age: number, taken: ReadonlyArray<string>, rng: Rng): string {
	const [first] = name.split(" ");
	const pool = FACES.filter(({ goes }) => ANYONES.has(first) || (goes === "she") === HERS.has(first));
	const nearest = math.min(...pool.map(({ ages }) => yearsOff(age, ages)));
	const fitting = pool.filter(({ ages }) => yearsOff(age, ages) === nearest);
	const seen = (id: string) => taken.filter((each) => each === id).size();
	const fewest = math.min(...fitting.map(({ id }) => seen(id)));
	const free = fitting.filter(({ id }) => seen(id) === fewest);
	return free[rng.nextInteger(0, free.size() - 1)].id;
}

/** Everything there is to see of them, in one of their looks. */
export function dressOf(
	who: Pick<Candidate, "wardrobe" | "complexion" | "face" | "story"> & Pick<Recruit, "history">,
	slot: Slot,
): Person & { readonly story: string } {
	return {
		outfit: who.wardrobe[slot],
		complexion: who.complexion,
		face: who.face,
		marks: visibleScars(who),
		story: who.story,
	};
}
