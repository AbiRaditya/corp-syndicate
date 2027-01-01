import { describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { FamilyState } from "shared/family/familyTypes";
import { JOB_ORDER, JobId, JOBS, releasedVersions } from "shared/jobs/catalog";
import { choices, commit, noteVisit, recordOf, rememberFailure, retryOf } from "shared/jobs/rotation";
import { onTrack, secondsFor, Track } from "shared/jobs/track";
import { board, clues, jobLocks } from "shared/jobs/unlocks";
import { Rng } from "shared/rng";

function family(): FamilyState {
	return knownFamily("Test", 0);
}

/** A family with every area and no free hires left. */
function settled(): FamilyState {
	const state = family();
	state.opened = true;
	for (const area of ["garage row", "market square", "freight yard", "viaduct crossing"]) state.areas[area] = true;
	return state;
}

describe("Job catalog", () => {
	it("pays what the jobs page says", () => {
		const page: ReadonlyArray<readonly [JobId, number, number, number]> = [
			["payroll", 2, 300, 1],
			["tow yard", 3, 450, 2],
			["double cross", 4, 650, 2],
			["tuesday", 2, 300, 1],
			["last fare", 3, 450, 2],
			["house cut", 3, 475, 1],
			["seat for sal", 4, 600, 2],
			["short weight", 3, 450, 2],
			["night whistle", 4, 625, 2],
			["familiar voice", 3, 450, 2],
			["empty chair", 4, 650, 2],
			["paid in full", 5, 800, 3],
			["pickup", 4, 450, 1],
			["two cars", 4, 500, 2],
		];
		expect(page.size()).toBe(14);
		expect(JOB_ORDER.size()).toBe(14);
		for (const [id, minutes, cash, crates] of page) {
			expect(JOBS[id].minutes).toBe(minutes);
			expect(JOBS[id].pay).toEqual({ cash, crates });
			expect(JOB_ORDER.includes(id)).toBe(true);
		}
	});

	it("has something to say before every playable version", () => {
		for (const id of JOB_ORDER) {
			const { versions } = JOBS[id];
			expect(versions.size() > 0).toBe(true);
			for (const each of versions) if (each.released) expect(each.pitch !== "").toBe(true);
		}
	});

	it("keeps unfinished calls off the board", () => {
		for (const id of board(true)) expect(releasedVersions(id, true).size() > 0).toBe(true);
		// The first public test: three jobs, and a tester can see the rest.
		expect(board()).toEqual(["payroll", "tow yard", "double cross"]);
		let versions = 0;
		for (const id of board()) versions += releasedVersions(id).size();
		expect(versions).toBe(3);
		const state = settled();
		expect(jobLocks(state, "tuesday")).toEqual(["Opens in a later round"]);
		state.everything = true;
		expect(jobLocks(state, "tuesday")).toEqual([]);
	});
});

describe("Job unlocks", () => {
	it("follow the story in either order", () => {
		const orders: ReadonlyArray<ReadonlyArray<JobId>> = [
			["house cut", "seat for sal", "short weight", "night whistle"],
			["short weight", "night whistle", "house cut", "seat for sal"],
		];
		for (const order of orders) {
			const state = settled();
			state.cleared["tuesday"] = true;
			state.cleared["last fare"] = true;
			for (const id of order) {
				expect(JOBS["familiar voice"].after!.every((each) => state.cleared[each] === true)).toBe(false);
				for (const needed of JOBS[id].after ?? []) expect(state.cleared[needed]).toBe(true);
				state.cleared[id] = true;
			}
			expect(JOBS["familiar voice"].after!.every((each) => state.cleared[each] === true)).toBe(true);
		}
		expect(JOBS["empty chair"].area).toBe("viaduct crossing");
	});

	it("open the first job at once and name what is missing for the rest", () => {
		const state = family();
		expect(jobLocks(state, "payroll")).toEqual([]);
		state.everything = true;
		expect(jobLocks(state, "last fare")).toEqual(["Clear Twice on Tuesday", "Take Garage Row"]);
		expect(jobLocks(state, "tuesday")).toEqual(["Finish your first Payroll Run"]);
	});

	it("keep the clues that have been found", () => {
		const state = settled();
		expect(clues(state)).toEqual([]);
		state.cleared["tuesday"] = true;
		expect(clues(state).size()).toBe(1);
	});
});

describe("Job versions", () => {
	const rng = new Rng(7);

	it("start with the first run until it is cleared", () => {
		const state = family();
		expect(choices(state, "payroll").size()).toBe(1);
		expect(commit(state, "payroll", undefined, rng)!.version).toBe("line");
		expect(commit(state, "payroll", "truck", rng)).toBe(undefined);
	});

	it("show unseen versions first and never the same surprise twice running", () => {
		const state = settled();
		state.cleared["payroll"] = true;
		const count = releasedVersions("payroll").size();
		const first = new Set<string>();
		for (let i = 0; i < count; i++) first.add(commit(state, "payroll", undefined, rng)!.version);
		expect(first.size()).toBe(count);
		let last = recordOf(state, "payroll").last;
		for (let i = 0; i < 40; i++) {
			const pick = commit(state, "payroll", undefined, rng)!.version;
			if (count > 1) expect(pick !== last).toBe(true);
			last = pick;
		}
	});

	it("let a favorite be played again and again", () => {
		const state = settled();
		state.cleared["payroll"] = true;
		for (let i = 0; i < 3; i++) expect(commit(state, "payroll", "line", rng)!.version).toBe("line");
	});

	it("bring a failed setup back exactly as it was, once", () => {
		const state = settled();
		state.cleared["payroll"] = true;
		const setup = commit(state, "payroll", "line", rng)!;
		rememberFailure(state, "payroll", setup);
		expect(commit(state, "payroll", "retry", rng)).toEqual(setup);
		expect(recordOf(state, "payroll").retry).toBe(undefined);
	});

	it("forget a failed setup of a version nobody plays any more", () => {
		const state = settled();
		state.cleared["payroll"] = true;
		rememberFailure(state, "payroll", { version: "shift", seed: 3 });
		expect(retryOf(state, "payroll")).toBe(undefined);
		expect(commit(state, "payroll", "retry", rng)!.version).toBe("line");
	});

	it("refuse versions that don't exist", () => {
		expect(commit(settled(), "payroll", "nonsense", rng)).toBe(undefined);
	});
});

describe("Visits", () => {
	it("knows the first time at a place from every other, as a contract or on a night", () => {
		const state = settled();
		expect(noteVisit(state, "payroll", "line")).toBe(true);
		expect(noteVisit(state, "payroll", "line")).toBe(false);
		expect(noteVisit(state, "tow yard", "yard")).toBe(true);
		const worked = settled();
		commit(worked, "payroll", "line", new Rng(3));
		expect(noteVisit(worked, "payroll", "line")).toBe(false);
	});
});

describe("Moving routes", () => {
	const points = [new Vector3(0, 0, 0), new Vector3(10, 0, 0), new Vector3(10, 0, 20)];

	it("follow the corners and stop at the end", () => {
		const track: Track = { points, speed: 5, startedAt: 100 };
		expect(secondsFor(track)).toBe(6);
		expect(onTrack(track, 99).at.X).toBe(0);
		expect(onTrack(track, 101).at.X).toBe(5);
		const corner = onTrack(track, 104);
		expect(corner.at.X).toBe(10);
		expect(corner.at.Z).toBe(10);
		expect(corner.ahead.Z).toBe(1);
		expect(corner.arrived).toBe(false);
		expect(onTrack(track, 200).arrived).toBe(true);
		expect(onTrack(track, 200).at.Z).toBe(20);
	});

	it("go there and back for ever as a shuttle", () => {
		const track: Track = { points: [points[0], points[1]], speed: 5, startedAt: 0, shuttle: true };
		expect(onTrack(track, 3).at.X).toBe(5);
		expect(onTrack(track, 3).ahead.X).toBe(-1);
		expect(onTrack(track, 5).at.X).toBe(5);
		expect(onTrack(track, 401).arrived).toBe(false);
	});
});
