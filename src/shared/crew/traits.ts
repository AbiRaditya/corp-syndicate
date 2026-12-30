/**
 * Who somebody is, as the choices they make when nobody tells them what to do.
 * One row for each trait. choose.ts reads what they like to do, spots.ts where
 * they walk, and the crew service what it looks like. Nothing in here makes
 * anybody stronger, faster or sharper, and no order ever waits for it.
 */

import { TraitId } from "shared/family/familyTypes";

/** What a free pair of hands can do for the others. "help" is getting the Boss up. */
export type Work = "protect" | "fetch" | "stop" | "save" | "help";

/**
 * What somebody does before the work is shared out.
 * chase: whoever is nearest. grudge: whoever knocked one of us down. copy: what
 * the Boss is doing. spare: a rival nobody is fighting yet. boss: anyone who
 * comes near the Boss.
 */
export type Urge = "chase" | "grudge" | "copy" | "spare" | "boss";
/** Where they walk when they follow the Boss. */
export type Place = "beside" | "close" | "far" | "behind";

export interface Character {
	/** 1 is what they like best, -1 is what they gladly leave to somebody else. */
	readonly leans: Partial<Record<Work, 1 | -1>>;
	/** Seconds somebody else has to be quicker before they hand over what they are on. */
	readonly keeps: number;
	/** Goes and stands where the next thing is about to land. */
	readonly catches?: boolean;
	/** Which way they take: the shortest, out of sight of danger, or where their partner is not. */
	readonly way?: "sheltered" | "apart";
	readonly urge?: Urge;
	/** What their portrait says while they follow that urge. */
	readonly line?: string;
	readonly place: Place;
	/** Goes for what is worth most, near or far. */
	readonly greedy?: boolean;
	/** Tries to get round behind whoever they fight. */
	readonly flanks?: boolean;
}

const PLAIN: Character = { leans: {}, keeps: 1.2, place: "beside" };

export const CHARACTERS: Record<TraitId, Character> = {
	cautious: { ...PLAIN, leans: { protect: 1 }, way: "sheltered" },
	quick: { ...PLAIN, leans: { fetch: 1, stop: 1 }, catches: true },
	steady: { ...PLAIN, keeps: 4 },
	hothead: { ...PLAIN, leans: { stop: 1, fetch: -1, protect: -1 }, urge: "chase", line: "Chasing a rival" },
	loyal: { ...PLAIN, leans: { help: 1, fetch: -1 }, urge: "boss", line: "Nobody touches you", place: "close" },
	copycat: { ...PLAIN, urge: "copy", line: "Doing what you do" },
	loner: { ...PLAIN, leans: { protect: -1 }, way: "apart", place: "far" },
	grudge: { ...PLAIN, urge: "grudge", line: "Settling a score" },
	greedy: { ...PLAIN, leans: { fetch: 1 }, greedy: true },
	showoff: { ...PLAIN, leans: { stop: 1 }, urge: "spare", line: "Watch this" },
	scaredy: { ...PLAIN, leans: { fetch: 1, stop: -1, protect: -1 }, place: "behind" },
	prankster: { ...PLAIN, leans: { stop: 1 }, flanks: true },
	chatterbox: PLAIN,
	sleepyhead: { ...PLAIN, leans: { fetch: -1, stop: -1, protect: -1 }, keeps: 8 },
};

export function leanOf(trait: TraitId, work: Work | undefined): number {
	return work !== undefined ? (CHARACTERS[trait].leans[work] ?? 0) : 0;
}
