import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import {
	chapterLock,
	CHAPTERS,
	chooseTactic,
	discover,
	nextInChapter,
	phaseOf,
	Target,
	TARGETS,
} from "shared/campaign/chapters";
import { leadAfter } from "shared/campaign/next";
import { hire } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { applyOutcome, lineupOf, Outcome } from "shared/family/operations";
import { bringUpToDate } from "shared/family/projects";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";

let state: FamilyState;
let attempt = 0;
const rng = new Rng(5);

function operation(over: Partial<Outcome>): Outcome {
	attempt += 1;
	return {
		id: `chapter-${attempt}`,
		title: "",
		progress: "none",
		lineup: lineupOf(state, "field"),
		minutes: 0,
		pay: { cash: 0, crates: 0 },
		hurt: [],
		rescuers: [],
		now: attempt,
		...over,
	};
}

function doPayroll(): void {
	applyOutcome(
		state,
		operation({ progress: "paid", job: "payroll", minutes: 2, pay: { cash: 300, crates: 1 } }),
		rng,
	);
	hire(state, 0, () => true, 0);
	hire(state, 0, () => true, 0);
}

function doFavor(area: Target) {
	const { minutes, pay } = CHAPTERS[area].favor;
	return applyOutcome(state, operation({ progress: "paid", favor: area, minutes, pay }), rng);
}

function win(area: Target): void {
	state.areas[area] = true;
	applyOutcome(state, operation({ progress: "takeover" }), rng);
}

describe("Chapters", () => {
	beforeEach(() => {
		state = knownFamily("Kings", 0);
	});

	it("open with the first job and both founders, one step after another", () => {
		expect(phaseOf(state, "garage row")).toBe("locked");
		expect(chapterLock(state, "garage row")).toContain("Payroll Run");
		doPayroll();
		expect(phaseOf(state, "garage row")).toBe("scout");
		expect(discover(state, "garage row", "disrupt")).toBe(false);
		expect(discover(state, "garage row", "scout")).toBe(true);
		expect(discover(state, "garage row", "scout")).toBe(false);
		expect(phaseOf(state, "garage row")).toBe("favor");
		doFavor("garage row");
		expect(phaseOf(state, "garage row")).toBe("disrupt");
		discover(state, "garage row", "disrupt", { tactic: "lift" });
		expect(phaseOf(state, "garage row")).toBe("prepare");
		expect(state.chapters["garage row"]!.tactic).toBe("lift");
		expect(chooseTactic(state, "garage row", "corridor")).toBeDefined();
		expect(chooseTactic(state, "garage row", "bell")).toBeUndefined();
		win("garage row");
		expect(phaseOf(state, "garage row")).toBe("owned");
		expect(chooseTactic(state, "garage row", "lift")).toBe("Not now");
	});

	it("pay a favor once, whatever the second attempt is called", () => {
		doPayroll();
		discover(state, "garage row", "scout");
		const before = [state.cash, state.reputation, state.raid.paidJobs];
		expect(doFavor("garage row") !== undefined).toBe(true);
		const after = [state.cash, state.reputation, state.raid.paidJobs];
		expect(after).toEqual([before[0] + 600, before[1] + 2, before[2] + 1]);
		expect(doFavor("garage row")).toBeUndefined();
		state.chapters["garage row"]!.step = "prepare";
		expect(doFavor("garage row")).toBeUndefined();
		expect([state.cash, state.reputation, state.raid.paidJobs]).toEqual(after);
	});

	it("keep the two in the middle apart, in any order", () => {
		doPayroll();
		win("garage row");
		discover(state, "market square", "scout");
		discover(state, "freight yard", "scout");
		doFavor("freight yard");
		discover(state, "freight yard", "disrupt", { tactic: "bridge" });
		expect(phaseOf(state, "market square")).toBe("favor");
		win("freight yard");
		expect(phaseOf(state, "market square")).toBe("favor");
		expect(phaseOf(state, "viaduct crossing")).toBe("locked");
		expect(chapterLock(state, "viaduct crossing")).toBe("Take Market Square first");
		expect(leadAfter(state, "freight yard")!.title).toBe("Before the Rain");
		win("market square");
		expect(phaseOf(state, "viaduct crossing")).toBe("scout");
	});

	it("add up to the design's numbers without a single extra job, both ways round", () => {
		const orders: ReadonlyArray<ReadonlyArray<Target>> = [
			["garage row", "market square", "freight yard", "viaduct crossing"],
			["garage row", "freight yard", "market square", "viaduct crossing"],
		];
		for (const order of orders) {
			state = knownFamily("Kings", 0);
			doPayroll();
			let operations = 1;
			for (const area of order) {
				discover(state, area, "scout");
				doFavor(area);
				discover(state, area, "disrupt");
				win(area);
				operations += 2;
			}
			expect([state.cash, state.crates, state.wallet]).toEqual([3300, 12, 1100]);
			expect([state.reputation, state.raid.paidJobs, state.jewelry.size()]).toEqual([10, 5, 1]);
			expect(operations).toBe(9);
			expect(state.recruits[0].level).toBe(7);
		}
	});

	it("always say what comes next, short enough for a phone", () => {
		for (const area of TARGETS) {
			const { scout, favor, disrupt, showdown, tactics } = CHAPTERS[area];
			for (const each of [scout, favor, disrupt, showdown])
				expect(each.title.size()).toBeLessThanOrEqual(MOST_TEXT);
			expect(tactics.size()).toBe(2);
		}
		doPayroll();
		expect(nextInChapter(state, "garage row")!.action).toBe("Go and look");
		expect(nextInChapter(state, "market square")).toBeUndefined();
	});

	it("count as finished in an older save that already owns the area", () => {
		doPayroll();
		state.areas["garage row"] = true;
		(state as unknown as { chapters?: unknown }).chapters = undefined;
		bringUpToDate(state);
		expect(phaseOf(state, "garage row")).toBe("owned");
		expect(phaseOf(state, "market square")).toBe("scout");
		expect(state.cash).toBe(300);
	});
});
