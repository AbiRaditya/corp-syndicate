/** Shortcuts for the friends' test round. Turn TEST_ROUND off before the game opens to anyone else. */

import { FamilyState } from "shared/family/familyTypes";
import { AREAS, newFamily, VETERAN_LEVEL } from "shared/family/familyRules";
import { JOBS } from "shared/jobs/catalog";
import { AMMO, BOSS, CALIBERS, GUN_LIST } from "shared/family/gear";
import { Rng } from "shared/rng";
import { board } from "shared/jobs/unlocks";
import { RaidRecord } from "shared/raid/raidRules";

export const TEST_ROUND = true;
/** Families are saved under this name. A new name starts everyone afresh, and leaves the old saves alone. */
export const SAVE_ROUND = "round3";

export const SHORTCUTS = {
	waits: "Clear shields, waits and injuries",
	cash: "Add $1,000 and 5 crates",
	district: "Own the whole district",
	jobs: "Open every job, visits and alliances",
	guns: "Meet Nell, with a gun of each",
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
	} else if (shortcut === "guns") {
		state.metNell = true;
		for (const gun of GUN_LIST) {
			if (!state.bossKit.owned.includes(gun)) state.bossKit.owned.push(gun);
		}
		for (const caliber of CALIBERS) state.ammo[caliber] += AMMO[caliber].rounds * 4;
		state.fieldArms = { who: BOSS, gun: "pistol", rounds: 12, policy: "will" };
	} else if (shortcut === "jobs") {
		// Everything a job waits for, and return calls to pick from.
		state.opened = true;
		state.freeHires = 0;
		state.rescueLesson = true;
		state.everything = true;
		const [first] = state.recruits;
		if (first !== undefined) first.level = math.max(first.level, VETERAN_LEVEL);
		for (const job of board(true)) {
			state.cleared[job] = true;
			for (const id of JOBS[job].after ?? []) state.cleared[id] = true;
			const { area } = JOBS[job];
			if (area !== undefined) state.areas[area] = true;
		}
	} else {
		// The record is changed in place, because the rest of the game holds on to it.
		const old = state as unknown as Record<string, unknown>;
		const { name, paid, raid } = state;
		for (const [key] of pairs(old)) delete old[key as string];
		for (const [key, value] of pairs(newFamily(name, now, new Rng(now)) as unknown as Record<string, unknown>)) {
			old[key as string] = value;
		}
		// Results already paid stay paid.
		state.paid = paid;
		clearWaits(raid);
		raid.paidJobs = 0;
		state.raid = raid;
	}
}
