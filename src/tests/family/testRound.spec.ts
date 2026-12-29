import { describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { holdsDistrict } from "shared/family/familyRules";
import { MILESTONES, newlyReached } from "shared/family/milestones";
import { useShortcut } from "shared/family/testRound";
import { releasedVersions } from "shared/jobs/catalog";
import { choices } from "shared/jobs/rotation";
import { board, jobLocks } from "shared/jobs/unlocks";

describe("The friends' test round", () => {
	it("starts over in the same record, keeping what was already paid", () => {
		const state = knownFamily("Kings", 0);
		const record = state.raid;
		useShortcut(state, "district", 0);
		useShortcut(state, "cash", 0);
		state.paid.push("job-1");
		state.raid.shieldUntil = 99;
		state.draft = state.defense;
		expect(holdsDistrict(state)).toBe(true);
		useShortcut(state, "restart", 5);
		expect([state.cash, state.crates, state.recruits.size()]).toEqual([0, 0, 2]);
		expect(holdsDistrict(state)).toBe(false);
		expect(state.draft).toBeUndefined();
		expect(state.paid).toEqual(["job-1"]);
		expect(state.raid === record).toBe(true);
		expect(record.shieldUntil).toBe(0);
	});

	it("opens every job that can be played", () => {
		const state = knownFamily("Kings", 0);
		useShortcut(state, "jobs", 0);
		expect(board(true).size()).toBe(14);
		for (const job of board(true)) {
			expect(jobLocks(state, job)).toEqual([]);
			expect(choices(state, job).size()).toBe(releasedVersions(job, true).size());
		}
	});

	it("counts each milestone once, in order", () => {
		const state = knownFamily("Kings", 0);
		expect(newlyReached(state)).toEqual([]);
		useShortcut(state, "district", 0);
		const reached = newlyReached(state).map((index) => MILESTONES[index].title);
		expect(reached).toEqual([
			"Cleared the first job",
			"Hired both founders",
			"Took Garage Row",
			"Took a second area",
			"Took both middle areas",
			"Took the whole district",
		]);
		expect(newlyReached(state)).toEqual([]);
	});
});
