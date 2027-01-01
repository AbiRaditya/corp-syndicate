/**
 * Who picks up what. People use a room the way they are: the joker hits you
 * with a newspaper, the careful one hides behind a lid. Nobody does it all the
 * time, and it never makes anybody stronger.
 */

import { TraitId } from "shared/family/familyTypes";
import { HELD, isHeld } from "shared/props/held";
import { BIG, ThingId } from "shared/props/kinds";

export interface Taste {
	/** How readily they look for something, from 0 to 1, each time they think of it. */
	readonly eager: number;
	/** Their own favorites count this many studs nearer than they are. */
	readonly likes: ReadonlyArray<ThingId>;
	/** Does whatever was done here last. */
	readonly copies?: boolean;
	/** Share of the times they throw what they hold, when they could walk over just as well. */
	readonly throws: number;
}

const PLAIN: Taste = { eager: 0.34, likes: ["chair", "wrench", "barrel"], throws: 0.5 };

export const TASTES: Record<TraitId, Taste> = {
	cautious: { eager: 0.45, likes: ["lid", "table", "switch"], throws: 0.35 },
	quick: { eager: 0.4, likes: ["lunch tin", "wrench", "bucket"], throws: 0.9 },
	steady: { eager: 0.22, likes: ["wrench", "toolbox"], throws: 0.2 },
	hothead: { eager: 0.6, likes: ["chair", "crate", "stack"], throws: 0.8 },
	loyal: { eager: 0.3, likes: ["lid", "toolbox"], throws: 0.5 },
	copycat: { ...PLAIN, eager: 0.5, copies: true },
	loner: { eager: 0.3, likes: ["barrel", "hanging", "stack"], throws: 0.6 },
	grudge: { eager: 0.45, likes: ["crate", "toolbox", "door"], throws: 0.7 },
	greedy: { eager: 0.16, likes: ["lunch tin", "pan"], throws: 0.1 },
	showoff: { eager: 0.6, likes: ["table", "hanging", "barrel"], throws: 0.6 },
	scaredy: { eager: 0.45, likes: ["lid", "bucket", "flour"], throws: 0.95 },
	prankster: { eager: 0.65, likes: ["newspaper", "flour", "bucket", "hydrant"], throws: 0.5 },
	chatterbox: { eager: 0.3, likes: ["pan", "bucket", "door"], throws: 0.5 },
	sleepyhead: { eager: 0.08, likes: ["newspaper"], throws: 0.3 },
};

/** Somebody without a character of their own, like most who are paid to stand in the way. */
export function tasteOf(trait: TraitId | undefined): Taste {
	return trait !== undefined ? TASTES[trait] : PLAIN;
}

export interface Chance {
	readonly id: ThingId;
	/** Studs they would have to walk. */
	readonly walk: number;
	/** What stays in place only helps against somebody who stands where it goes. */
	readonly worthwhile: boolean;
}

/** Nobody crosses the room for a bucket. */
export const WORTH_WALKING = 15;
const FAVORITE = 9;

/** The index of what they go for, or -1. `last` is what somebody else has just used here. */
export function fancies(taste: Taste, chances: ReadonlyArray<Chance>, last: ThingId | undefined): number {
	let best = -1;
	let least = WORTH_WALKING;
	chances.forEach(({ id, walk, worthwhile }, index) => {
		if (!worthwhile || walk > WORTH_WALKING) return;
		const liked = taste.likes.includes(id) || (taste.copies === true && id === last);
		// A newspaper is only for somebody who finds that funny.
		if (!liked && isHeld(id) && HELD[id].heavy < 10) return;
		if (!liked && !isHeld(id) && BIG[id].hurts === 0) return;
		const score = walk - (liked ? FAVORITE : 0);
		if (score >= least) return;
		best = index;
		least = score;
	});
	return best;
}

/** Seconds until somebody thinks of it again, after using something and after deciding against it. */
export const USED_LATELY = 11;
export const THINKS_AGAIN = 1.6;
/** On one side nobody starts this soon after somebody else, or the fight would be a furniture sale. */
export const SIDE_WAITS = 4.5;
