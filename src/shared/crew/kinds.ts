/** The three kinds of rivals, so that each of them asks for something else. */

import { MeleeSkill } from "shared/combat/melee";
import { Manner, PLAIN_MANNER } from "shared/crew/meleeBrain";

/** Quick and light, slow and heavy, or behind a raised guard until somebody breaks it. */
export type Kind = "brawler" | "bruiser" | "blocker";

export interface KindInfo extends Partial<Pick<MeleeSkill, "blocks" | "balance" | "sturdy">> {
	readonly manner: Manner;
	/** How big they are. 1 is everybody else. */
	readonly size: number;
}

export const KINDS: Record<Kind, KindInfo> = {
	// A parry and one strike back.
	brawler: { balance: 45, size: 1, manner: { ...PLAIN_MANNER, guards: 0.5, rest: 0.9 } },
	bruiser: {
		balance: 75,
		sturdy: true,
		size: 1.12,
		manner: { ...PLAIN_MANNER, guards: 0.15, enough: 5, run: 1, rest: 1.15, heavies: 0.75 },
	},
	blocker: {
		balance: 55,
		blocks: 3,
		size: 1,
		manner: { ...PLAIN_MANNER, guards: 0.95, enough: 1, run: 2, rest: 1.1, turtles: true },
	},
};
const ORDER: ReadonlyArray<Kind> = ["brawler", "blocker", "bruiser"];

/** Somebody different every time, beginning with the one who is easiest to read. */
export function kindOf(place: number): Kind {
	return ORDER[math.max(0, place - 1) % ORDER.size()];
}
