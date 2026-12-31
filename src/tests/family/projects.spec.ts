import { beforeEach, describe, expect, it } from "../framework";
import { build, knownFamily, plainFace } from "../people";
import { bringUpToDate, STEP_COUNT } from "shared/family/saves";
import { assign, blankFamily, capacity, Cost, findRecruit, hire, SAVE_VERSION, treat } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { canMeetNell } from "shared/family/gear";
import { applyOutcome, lineupOf, Outcome } from "shared/family/operations";
import { connect, leadTo, pinProject, projectNeeds, startProject, workAhead, workOf } from "shared/family/projects";
import { Rng } from "shared/rng";

let state: FamilyState;
const rng = new Rng(3);
let results = 0;
const pay = (cost: Cost) => {
	if (state.cash < cost.cash || state.crates < cost.crates) return false;
	state.cash -= cost.cash;
	state.crates -= cost.crates;
	return true;
};

function finish(changes: Partial<Outcome> = {}): Outcome {
	results += 1;
	const outcome: Outcome = {
		id: `project-${results}`,
		title: "Payroll Run",
		progress: "paid",
		job: "payroll",
		attempt: true,
		lineup: lineupOf(state, "field"),
		minutes: 2,
		pay: { cash: 0, crates: 0 },
		hurt: [],
		rescuers: [],
		now: 1000,
		...changes,
	};
	applyOutcome(state, outcome, rng);
	return outcome;
}

/** Six people, every area but the last, and Rosa ready to introduce them. */
function reset(): void {
	state = knownFamily("Kings", 0);
	state.opened = true;
	for (const area of ["garage row", "market square", "freight yard"]) state.areas[area] = true;
	for (let i = 0; i < 4; i++) {
		state.candidates = [plainFace({ name: `Extra ${i}` })];
		state.freeHires = 1;
		hire(state, 0, () => true, 0);
	}
	state.freeHires = 0;
	state.recruits[0].level = 4;
	state.cash = 600;
	state.crates = 2;
}

const done = () => [state.works.construction?.done ?? "-", state.works.contacts?.done ?? "-"];

describe("Projects", () => {
	beforeEach(reset);

	it("take the payment once and open after the work is done", () => {
		expect(startProject(state, "clinic", pay)).toBeUndefined();
		expect([state.cash, state.crates]).toEqual([150, 0]);
		expect(startProject(state, "clinic", pay)).toBe("Work is already under way");
		expect(startProject(state, "warehouse", () => true)).toBe("Finish the clinic first");
		expect(pinProject(state, "warehouse")).toBeUndefined();
		expect(state.works.pins.construction).toBe("warehouse");
		expect([state.cash, state.crates]).toEqual([150, 0]);
		finish();
		expect(state.built.clinic).toBeUndefined();
		state.recruits[3].injury = 3;
		finish();
		expect(state.built.clinic).toBe(true);
		// It can be used on the very report that finished it.
		expect(state.recruits[3].injury).toBe(2);
		expect(treat(state, state.recruits[3].id)).toBeUndefined();
		expect(state.recruits[3].injury).toBe(1);
	});

	it("move side by side, faster with a lead in one of them", () => {
		const cases: ReadonlyArray<readonly ["none" | "construction" | "contacts", ReadonlyArray<unknown>]> = [
			["none", [1, 1]],
			["construction", ["-", 1]],
			["contacts", [1, "-"]],
		];
		for (const [lead, expected] of cases) {
			reset();
			startProject(state, "clinic", pay);
			startProject(state, "introduction", pay);
			const helper = state.recruits[4];
			if (lead !== "none") {
				expect(assign(state, helper.id, "lead")).toBeUndefined();
				expect(leadTo(state, lead)).toBeUndefined();
			}
			const outcome = finish();
			expect(done()).toEqual(expected);
			expect(helper.assignment).toBe("reserve");
			expect(helper.level).toBe(1);
			// The same result again changes nothing.
			applyOutcome(state, outcome, rng);
			expect(done()).toEqual(expected);
		}
	});

	it("both finish at once with a staffed garage, the tool library and a lead on contacts", () => {
		state.built.garage = true;
		assign(state, state.recruits[3].id, "garage");
		state.works.agreements["tool library"] = true;
		expect(connect(state, "tool library")).toBeUndefined();
		startProject(state, "clinic", pay);
		startProject(state, "introduction", pay);
		assign(state, state.recruits[4].id, "lead");
		leadTo(state, "construction");
		// The library never adds to a lead beyond two.
		expect(workAhead(state, true, true).map((each) => each.adds)).toEqual([2, 1]);
		leadTo(state, "contacts");
		expect(workAhead(state, true, true).map((each) => each.adds)).toEqual([2, 2]);
		finish();
		expect(state.built.clinic).toBe(true);
		expect(canMeetNell(state)).toBe(true);
	});

	it("get nothing from a lost job or a raid, but a lost job still uses up the lead", () => {
		startProject(state, "clinic", pay);
		const lead = state.recruits[4];
		assign(state, lead.id, "lead");
		finish({ progress: "raid", job: undefined, attempt: false, minutes: 0 });
		expect([done()[0], lead.assignment]).toEqual([0, "lead"]);
		finish({ progress: "none", minutes: 0 });
		expect([done()[0], lead.assignment]).toEqual([0, "reserve"]);
		finish({ progress: "takeover", job: undefined, minutes: 0 });
		expect(done()[0]).toBe(1);
	});

	it("need something under way before anyone can lead it", () => {
		expect(assign(state, state.recruits[4].id, "lead")).toBe("Start a project first");
		startProject(state, "introduction", pay);
		assign(state, state.recruits[4].id, "lead");
		expect(state.works.lead).toBe("contacts");
		expect(leadTo(state, "construction")).toBe("Nothing is under way there");
	});

	it("take the pool hall up one step at a time, with more work for each", () => {
		state.cash = 9500;
		state.crates = 25;
		const work = [0, 1, 2].map(() => {
			const need = workOf(state, "pool hall");
			build(state, "pool hall", pay);
			return [need, capacity(state)];
		});
		expect(work).toEqual([
			[2, 8],
			[3, 10],
			[4, 12],
		]);
		expect([state.cash, state.crates]).toEqual([0, 0]);
	});

	it("say what each agreement still needs", () => {
		expect(projectNeeds(state, "dock watch")).toEqual(["Finish the second bay", "Finish the rooftop perch"]);
		expect(projectNeeds(state, "ringside").size()).toBe(2);
		expect(startProject(state, "tool library", pay)).toBe("Finish the garage door first");
		expect(startProject(state, "lookout", () => true)).toBe("Take Viaduct Crossing first");
	});
});

