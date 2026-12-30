/**
 * Who somebody is, as the choices they make when nobody tells them what to do.
 * One row for each trait. choose.ts reads what they like to do, spots.ts where
 * they walk, and the crew service what it looks like. Nothing in here makes
 * anybody stronger, faster or sharper, and no order ever waits for it.
 */

import { Stands } from "shared/crew/guardSpots";
import { Mood } from "shared/combat/moods";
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

/** Nobody on guard goes farther from their post than this to meet somebody, whoever they are. */
export const GUARD_LEASH = 28;

/** How somebody keeps the place their plan gave them. It never moves the post or the patrol. */
export interface GuardStyle {
	/** How far from the post they step out to meet a rival. */
	readonly leash: number;
	readonly stands: Stands;
	/** Keeps still until a rival is this near, or a bell rings. */
	readonly wakes?: number;
	/** Puts loot back with a rival in sight, as long as none is close. */
	readonly tidies?: boolean;
	/** Runs to the other guard, and fights beside them. */
	readonly joins?: boolean;
	/** Goes for whoever the other guard is fighting. */
	readonly shares?: boolean;
	/** Goes all the way for whoever has hit one of them. */
	readonly remembers?: boolean;
	/** Tells the other guard, and everybody else, where the rival is. */
	readonly shouts?: boolean;
	/** How they stand there with nobody in sight. */
	readonly mood?: Mood;
}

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
	readonly guard: GuardStyle;
}

const PLAIN: Character = { leans: {}, keeps: 1.2, place: "beside", guard: { leash: 23, stands: "post" } };

export const CHARACTERS: Record<TraitId, Character> = {
	cautious: { ...PLAIN, leans: { protect: 1 }, way: "sheltered", guard: { leash: 21, stands: "cover" } },
	quick: {
		...PLAIN,
		leans: { fetch: 1, stop: 1 },
		catches: true,
		guard: { leash: 23, stands: "post", tidies: true },
	},
	steady: { ...PLAIN, keeps: 4 },
	hothead: {
		...PLAIN,
		leans: { stop: 1, fetch: -1, protect: -1 },
		urge: "chase",
		line: "Chasing a rival",
		guard: { leash: GUARD_LEASH, stands: "post" },
	},
	loyal: {
		...PLAIN,
		leans: { help: 1, fetch: -1 },
		urge: "boss",
		line: "Nobody touches you",
		place: "close",
		guard: { leash: 23, stands: "boss" },
	},
	copycat: {
		...PLAIN,
		urge: "copy",
		line: "Doing what you do",
		guard: { leash: 23, stands: "post", shares: true },
	},
	loner: {
		...PLAIN,
		leans: { protect: -1 },
		way: "apart",
		place: "far",
		guard: { leash: 23, stands: "away" },
	},
	grudge: {
		...PLAIN,
		urge: "grudge",
		line: "Settling a score",
		guard: { leash: 23, stands: "post", remembers: true },
	},
	greedy: { ...PLAIN, leans: { fetch: 1 }, greedy: true, guard: { leash: 23, stands: "goods" } },
	showoff: {
		...PLAIN,
		leans: { stop: 1, fetch: -1 },
		urge: "spare",
		line: "Watch this",
		guard: { leash: 25, stands: "open", mood: "posing" },
	},
	scaredy: {
		...PLAIN,
		leans: { fetch: 1, stop: -1, protect: -1 },
		place: "behind",
		guard: { leash: 18, stands: "post", joins: true },
	},
	prankster: {
		...PLAIN,
		leans: { stop: 1, fetch: -1 },
		flanks: true,
		guard: { leash: 25, stands: "cover", wakes: 18, mood: "sneaking" },
	},
	chatterbox: { ...PLAIN, guard: { leash: 23, stands: "post", shouts: true } },
	sleepyhead: {
		...PLAIN,
		leans: { fetch: -1, stop: -1, protect: -1 },
		keeps: 8,
		guard: { leash: 23, stands: "post", wakes: 19, mood: "dozing" },
	},
};

export function leanOf(trait: TraitId, work: Work | undefined): number {
	return work !== undefined ? (CHARACTERS[trait].leans[work] ?? 0) : 0;
}
