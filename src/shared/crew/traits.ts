/**
 * Who somebody is, as the choices they make when nobody tells them what to do.
 * One row for each trait. choose.ts reads what they like to do. Nothing in here
 * makes anybody stronger, faster or sharper, and no order ever waits for it.
 */

import { TraitId } from "shared/family/familyTypes";

/** What a free pair of hands can do for the others. */
export type Work = "protect" | "fetch" | "stop" | "save";

/** Nobody hands over what they are doing for less than this. */
const KEEPS = 1.2;

export interface Character {
	/** 1 is what they like best, -1 is what they gladly leave to somebody else. */
	readonly leans: Partial<Record<Work, 1 | -1>>;
	/** Seconds somebody else has to be quicker before they hand over what they are on. */
	readonly keeps: number;
	/** Goes and stands where the next thing is about to land. */
	readonly catches?: boolean;
	/** Which way they take past somebody dangerous. The shortest, unless it says so here. */
	readonly way?: "sheltered";
}

const PLAIN: Character = { leans: {}, keeps: KEEPS };

export const CHARACTERS: Record<TraitId, Character> = {
	cautious: { ...PLAIN, leans: { protect: 1 }, way: "sheltered" },
	quick: { ...PLAIN, leans: { fetch: 1, stop: 1 }, catches: true },
	steady: { ...PLAIN, keeps: 4 },
};

export function leanOf(trait: TraitId, work: Work | undefined): number {
	return work !== undefined ? (CHARACTERS[trait].leans[work] ?? 0) : 0;
}
