/** Shortcuts for the friends' test round. Turn TEST_ROUND off before the game opens to anyone else. */

import { FamilyState } from "shared/family/familyTypes";
import { AREAS, newFamily } from "shared/family/familyRules";
import { JOBS } from "shared/jobs/catalog";
import { board } from "shared/jobs/unlocks";
import { RaidRecord } from "shared/raid/raidRules";

export const TEST_ROUND = true;
/** Families are saved under this name. A new name starts everyone afresh, and leaves the old saves alone. */
export const SAVE_ROUND = "round2";

export const SHORTCUTS = {
	waits: "Clear shields, waits and injuries",
	cash: "Add $1,000 and 5 crates",
	district: "Own the whole district",
	jobs: "Open every job",
	pistol: "Carry a pistol",
	shotgun: "Carry a shotgun",
	restart: "Start over with a new family",
} as const;
export type Shortcut = keyof typeof SHORTCUTS;

function clearWaits(raid: RaidRecord): void {
	raid.shieldUntil = 0;
	raid.offlineSpent = false;
	for (const [id] of pairs(raid.lastRaided)) delete raid.lastRaided[id];
}

export function useShortcut(state: FamilyState, shortcut: Shortcut, now: number): void {
	if (shortcut === "waits") {
		clearWaits(state.raid);
		for (const recruit of state.recruits) recruit.injury = 0;
	} else if (shortcut === "cash") {
		state.cash += 1000;
		state.crates += 5;
	} else if (shortcut === "district") {
		state.opened = true;
		for (const area of AREAS) state.areas[area] = true;
	} else if (shortcut === "pistol" || shortcut === "shotgun") {
		// Pressing the same one again hands it back.
		state.testGun = state.testGun === shortcut ? undefined : shortcut;
	} else if (shortcut === "jobs") {
		// Everything a job waits for, and return calls to pick from.
		state.opened = true;
		state.freeHires = 0;
		for (const job of board()) {
			state.cleared[job] = true;
			const { area } = JOBS[job];
			if (area !== undefined) state.areas[area] = true;
		}
	} else {
		// The record is changed in place, because the rest of the game holds on to it.
		const old = state as unknown as Record<string, unknown>;
		const { name, paid, raid } = state;
		for (const [key] of pairs(old)) delete old[key as string];
		for (const [key, value] of pairs(newFamily(name, now) as unknown as Record<string, unknown>)) {
			old[key as string] = value;
		}
		// Results already paid stay paid.
		state.paid = paid;
		clearWaits(raid);
		raid.paidJobs = 0;
		state.raid = raid;
	}
}
