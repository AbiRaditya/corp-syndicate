import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily, plainFace } from "../people";
import { NORMAL_STATS, perkChoice, statsOf } from "shared/family/crewTraits";
import { Candidate, FamilyState, Recruit } from "shared/family/familyTypes";
import {
	AREAS,
	areasHeld,
	assign,
	assignedTo,
	build,
	capacity,
	choosePerk,
	Cost,
	deadlineOf,
	expire,
	fall,
	findRecruit,
	hire,
	holdsDistrict,
	incomeFor,
	invest,
	openAreas,
	rankOf,
	rateOf,
	retire,
	revive,
	staffedBusinesses,
	treat,
} from "shared/family/familyRules";
import { applyOutcome, lineupOf, Outcome, Progress } from "shared/family/operations";
import { Treasury } from "shared/raid/raidRules";
import { Rng } from "shared/rng";

const SIX_HOURS = 6 * 60 * 60;
let state: FamilyState;
let treasury: Treasury;
let frankie: Recruit;
let lou: Recruit;
const pay = (cost: Cost) => treasury.spend(cost);
const rng = new Rng(7);

function give(cash: number, crates = 0): void {
	state.cash = cash;
	state.crates = crates;
}

let nextResult = 0;
function job(changes: Partial<Outcome> = {}): Outcome {
	nextResult += 1;
	return {
		id: `job-${nextResult}`,
		title: "Payroll Run",
		progress: "paid",
		job: "payroll",
		lineup: lineupOf(state, "field"),
		minutes: 2,
		pay: { cash: 300, crates: 1 },
		hurt: [],
		rescuers: [],
		now: 1000,
		...changes,
	};
}
const LOST: Partial<Outcome> = { progress: "none", minutes: 0, pay: { cash: 0, crates: 0 } };

/** Past the opening: both founders hired and every area taken. */
function settle(): void {
	applyOutcome(state, job(), rng);
	hire(state, 0, pay, 0);
	hire(state, 0, pay, 0);
	for (const area of AREAS) state.areas[area] = true;
	state.sinceCandidates = 0;
	for (const each of state.recruits) each.level = 1;
}

function reset(): void {
	state = knownFamily("Kings", 0);
	treasury = new Treasury(state);
	frankie = state.recruits[0];
	lou = state.recruits[1];
}

describe("Starting a family", () => {
	beforeEach(reset);

	it("follows the GDD's opening down to the last dollar", () => {
		expect(state.recruits.map((each) => each.specialty)).toEqual(["driver", "enforcer"]);
		expect(state.candidates.size()).toBe(0);
		expect(openAreas(state)).toEqual([]);
		applyOutcome(state, job(), rng);
		expect([state.cash, state.crates, state.wallet]).toEqual([300, 1, 100]);
		expect(state.candidates.size()).toBe(3);
		const offered = state.candidates.map((each) => each.specialty);
		expect(offered.includes("lookout") && offered.includes("fixer")).toBe(true);
		expect(hire(state, 0, pay, 1)).toBeUndefined();
		expect(openAreas(state)).toEqual([]);
		expect(hire(state, 0, pay, 1)).toBeUndefined();
		expect(state.candidates.size()).toBe(0);
		expect(state.recruits.size()).toBe(4);
		const manager = state.recruits[2];
		assign(state, manager.id, "pool hall");
		invest(state, manager.id, pay);
		expect(build(state, "garage", pay)).toBe("Take Garage Row first");
		expect(openAreas(state)).toEqual(["garage row"]);
		state.areas["garage row"] = true;
		expect(build(state, "garage", pay)).toBeUndefined();
		expect([state.cash, state.crates, state.wallet]).toEqual([0, 0, 100]);
	});

	it("gives nothing for a failed first job, and lets them try again", () => {
		applyOutcome(state, job(LOST), rng);
		expect(state.opened).toBe(false);
		expect(state.candidates.size()).toBe(0);
		applyOutcome(state, job(), rng);
		expect(state.opened).toBe(true);
	});

	it("brings new faces every two operations, one $300 hire from each group", () => {
		settle();
		give(1000);
		applyOutcome(state, job({ progress: "raid", minutes: 0, pay: { cash: 0, crates: 0 } }), rng);
		expect(state.candidates.size()).toBe(0);
		applyOutcome(state, job({ progress: "npc raid", minutes: 0, pay: { cash: 0, crates: 0 } }), rng);
		expect(state.candidates.size()).toBe(3);
		expect(hire(state, 0, pay, 1)).toBeUndefined();
		expect(state.cash).toBe(700);
		expect(hire(state, 0, pay, 1)).toContain("One hire");
		applyOutcome(state, job(), rng);
		applyOutcome(state, job(), rng);
		expect(hire(state, 0, pay, 1)).toBeUndefined();
	});

	it("never offers someone who shares a first name with the family", () => {
		applyOutcome(state, job(), rng);
		const names = new Set<string>();
		for (const each of [...state.recruits, ...state.candidates]) names.add(each.name.split(" ")[0]);
		expect(names.size()).toBe(5);
	});

	it("stops hiring when every seat is taken, until the pool hall grows", () => {
		settle();
		give(9000, 40);
		const face: Candidate = plainFace({ name: "Vera Lund", specialty: "fixer", trait: "steady", look: 2 });
		for (let i = 0; i < 2; i++) {
			state.candidates = [face];
			state.hiredFromGroup = false;
			hire(state, 0, pay, 1);
		}
		expect(state.recruits.size()).toBe(6);
		state.candidates = [face];
		state.hiredFromGroup = false;
		expect(hire(state, 0, pay, 1)).toBe("Every seat is taken");
		expect(build(state, "pool hall", pay)).toBeUndefined();
		expect(capacity(state)).toBe(8);
		expect(hire(state, 0, pay, 1)).toBeUndefined();
	});

	it("extends the pool hall in order up to twelve seats", () => {
		give(20000, 40);
		const seats = [0, 1, 2].map(() => {
			build(state, "pool hall", pay);
			return capacity(state);
		});
		expect(seats).toEqual([8, 10, 12]);
		expect(build(state, "pool hall", pay)).toBe("The clubhouse is finished");
		expect(state.cash).toBe(20000 - 9500);
		expect(state.crates).toBe(40 - 25);
	});
});

