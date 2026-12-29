import { describe, expect, it } from "../framework";
import { build, knownFamily } from "../people";
import { perkChoice } from "shared/family/crewTraits";
import { assign, choosePerk, fall, hire, invest } from "shared/family/familyRules";
import { nextStep } from "shared/family/guidance";
import { board, jobLocks } from "shared/jobs/unlocks";
import { applyOutcome, lineupOf } from "shared/family/operations";
import { Treasury } from "shared/raid/raidRules";
import { Rng } from "shared/rng";

describe("Guidance", () => {
	it("walks a new Boss from the first job to the last stand", () => {
		const state = knownFamily("Kings", 0);
		const treasury = new Treasury(state);
		const pay = (cost: { cash: number; crates: number }) => treasury.spend(cost);
		expect(nextStep(state)).toContain("Payroll Run");
		applyOutcome(
			state,
			{
				id: "first",
				title: "Payroll Run",
				progress: "paid",
				job: "payroll",
				lineup: lineupOf(state, "field"),
				minutes: 2,
				pay: { cash: 300, crates: 1 },
				hurt: [],
				rescuers: [],
				now: 0,
			},
			new Rng(1),
		);
		expect(nextStep(state)).toContain("Choose a perk");
		for (const each of state.recruits) {
			const choice = perkChoice(each);
			if (choice !== undefined) choosePerk(state, each.id, choice[0].id);
		}
		expect(nextStep(state)).toContain("two people");
		hire(state, 0, pay, 0);
		expect(nextStep(state)).toContain("one more");
		hire(state, 0, pay, 0);
		expect(nextStep(state)).toContain("in charge of the pool hall");
		assign(state, state.recruits[2].id, "pool hall");
		expect(nextStep(state)).toContain("$100");
		invest(state, state.recruits[2].id, pay);
		expect(nextStep(state)).toContain("Take Garage Row");
		state.areas["garage row"] = true;
		expect(nextStep(state)).toContain("Start on the garage door");
		build(state, "garage", pay);
		// New calls come before the next area, but nobody has to take them.
		for (const job of board()) {
			if (jobLocks(state, job).size() > 0) continue;
			if (state.cleared[job] !== true) expect(nextStep(state)).toContain("on the phone");
			state.cleared[job] = true;
		}
		expect(nextStep(state)).toContain("Market Square");
		state.areas["market square"] = true;
		expect(nextStep(state)).toContain("Freight Yard");
		state.areas["freight yard"] = true;
		expect(nextStep(state)).toContain("last stand");
		state.areas["viaduct crossing"] = true;
		expect(nextStep(state)).toContain("guards");
	});

	it("puts someone who can still be saved above everything else", () => {
		const state = knownFamily("Kings", 0);
		fall(state, 1, 0);
		expect(nextStep(state)).toContain("Earn $600");
		state.cash = 600;
		expect(nextStep(state)).toContain("still bring");
	});
});
