import { jobLocks } from "shared/jobs/unlocks";
import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily, plainFace } from "../people";
import { startProject } from "shared/family/projects";
import { TRAITS } from "shared/family/crewTraits";
import { FamilyState, Recruit, TraitId } from "shared/family/familyTypes";
import { fall, hire, HIRE_COST, INVESTMENTS, invest, Pay, REVIVE_SECONDS } from "shared/family/familyRules";
import {
	conditionOf,
	countdown,
	expectedIncome,
	firstPromotion,
	HIGH_RISK_LABEL,
	initials,
	JOBS_PER_MARK,
	jobsToRepay,
	listNames,
	markText,
	retireLosses,
	reviveSecondsLeft,
	seatSummary,
	traitEffects,
	tryMove,
	waitingPromotions,
	whyNot,
} from "shared/family/familyText";

const RICH = { cash: 100_000, crates: 100 };
const POOR = { cash: 0, crates: 0 };
let state: FamilyState;
let frankie: Recruit;
let lou: Recruit;

function reset(): void {
	state = knownFamily("Kings", 0);
	[frankie, lou] = state.recruits;
}

function add(): Recruit {
	state.candidates = [plainFace({ name: "Dom Hale", specialty: "lookout", trait: "cautious", look: 2 })];
	state.hiredFromGroup = false;
	hire(state, 0, () => true, 0);
	return state.recruits[state.recruits.size() - 1];
}

describe("family text: words", () => {
	it("counts down in hours, minutes and seconds", () => {
		expect(countdown(REVIVE_SECONDS)).toBe("6h 00m 00s");
		expect(countdown(3 * 3600 + 4 * 60 + 9)).toBe("3h 04m 09s");
		expect(countdown(249)).toBe("4m 09s");
		expect(countdown(8.2)).toBe("9s");
		expect(countdown(-5)).toBe("0s");
	});

	it("names people by first name", () => {
		expect(listNames([])).toBe("");
		expect(listNames(["Frankie Marino"])).toBe("Frankie");
		expect(listNames(["Frankie Marino", "Lou Kowal"])).toBe("Frankie and Lou");
		expect(listNames(["Frankie Marino", "Lou Kowal", "Dom Hale"])).toBe("Frankie, Lou and Dom");
		expect(initials("Frankie Marino")).toBe("FM");
	});

	it("splits every trait into what it gives and what it costs", () => {
		for (const [id] of pairs(TRAITS)) {
			const [good, bad] = traitEffects(id as TraitId) as ReadonlyArray<string | undefined>;
			expect(good!.size() > 0).toBe(true);
			expect(bad === undefined).toBe(id === "steady");
			if (bad !== undefined) expect(bad.sub(1, 1)).toBe(bad.sub(1, 1).upper());
		}
	});

	it("previews the first promotion of each specialty", () => {
		expect(firstPromotion("driver")[0].title).toBe("Second call");
		expect(firstPromotion("fixer")[1].title).toBe("Reinforced shutter");
	});

	it("puts the real revival time on the high-risk label", () => {
		expect(HIGH_RISK_LABEL).toBe("High Risk · 6 hours to revive");
	});
});