describe("Taking the district", () => {
	beforeEach(reset);

	it("opens areas in the GDD's order, with a choice in the middle", () => {
		settle();
		state.areas = { "pool hall": true };
		expect(areasHeld(state)).toBe(1);
		expect(openAreas(state)).toEqual(["garage row"]);
		state.areas["garage row"] = true;
		expect(openAreas(state)).toEqual(["market square", "freight yard"]);
		state.areas["freight yard"] = true;
		expect(openAreas(state)).toEqual(["market square"]);
		state.areas["market square"] = true;
		expect(openAreas(state)).toEqual(["viaduct crossing"]);
		expect(holdsDistrict(state)).toBe(false);
		state.areas["viaduct crossing"] = true;
		expect(holdsDistrict(state)).toBe(true);
		expect(openAreas(state)).toEqual([]);
	});

	it("never lets jobs alone open raids", () => {
		for (let i = 0; i < 10; i++) applyOutcome(state, job(), rng);
		expect(holdsDistrict(state)).toBe(false);
	});
});

describe("Business income", () => {
	beforeEach(reset);

	it("matches the GDD: $95, $142 and $190 for a Capo with every investment", () => {
		frankie.level = 7;
		frankie.invested = 3;
		expect(rateOf(frankie)).toBe(95);
		expect([2, 3, 4].map((minutes) => incomeFor(rateOf(frankie), minutes))).toEqual([95, 142, 190]);
	});

	it("matches the GDD's investment table at level 1", () => {
		give(1000);
		const rates = [rateOf(frankie)];
		while (invest(state, frankie.id, pay) === undefined) rates.push(rateOf(frankie));
		expect(rates).toEqual([20, 30, 45, 65]);
		expect(state.cash).toBe(1000 - 580);
	});

	it("pays the rate at departure, and applies new levels afterwards", () => {
		assign(state, lou.id, "pool hall");
		lou.managed = 2;
		give(0);
		const report = applyOutcome(state, job(), rng)!;
		expect(report.income).toBe(20);
		expect(state.cash).toBe(320);
		expect(lou.level).toBe(2);
		expect(lou.earned).toBe(20);
	});

	it("needs the garage improved before anyone can run it", () => {
		expect(assign(state, lou.id, "garage")).toContain("garage");
		state.areas["garage row"] = true;
		give(200, 1);
		build(state, "garage", pay);
		expect(assign(state, lou.id, "garage")).toBeUndefined();
		expect(staffedBusinesses(state)).toEqual(["garage"]);
	});
});

