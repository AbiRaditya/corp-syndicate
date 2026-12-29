import { beforeEach, describe, expect, it } from "../framework";
import { build, knownFamily } from "../people";
import { discover, returnFavor, Target } from "shared/campaign/chapters";
import { leadsFor, pinGoal } from "shared/campaign/next";
import { goalOn, PATH_LIST } from "shared/campaign/paths";
import { choosePerk, fall, hire } from "shared/family/familyRules";
import { perkChoice } from "shared/family/crewTraits";
import { FamilyState } from "shared/family/familyTypes";
import { nextStep } from "shared/family/guidance";
import { reviveWarning } from "shared/family/safety";
import { matchRivals } from "shared/raid/raidRules";

let state: FamilyState;
const free = () => true;

/** Past the first job, with both founders in. */
function settle(): void {
	state.opened = true;
	state.cleared["payroll"] = true;
	state.freeHires = 0;
}

function finishChapter(area: Target): void {
	state.areas[area] = true;
}

function owned(): void {
	settle();
	for (const area of ["garage row", "market square", "freight yard", "viaduct crossing"] as const)
		finishChapter(area);
}

describe("The next step", () => {
	beforeEach(() => {
		state = knownFamily("Kings", 0);
	});

	it("starts with the first job, then the two founders", () => {
		const first = leadsFor(state);
		expect(first.main.request).toEqual({ kind: "job", job: "payroll" });
		expect(first.other).toBeUndefined();
		state.opened = true;
		state.freeHires = 2;
		expect(leadsFor(state).main.title).toBe("Choose two founders");
		state.freeHires = 1;
		expect(leadsFor(state).main.page).toBe("hire");
		expect(nextStep(state)).toBe("One more founder: they want in, and they join for free");
	});

	it("follows a chapter from one scene to the next", () => {
		settle();
		expect(leadsFor(state).main.title).toBe("Scout the shift");
		expect(leadsFor(state).main.request).toEqual({ kind: "chapter", area: "garage row" });
		expect(leadsFor(state).other!.title).toBe("Tow Yard Trouble");
		discover(state, "garage row", "scout");
		expect(leadsFor(state).main.title).toBe("Last Car Out");
		returnFavor(state, "garage row", undefined);
		discover(state, "garage row", "disrupt");
		// The fight needs a plan first, so the button only opens it.
		expect(leadsFor(state).main.title).toBe("Face Bruno");
		expect(leadsFor(state).main.request).toBeUndefined();
	});

	it("shows both ways at the fork, and keeps to the one that was pinned", () => {
		settle();
		finishChapter("garage row");
		const fork = leadsFor(state);
		expect([fork.main.area, fork.other!.area]).toEqual(["market square", "freight yard"]);
		expect(pinGoal(state, "viaduct crossing")).toBe("Take Market Square first");
		expect(pinGoal(state, "freight yard")).toBeUndefined();
		expect(leadsFor(state).main.area).toBe("freight yard");
		expect(leadsFor(state).other!.area).toBe("market square");
		// A pin to something finished gives way.
		finishChapter("freight yard");
		expect(leadsFor(state).main.area).toBe("market square");
		finishChapter("market square");
		expect(leadsFor(state).main.area).toBe("viaduct crossing");
		expect(leadsFor(state).other!.request!.kind).toBe("practice");
	});

	it("puts somebody who can still be saved before everything else", () => {
		owned();
		state.cash = 500;
		const [frankie, lou] = state.recruits;
		fall(state, lou.id, 100);
		fall(state, frankie.id, 200);
		const { main, other } = leadsFor(state);
		expect(main.title).toBe(`Bring ${lou.name} back`);
		expect(main.text).toBe("You have $500 of $1,200 for all 2. $700 to go");
		expect(other!.request).toEqual({ kind: "job", job: "payroll" });
	});

	it("offers a promotion beside the main lead, and never insists", () => {
		settle();
		state.recruits[0].level = 2;
		expect(leadsFor(state).main.area).toBe("garage row");
		expect(leadsFor(state).other!.action).toBe("Choose a perk");
		choosePerk(state, state.recruits[0].id, perkChoice(state.recruits[0])![0].id);
		expect(leadsFor(state).other!.page).toBe("jobs");
	});

	it("goes on after the last stand, with practice first and a path to choose", () => {
		owned();
		expect(leadsFor(state).main.title).toBe("Raid your own block");
		state.practicedHome = true;
		for (const path of PATH_LIST) {
			state.pinned = undefined;
			expect(pinGoal(state, path)).toBeUndefined();
			expect(leadsFor(state).main).toEqual(goalOn(state, path));
		}
		expect(pinGoal(state, "neighborhood")).toBeUndefined();
		expect(state.pinned).toBeUndefined();
	});

	it("finds the next building, then the switchboard", () => {
		owned();
		expect(goalOn(state, "neighborhood").title).toBe("Start: Garage: roll-up door");
		for (const what of ["garage", "clinic", "gym", "warehouse", "lookout"] as const) build(state, what, free);
		for (let i = 0; i < 3; i++) build(state, "pool hall", free);
		state.metNell = true;
		expect(goalOn(state, "neighborhood").title).toBe("Rosa's tool library");
		for (const each of ["tool library", "ringside", "dock watch"] as const) state.works.agreements[each] = true;
		expect(goalOn(state, "neighborhood").title).toBe("Connect the switchboard");
		state.works.line = "ringside";
		expect(goalOn(state, "neighborhood").page).toBe("jobs");
	});

	it("always has something, even for a family with nobody left to send", () => {
		settle();
		state.cash = 0;
		for (const each of state.recruits) each.injury = 2;
		expect(leadsFor(state).main.action !== "").toBe(true);
		state.candidates = [];
		hire(state, 0, free, 0);
		expect(leadsFor(state).main.area).toBe("garage row");
	});
});

describe("Money for a revival", () => {
	beforeEach(() => {
		state = knownFamily("Kings", 0);
	});

	it("is only worth a warning once somebody can really die", () => {
		state.cash = 100;
		expect(reviveWarning(state, 100)).toBeUndefined();
		owned();
		state.cash = 650;
		expect(reviveWarning(state, 100)).toBe(
			"You'd have $550 left, $50 short of the $600 it takes to revive someone",
		);
		expect(reviveWarning(state, 50)).toBeUndefined();
		expect(reviveWarning(state, 0)).toBeUndefined();
		expect(state.cash).toBe(650);
	});

	it("counts everybody who is waiting", () => {
		for (const each of state.recruits) fall(state, each.id, 0);
		state.cash = 1300;
		expect(reviveWarning(state, 200)).toBe("You'd have $1,100 left, $100 short of the $1,200 your fallen need");
	});
});

describe("Rivals within reach", () => {
	it("always include one the family can pay for, when there is one", () => {
		const rivals = [30, 31, 32, 38].map((strength, i) => ({ strength, soloFee: i === 3 ? 100 : 3000 }));
		expect(matchRivals(30, rivals, false, 5000).map((each) => each.strength)).toEqual([30, 31, 32]);
		expect(matchRivals(30, rivals, false, 500).map((each) => each.strength)).toEqual([30, 31, 38]);
		expect(matchRivals(30, rivals, false, 50).map((each) => each.strength)).toEqual([30, 31, 32]);
	});
});