describe("family text: roster and money", () => {
	beforeEach(reset);

	it("counts the living, the fallen and the open seats", () => {
		expect(seatSummary(state)).toBe("2 living · 4 open");
		fall(state, frankie.id, 100);
		expect(seatSummary(state)).toBe("1 living · 1 awaiting revival · 4 open");
		expect(reviveSecondsLeft(frankie, 160)).toBe(REVIVE_SECONDS - 60);
		expect(reviveSecondsLeft(frankie, 100 + REVIVE_SECONDS * 2)).toBe(0);
		expect(reviveSecondsLeft(lou, 160)).toBe(undefined);
	});

	it("says what someone is doing", () => {
		expect(conditionOf(lou)).toBe("Field");
		lou.injury = 2;
		expect(conditionOf(lou)).toBe("Hurt · misses 2");
	});

	it("works out how many two-minute jobs repay an investment", () => {
		expect(INVESTMENTS.map((_, tier) => jobsToRepay(tier))).toEqual([10, 12, 15]);
	});

	it("adds up what the managers will bring in", () => {
		expect(expectedIncome(state, 2)).toBe(0);
		lou.assignment = "pool hall";
		expect(expectedIncome(state, 2)).toBe(20);
		expect(expectedIncome(state, 4)).toBe(40);
	});

	it("shows progress towards a manager's mark", () => {
		expect(JOBS_PER_MARK).toBe(3);
		lou.managed = 2;
		expect(markText(lou)).toBe("1 more paid job in charge of a business to reach level 2");
		lou.level = 7;
		expect(markText(lou)).toBe("Already at the highest level");
	});

	it("lists what a retirement gives up", () => {
		expect(retireLosses(lou)).toEqual(["Associate, level 1", "$20 per two minutes as a manager"]);
		lou.level = 2;
		lou.perks = ["quick-recovery"];
		lou.invested = 2;
		expect(retireLosses(lou)).toEqual([
			"Soldier, level 2",
			"1 perk",
			"Equipment and training, $100",
			"Regular clients, $180",
			"$50 per two minutes as a manager",
		]);
	});

	it("only offers promotions to people who are here to take them", () => {
		frankie.level = 2;
		expect(waitingPromotions(state)).toEqual([frankie]);
		fall(state, frankie.id, 0);
		expect(waitingPromotions(state).size()).toBe(0);
	});
});

describe("family text: why not", () => {
	beforeEach(reset);

	it("explains where someone cannot go", () => {
		expect(tryMove(state, lou.id, "garage").blocked).toBe("Finish the garage door first");
		expect(tryMove(state, lou.id, "training").blocked).toBe("Finish the training ring first");
		lou.injury = 1;
		expect(tryMove(state, lou.id, "guard").blocked).toBe("Lou Kowal is still recovering");
		expect(tryMove(state, lou.id, "reserve").blocked).toBe(undefined);
	});

	it("says who makes room, and changes nothing", () => {
		const dom = add();
		dom.assignment = "guard";
		const move = tryMove(state, dom.id, "field");
		expect(move.blocked).toBe(undefined);
		expect(move.replaces).toBe("Frankie Marino");
		expect(frankie.assignment).toBe("field");
		expect(dom.assignment).toBe("guard");
		expect(tryMove(state, lou.id, "guard").replaces).toBe(undefined);
	});

	it("tries a decision without making it", () => {
		const buyIn = (copy: FamilyState, pay: Pay) => invest(copy, lou.id, pay);
		expect(whyNot(state, POOR, buyIn)).toBe("You need $100");
		expect(whyNot(state, RICH, buyIn)).toBe(undefined);
		expect(lou.invested).toBe(0);
		expect(whyNot(state, RICH, (copy, pay) => startProject(copy, "gym", pay))).toBe("Take Market Square first");
		state.areas["market square"] = true;
		expect(whyNot(state, RICH, (copy, pay) => startProject(copy, "gym", pay))).toBe(undefined);
		expect(state.built.gym === undefined).toBe(true);
	});

	it("keeps the reason a face cannot be hired", () => {
		const first = (copy: FamilyState, pay: Pay) => hire(copy, 0, pay, 0);
		state.candidates = [plainFace({ name: "Vera Lund", specialty: "fixer", trait: "steady", look: 4 })];
		state.freeHires = 1;
		expect(whyNot(state, POOR, first)).toBe(undefined);
		state.freeHires = 0;
		expect(whyNot(state, POOR, first)).toBe(`You need $${HIRE_COST}`);
		while (state.recruits.size() < 6) add();
		state.candidates = [plainFace({ name: "Vera Lund", specialty: "fixer", trait: "steady", look: 4 })];
		expect(whyNot(state, RICH, first)).toBe("Every seat is taken");
		expect(state.candidates.size()).toBe(1);
	});

	it("keeps Last Pickup for a later round", () => {
		expect(jobLocks(state, "payroll").size()).toBe(0);
		lou.level = 7;
		state.rescueLesson = true;
		expect(jobLocks(state, "pickup")).toEqual(["Opens in a later round"]);
	});
});