describe("Finishing an operation", () => {
	beforeEach(reset);

	it("pays once, however often the result arrives", () => {
		give(0, 0);
		const outcome = job();
		expect(applyOutcome(state, outcome, rng)).toBeDefined();
		expect(applyOutcome(state, outcome, rng)).toBeUndefined();
		expect(state.cash).toBe(300);
		expect(state.crates).toBe(1);
		expect(state.wallet).toBe(100);
		expect(frankie.level).toBe(2);
		expect(state.raid.paidJobs).toBe(1);
	});

	it("gives nothing for a failed job, but still counts the injuries", () => {
		give(0, 0);
		lou.injury = 1;
		lou.assignment = "reserve";
		applyOutcome(state, job({ ...LOST, hurt: [{ id: frankie.id, misses: 2 }] }), rng);
		expect(state.cash).toBe(0);
		expect(frankie.level).toBe(1);
		expect(frankie.injury).toBe(2);
		expect(frankie.assignment).toBe("reserve");
		// Losing is no way to get better.
		expect(lou.injury).toBe(1);
	});

	it("follows the GDD's progress table", () => {
		const nothing = { minutes: 0, pay: { cash: 0, crates: 0 } };
		const rows: ReadonlyArray<readonly [Progress, number, number, number]> = [
			["paid", 1, 1, 20],
			["takeover", 1, 1, 0],
			["saved", 1, 1, 0],
			["raid", 1, 1, 0],
			["npc raid", 1, 0, 0],
			["none", 0, 0, 0],
		];
		for (const [progress, healed, marks, income] of rows) {
			reset();
			settle();
			give(0);
			const [patient, manager] = [state.recruits[2], state.recruits[3]];
			patient.injury = 2;
			manager.scores.charisma = 50;
			assign(state, manager.id, "pool hall");
			applyOutcome(state, job({ progress, ...(progress === "paid" ? {} : nothing) }), rng);
			expect(2 - patient.injury).toBe(healed);
			expect(frankie.level - 1).toBe(marks);
			expect(state.cash).toBe(progress === "paid" ? 300 + income : 0);
		}
	});

	it("heals one operation at a time for those who stay home", () => {
		applyOutcome(state, job({ hurt: [{ id: frankie.id, misses: 2 }] }), rng);
		expect(assign(state, frankie.id, "field")).toContain("recovering");
		applyOutcome(state, job(), rng);
		expect(frankie.injury).toBe(1);
		applyOutcome(state, job(), rng);
		expect(frankie.injury).toBe(0);
		expect(assign(state, frankie.id, "field")).toBeUndefined();
	});

	it("keeps one clinic treatment ready for the patient the Boss picks", () => {
		settle();
		give(450, 2);
		build(state, "clinic", pay);
		frankie.injury = 2;
		lou.injury = 2;
		expect(treat(state, lou.id)).toBeUndefined();
		expect(lou.injury).toBe(1);
		expect(treat(state, frankie.id)).toContain("next operation");
		applyOutcome(state, job({ lineup: { crew: [], managers: [] } }), rng);
		expect(treat(state, frankie.id)).toContain("serious");
		frankie.injury = 2;
		frankie.revived = true;
		expect(treat(state, frankie.id)).toContain("Coming back");
	});

	it("awards a different jewel every fifth paid job", () => {
		for (let i = 0; i < 10; i++) applyOutcome(state, job(), rng);
		expect(state.jewelry.map((each) => each.kind)).toEqual(["watch", "ring"]);
		expect(state.jewelry[0].id === state.jewelry[1].id).toBe(false);
		expect(state.reputation).toBe(11);
	});

	it("can always recover from nothing: no crew, no cash", () => {
		give(0, 0);
		frankie.injury = 2;
		lou.injury = 2;
		for (let i = 0; i < 2; i++) applyOutcome(state, job(), rng);
		expect(state.cash).toBe(600);
		expect(assignedTo(state, "field").size()).toBe(2);
	});
});

