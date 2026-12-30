/**
 * Small games with the Boss. They pay nothing and decide nothing. Whoever knows
 * their people wins more often, because everybody gives themselves away in
 * their own way.
 */

import { TraitId } from "shared/family/familyTypes";
import { pick } from "shared/family/home/reactions";
import { Rng } from "shared/rng";

export type TryId = "shot" | "throw";
export const WAYS: Record<TryId, readonly [string, string, string]> = {
	shot: ["Soft and careful", "Hard", "Trick shot"],
	throw: ["Aim for the middle", "Hard and fast", "Over the shoulder"],
};
/** Out of a hundred, for the careful way, the hard one and the silly one. */
const CHANCES = [70, 50, 25] as const;

export interface Attempt {
	readonly good: boolean;
	readonly text: string;
}
const OUTCOMES: Record<TryId, { readonly good: ReadonlyArray<string>; readonly bad: ReadonlyArray<string> }> = {
	shot: {
		good: ["It drops. Nobody breathes.", "Clean in the corner.", "In! Off the cushion, off the lamp, in."],
		bad: ["It stops one finger short.", "The cue ball leaves the table. And the room.", "You hit it. Technically."],
	},
	throw: {
		good: ["Dead center.", "Twenty! On purpose, of course.", "It sticks. So does the grin."],
		bad: ["The wall wins.", "It's in the cork. The cork counts, right?", "It's in the doorframe. Leave it."],
	},
};

export function attempt(what: TryId, way: number, rng: Rng): Attempt | undefined {
	const chance = CHANCES[way] as number | undefined;
	if (chance === undefined) return undefined;
	const good = rng.nextNumber() * 100 < chance;
	return { good, text: pick(OUTCOMES[what][good ? "good" : "bad"], rng) };
}

/** 0 is the left hand, 1 is the right one, and 2 is neither. */
export type Hidden = 0 | 1 | 2;
export const HANDS = ["Left", "Right", "Neither"] as const;
const OTHER: Record<Hidden, Hidden> = { 0: 1, 1: 0, 2: 0 };

interface Tell {
	/** {hand} is the hand they give away. */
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
		text: "Pick one. (They keep glancing at the {hand}. A bit too often.)",
		means: "false",
		empty: "Pick one. (They look at neither. They look at the door.)",
		neither: 20,
	},
	quick: {
		text: "Go! Pick! (It was in the {hand}. Then something moved.)",
		means: "false",
		empty: "Go! Pick! (Both hands are moving. Too fast.)",
		neither: 20,
	},
	steady: {
		text: "Your pick. (Nothing. Not even a blink.)",
		means: "nothing",
		empty: "Your pick. (Nothing. Not even a blink.)",
		neither: 33,
	},
	hothead: {
		text: "COME ON. PICK! (The knuckles of the {hand} are white.)",
		means: "true",
		empty: "COME ON. PICK! (Both fists are shaking.)",
		neither: 15,
	},
	loyal: {
		text: "Take your time, Boss. (The {hand} is held out a little farther. For you.)",
		means: "true",
		empty: "Take your time, Boss. (They look sorry already.)",
		neither: 10,
	},
	copycat: {
		text: "Which hand? (They hold out the {hand}. You did that last time.)",
		means: "true",
		empty: "Which hand? (They wait to see what YOUR hands do.)",
		neither: 20,
	},
	loner: {
		text: "Pick, and then I'm going. (The {hand} is halfway into a pocket.)",
		means: "true",
		empty: "Pick, and then I'm going. (Both hands are in their pockets.)",
		neither: 25,
	},
	grudge: {
		text: "You guessed wrong in March. (They tap the {hand}. Slowly.)",
		means: "false",
		empty: "You guessed wrong in March. (They smile. They never smile.)",
		neither: 25,
	},
	greedy: {
		text: "Do I get it back after? (The {hand} is shut very, very tight.)",
		means: "true",
		empty: "Do I get it back after? (Something clicks in their pocket.)",
		neither: 25,
	},
	showoff: {
		text: "Behold! (The {hand} is held up to the light, with a flourish.)",
		means: "false",
		empty: "Behold! (Both hands up. Look at the hands. LOOK.)",
		neither: 20,
	},
	scaredy: {
		text: "Don't be mad if it's wrong! (They stare straight at the {hand}.)",
		means: "true",
		empty: "Don't be mad if it's wrong! (They stare at the floor. It's on the floor.)",
		neither: 15,
	},
	prankster: {
		text: "Go on, pick one! (They wiggle the {hand}. And try not to laugh.)",
		means: "nothing",
		empty: "Go on, pick one! (They try not to laugh. They fail.)",
		neither: 60,
	},
	chatterbox: {
		text: "It's NOT in the {hand}. Wait. Forget I said that.",
		means: "true",
		empty: "I'm not saying a word. Not one. (Clearly there's nothing to say.)",
		neither: 20,
	},
	sleepyhead: {
		text: "Mmf. Pick... (The {hand} is slowly falling open.)",
		means: "true",
		empty: "Mmf. Pick... (The domino is still on the table.)",
		neither: 20,
	},
};

export interface Riddle {
	readonly hidden: Hidden;
	readonly text: string;
}

export function hide(trait: TraitId, rng: Rng): Riddle {
	const { text, means, empty, neither } = TELLS[trait];
	const hidden: Hidden = rng.nextNumber() * 100 < neither ? 2 : rng.nextNumber() < 0.5 ? 0 : 1;
	if (hidden === 2) return { hidden, text: empty };
	const shown = means === "true" ? hidden : means === "false" ? OTHER[hidden] : rng.nextNumber() < 0.5 ? 0 : 1;
	return { hidden, text: text.gsub("{hand}", HANDS[shown].lower())[0] };
}