describe("The switchboard", () => {
	beforeEach(reset);

	it("holds one line, and changes once between two successes", () => {
		state.works.agreements["tool library"] = true;
		state.works.agreements.ringside = true;
		expect(connect(state, "dock watch")).toBe("Settle Dock watch first");
		expect(connect(state, "tool library")).toBeUndefined();
		expect(connect(state, "tool library")).toBeUndefined();
		expect(connect(state, "ringside")).toContain("next successful job");
		finish({ progress: "raid", attempt: false, minutes: 0 });
		expect(connect(state, "ringside")).toContain("next successful job");
		// Nothing has to be under way for the operator to be free again.
		finish();
		expect(connect(state, "ringside")).toBeUndefined();
		expect(connect(state, undefined)).toContain("next successful job");
	});

	it("gives ringside care to one more patient, on a paid report only", () => {
		state.built.clinic = true;
		state.built.gym = true;
		state.works.agreements.ringside = true;
		connect(state, "ringside");
		const [, , a, b, c] = state.recruits;
		const hurtAll = () => {
			for (const each of [a, b, c]) each.injury = 3;
		};
		hurtAll();
		finish();
		expect(treat(state, a.id)).toBeUndefined();
		expect(treat(state, b.id)).toBeUndefined();
		expect(treat(state, c.id)).toContain("next operation");
		expect(findRecruit(state, b.id)!.injury).toBe(1);
		hurtAll();
		finish({ progress: "takeover", minutes: 0 });
		expect(treat(state, a.id)).toBeUndefined();
		expect(treat(state, b.id)).toContain("next operation");
	});
});

describe("Older saves", () => {
	beforeEach(reset);

	it("keep what they earned and never pay for it again", () => {
		const old = state as unknown as { works?: unknown };
		state.metNell = true;
		state.built.clinic = true;
		state.seatsBought = 2;
		state.version = 1;
		old.works = undefined;
		bringUpToDate(state);
		expect(state.version).toBe(SAVE_VERSION);
		expect([state.built.clinic, capacity(state), state.metNell]).toEqual([true, 10, true]);
		expect(startProject(state, "introduction", pay)).toBe("Already done");
		expect(startProject(state, "clinic", pay)).toBe("Already done");
	});

	it("keep the token they were already given", () => {
		state.version = 1;
		(state as unknown as { works?: unknown }).works = undefined;
		bringUpToDate(state);
		expect(canMeetNell(state)).toBe(true);
		const works = state.works;
		bringUpToDate(state);
		expect(state.works === works).toBe(true);
	});

	it("have a step for every version there has been", () => {
		expect(STEP_COUNT).toBe(SAVE_VERSION - 1);
	});

	it("get every field that was added since, and keep the rest", () => {
		const before = state.recruits[0].name;
		const save = state as unknown as Record<string, unknown>;
		const recruit = state.recruits[0] as unknown as Record<string, unknown>;
		state.cash = 1234;
		for (const [key] of pairs(blankFamily("Test") as unknown as Record<string, unknown>)) {
			if (!["cash", "recruits", "name"].includes(key as string)) save[key as string] = undefined;
		}
		save.version = 2;
		recruit.deeds = undefined;
		recruit.trust = undefined;
		bringUpToDate(state);
		for (const [key] of pairs(blankFamily("Test") as unknown as Record<string, unknown>)) {
			if (save[key as string] === undefined) throw `${key} is missing`;
		}
		expect(state.cash).toBe(1234);
		expect(state.recruits[0].name).toBe(before);
		expect(state.recruits[0].deeds.shifts).toBe(0);
		expect(state.version).toBe(SAVE_VERSION);
	});

	it("never share what they were given", () => {
		const other = blankFamily("Other");
		(state as unknown as { jewelry?: unknown }).jewelry = undefined;
		(other as unknown as { jewelry?: unknown }).jewelry = undefined;
		bringUpToDate(state);
		bringUpToDate(other);
		expect(state.jewelry === other.jewelry).toBe(false);
	});
});