describe("Growing people", () => {
	beforeEach(reset);

	it("ranks run Associate, Soldier, Veteran, Capo", () => {
		expect([1, 2, 3, 4, 6, 7].map(rankOf)).toEqual([
			"Associate",
			"Soldier",
			"Soldier",
			"Veteran",
			"Veteran",
			"Capo",
		]);
	});

	it("offers the GDD's perks at levels 2, 4 and 7, never the same twice", () => {
		expect(perkChoice(frankie)).toBeUndefined();
		const offered = new Array<Array<string>>();
		frankie.level = 7;
		for (let i = 0; i < 3; i++) {
			const choice = perkChoice(frankie)!;
			offered.push(choice.map((perk) => perk.id));
			expect(choosePerk(state, frankie.id, "nonsense")).toBeDefined();
			expect(choosePerk(state, frankie.id, choice[0].id)).toBeUndefined();
		}
		expect(offered).toEqual([
			["second-call", "quick-load"],
			["quick-load", "field-medic"],
			["field-medic", "safe-hands"],
		]);
		expect(perkChoice(frankie)).toBeUndefined();
	});

	it("works out how someone performs from trait, perks and gear", () => {
		// Frankie: Quick Hands and gloves would be a quarter of a second, but nothing is that fast.
		expect(statsOf(frankie).pickupSeconds).toBe(0.5);
		expect(statsOf(frankie).sight).toBe(NORMAL_STATS.sight - 2);
		expect(statsOf(lou).pickupSeconds).toBe(0.75);
		expect(statsOf(lou, "radio").pickupSeconds).toBe(1);
		lou.perks.push("quick-recovery", "sharp-parry");
		expect(statsOf(lou).heavyMissSeconds).toBeCloseTo(0.6, 5);
		expect(statsOf(lou).parrySeconds).toBeCloseTo(0.25, 5);
		expect(statsOf({ ...lou, perks: ["safe-hands"], specialty: "driver" }).liftSeconds).toBe(0.5);
		const watcher: Recruit = { ...lou, specialty: "lookout", perks: ["wide-watch", "good-memory"] };
		expect(statsOf(watcher, "radio").markSeconds).toBe(7);
		expect(statsOf(watcher).markRange).toBe(40);
		expect(statsOf({ ...lou, specialty: "fixer", perks: [] }).shutterSeconds).toBe(2);
	});

	it("trains a rookie once, passing on the first investment", () => {
		state.areas["market square"] = true;
		give(900, 3);
		build(state, "gym", pay);
		frankie.level = 4;
		frankie.invested = 2;
		expect(assign(state, frankie.id, "training")).toBeUndefined();
		expect(assign(state, lou.id, "training")).toBeUndefined();
		applyOutcome(state, job(), rng);
		expect(lou.level).toBe(2);
		expect(lou.invested).toBe(1);
		expect(lou.mentorName).toBe(frankie.name);
		expect(rateOf(lou)).toBe(35);
		expect(assign(state, lou.id, "training")).toBeDefined();
	});

	it("keeps two in the field, however many are sent", () => {
		settle();
		const rookie = state.recruits[2];
		assign(state, rookie.id, "field");
		expect(assignedTo(state, "field").size()).toBe(2);
		expect(rookie.assignment).toBe("field");
	});

	it("retires only the healthy and unassigned, without a grave", () => {
		expect(retire(state, lou.id, 5)).toContain("reserve");
		assign(state, lou.id, "reserve");
		expect(retire(state, lou.id, 5)).toBeUndefined();
		expect(state.alumni.size()).toBe(1);
		expect(state.graves.size()).toBe(0);
	});
});

describe("Six hours to bring them back", () => {
	beforeEach(reset);

	it("works at 5:59:59 and fails at exactly 6:00:00", () => {
		give(1200);
		frankie.invested = 2;
		fall(state, frankie.id, 1000);
		expect(deadlineOf(frankie)).toBe(1000 + SIX_HOURS);
		expect(revive(state, frankie.id, pay, 1000 + SIX_HOURS - 1)).toBeUndefined();
		expect(state.cash).toBe(600);
		expect(frankie.injury).toBe(2);
		expect(frankie.invested).toBe(2);
		fall(state, lou.id, 1000);
		expect(revive(state, lou.id, pay, 1000 + SIX_HOURS)).toBe("It's too late");
		expect(state.cash).toBe(600);
		expect(state.graves.size()).toBe(1);
	});

	it("charges once for a double tap, and nothing when short of money", () => {
		give(599);
		fall(state, frankie.id, 0);
		expect(revive(state, frankie.id, pay, 1)).toContain("$600");
		expect(frankie.fellAt).toBe(0);
		give(1200);
		expect(revive(state, frankie.id, pay, 1)).toBeUndefined();
		expect(revive(state, frankie.id, pay, 1)).toBe("They're already back");
		expect(state.cash).toBe(600);
	});

	it("keeps their seat until the deadline, then opens it with one memorial", () => {
		fall(state, frankie.id, 0);
		fall(state, lou.id, 100);
		expire(state, SIX_HOURS - 1);
		expect(state.recruits.size()).toBe(2);
		expect(expire(state, SIX_HOURS).size()).toBe(1);
		expect(expire(state, SIX_HOURS).size()).toBe(0);
		expect(state.recruits.size()).toBe(1);
		expect(state.graves[0].name).toBe(frankie.name);
		expect(findRecruit(state, lou.id)).toBeDefined();
	});

	it("earns nothing and cannot be sent anywhere while fallen", () => {
		assign(state, frankie.id, "pool hall");
		fall(state, frankie.id, 0);
		expect(staffedBusinesses(state).size()).toBe(0);
		expect(assign(state, frankie.id, "field")).toContain("fallen");
	});
});
