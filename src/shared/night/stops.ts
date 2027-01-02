/** Where a night can lead before the raid, and what can make it harder there. */

import { JobId } from "shared/jobs/catalog";
import { Goods } from "shared/raid/raidRules";
import { Landmark } from "shared/ui/city";

export type StopId = Extract<JobId, "payroll" | "tow yard" | "double cross">;
export const STOP_IDS: ReadonlyArray<StopId> = ["payroll", "tow yard", "double cross"];

export interface StopInfo {
	readonly title: string;
	readonly place: Landmark;
	/** What to do there, in one line. */
	readonly text: string;
	/** What it pays without any danger, as the first stop of a night. */
	readonly take: Goods;
	/** How good the people there are before anybody has heard of you. See shared/watch/nerve.ts. */
	readonly nerve: number;
}

export const STOPS: Record<StopId, StopInfo> = {
	payroll: {
		title: "The second payroll",
		place: "steelworks",
		text: "Send the foreman's case down the line and grab it",
		take: { cash: 300, crates: 1 },
		nerve: 0,
	},
	"tow yard": {
		title: "The green sedan",
		place: "tow yard",
		text: "Get a car out from under a wreck, past Duchess",
		take: { cash: 350, crates: 2 },
		nerve: 1,
	},
	"double cross": {
		title: "Two cases",
		place: "crown garage",
		text: "Swap cases with Nico and get down in one piece",
		take: { cash: 450, crates: 1 },
		nerve: 1,
	},
};

export type DangerId = "guards" | "dog" | "rain" | "locked" | "crew" | "dark" | "foreman";

export interface DangerInfo {
	readonly title: string;
	/** What it means for whoever goes in. */
	readonly text: string;
	/** How much more the stop pays, as a part of its take. */
	readonly worth: number;
	/** Only here. Anywhere when missing. */
	readonly at?: ReadonlyArray<StopId>;
}

export const DANGERS: Record<DangerId, DangerInfo> = {
	guards: { title: "Extra guards", text: "Two more people on watch", worth: 0.25 },
	dog: { title: "The dog is up", text: "Duchess has had her nap", worth: 0.25, at: ["tow yard"] },
	rain: { title: "Rain", text: "They hear less, and nobody sees far", worth: 0.1 },
	locked: { title: "Locked up", text: "One of the ways in is shut tonight", worth: 0.15 },
	crew: { title: "Company", text: "Another crew wants the same thing", worth: 0.35 },
	dark: { title: "Lights out", text: "Half the lamps are off. Theirs are not", worth: 0.1 },
	foreman: { title: "An armed boss", text: "Whoever runs the place carries a gun", worth: 0.35 },
};
export const DANGER_IDS: ReadonlyArray<DangerId> = ["guards", "dog", "rain", "locked", "crew", "dark", "foreman"];
/** What the places really do something with. Nothing else is offered, so nothing is paid for that is not there. */
export const BUILT_DANGERS: ReadonlyArray<DangerId> = DANGER_IDS;
/** More than this at once is only a mess. */
export const MOST_DANGERS = 3;
/** Every stop already done makes the next one pay this much more. */
export const LATER_PAYS = 0.25;

export function dangersAt(stop: StopId): ReadonlyArray<DangerId> {
	return BUILT_DANGERS.filter((id) => DANGERS[id].at?.includes(stop) ?? true);
}

/** What a stop pays tonight. Cash in round tens, so that it can be read in passing. */
export function takeOf(stop: StopId, dangers: ReadonlyArray<DangerId>, before: number): Goods {
	const { cash, crates } = STOPS[stop].take;
	const worth = dangers.reduce((sum, id) => sum + DANGERS[id].worth, 1) + before * LATER_PAYS;
	return { cash: math.floor((cash * worth) / 10 + 0.5) * 10, crates: crates + (dangers.size() >= 2 ? 1 : 0) };
}
