/**
 * Small games with the Boss. They pay nothing and decide nothing. Whoever knows
 * their people wins more often, because everybody gives themselves away in
 * their own way.
 */

import { TraitId } from "shared/family/familyTypes";
import { pick } from "shared/family/home/reactions";
import { Shown } from "shared/family/home/tells";
import { Rng } from "shared/rng";

export const WAYS = ["Aim for the middle", "Hard and fast", "Over the shoulder"] as const;
/** Out of a hundred, for the careful way, the hard one and the silly one. */
const CHANCES = [70, 50, 25] as const;
/** Where a dart ends up. */
export type DartHit = "middle" | "twenty" | "board" | "cork" | "wall" | "door";

export interface Attempt {
	readonly good: boolean;
	readonly text: string;
	readonly hit: DartHit;
}
const GOOD: ReadonlyArray<readonly [DartHit, string]> = [
	["middle", "Dead center."],
	["twenty", "Twenty! On purpose, of course."],
	["board", "It sticks. So does the grin."],
];
const BAD: ReadonlyArray<readonly [DartHit, string]> = [
	["wall", "The wall wins."],
	["cork", "It's in the cork. The cork counts, right?"],
	["door", "It's in the cabinet door. Leave it."],
];

/** Where a dart goes that somebody else throws. */
export function anyHit(good: boolean, rng: Rng): DartHit {
	return pick(good ? GOOD : BAD, rng)[0];
}

export function attempt(way: number, rng: Rng): Attempt | undefined {
	const chance = CHANCES[way] as number | undefined;
	if (chance === undefined) return undefined;
	const good = rng.nextNumber() * 100 < chance;
	const [hit, text] = pick(good ? GOOD : BAD, rng);
	return { good, text, hit };
}

/** As the Boss sees it: 0 is the hand on the left, 1 the one on the right, and 2 is neither. */
export type Hidden = 0 | 1 | 2;
export const HANDS = ["Left", "Right", "Neither"] as const;
const OTHER: Record<Hidden, Hidden> = { 0: 1, 1: 0, 2: 0 };

interface Tell {
	/** All they say. What they do about their {hand} is for everybody to see. */
	readonly text: string;
	/** Whether to believe it: always, never, or as good as a coin. */
	readonly means: "true" | "false" | "nothing";
	/** Said instead when there is nothing in either hand. */
	readonly empty: string;
	/** How often there is nothing at all, out of a hundred. */
	readonly neither: number;
}

/** Learn it once, and you know it for that person, and for everybody like them. */
export const TELLS: Record<TraitId, Tell> = {
	cautious: {
		text: "Pick one.",
		means: "false",
		empty: "Pick one.",
		neither: 20,
	},
	quick: {
		text: "Go! Pick!",
		means: "false",
		empty: "Go! Pick!",
		neither: 20,
	},
	steady: {
		text: "Your pick.",
		means: "nothing",
		empty: "Your pick.",
		neither: 33,
	},
	hothead: {
		text: "COME ON. PICK!",
		means: "true",
		empty: "COME ON. PICK!",
		neither: 15,
	},
	loyal: {
		text: "Take your time, Boss.",
		means: "true",
		empty: "Take your time, Boss.",
		neither: 10,
	},
	copycat: {
		text: "Which hand?",
		means: "true",
		empty: "Which hand?",
		neither: 20,
	},
	loner: {
		text: "Pick, and then I'm going.",
		means: "true",
		empty: "Pick, and then I'm going.",
		neither: 25,
	},
	grudge: {
		text: "You guessed wrong in March.",
		means: "false",
		empty: "You guessed wrong in March.",
		neither: 25,
	},
	greedy: {
		text: "Do I get it back after?",
		means: "true",
		empty: "Do I get it back after?",
		neither: 25,
	},
	showoff: {
		text: "Behold!",
		means: "false",
		empty: "Behold!",
		neither: 20,
	},
	scaredy: {
		text: "Don't be mad if it's wrong!",
		means: "true",
		empty: "Don't be mad if it's wrong!",
		neither: 15,
	},
	prankster: {
		text: "Go on, pick one!",
		means: "nothing",
		empty: "Go on, pick one!",
		neither: 60,
	},
	chatterbox: {
		text: "It's NOT in the {hand}. Wait. Forget I said that.",
		means: "true",
		empty: "I'm not saying a word. Not one.",
		neither: 20,
	},
	sleepyhead: {
		text: "Mmf. Pick...",
		means: "true",
		empty: "Mmf. Pick...",
		neither: 20,
	},
};

export interface Riddle {
	readonly hidden: Hidden;
	/** The hand they give away, or neither. */
	readonly shown: Shown;
	readonly text: string;
}

export function hide(trait: TraitId, rng: Rng): Riddle {
	const { text, means, empty, neither } = TELLS[trait];
	const hidden: Hidden = rng.nextNumber() * 100 < neither ? 2 : rng.nextNumber() < 0.5 ? 0 : 1;
	if (hidden === 2) return { hidden, shown: 2, text: empty };
	const shown: Shown = means === "true" ? hidden : means === "false" ? OTHER[hidden] : rng.nextNumber() < 0.5 ? 0 : 1;
	return { hidden, shown, text: text.gsub("{hand}", HANDS[shown].lower())[0] };
}
