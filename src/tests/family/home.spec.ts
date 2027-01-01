import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily, plainFace } from "../people";
import { AREAS, expire, fall, hire, revive, REVIVE_SECONDS } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { bondLine, bondOf, closenessOf, pairIdea } from "shared/family/home/bonds";
import {
	farewellFor,
	finishFarewell,
	speakerFor,
	stonesInOrder,
	togglePath,
	waitingFarewell,
} from "shared/family/home/farewell";
import { garageNameOf, isReady, needsOf, settleGoal, wallOf } from "shared/family/home/goals";
import { whoIsAbout } from "shared/family/home/spots";
import { answerTo, hasDecision, talkTo } from "shared/family/home/talk";
import { feelingOf } from "shared/family/home/trust";
import { applyOutcome, lineupOf, Outcome } from "shared/family/operations";
import { STORIES } from "shared/family/people/stories";
import { Rng } from "shared/rng";

let state: FamilyState;
let frankie: Recruit;
let lou: Recruit;
let count = 0;

function reset(): void {
	state = knownFamily("Kings", 0);
	[frankie, lou] = state.recruits;
	state.opened = true;
}

function work(over: Partial<Outcome> = {}): void {
	count += 1;
	const outcome: Outcome = {
		id: `job ${count}`,
		title: "Payroll Run",
		progress: "paid",
		job: "payroll",
		lineup: lineupOf(state, "field"),
		minutes: 2,
		pay: { cash: 300, crates: 1 },
		hurt: [],
		rescuers: [],
		now: count,
		...over,
	};
	applyOutcome(state, outcome, new Rng(count * 13 + 1));
}

describe("What people remember", () => {
	beforeEach(reset);

	it("names the one who did the carrying, once, however often a result arrives", () => {
		const once: Partial<Outcome> = {
			id: "same",
			rescues: [{ by: frankie.id, who: lou.id }],
			rescuers: [frankie.id],
			hurt: [{ id: lou.id, misses: 1 }],
		};
		for (let i = 0; i < 3; i++) work(once);
		const about = (recruit: Recruit, text: string) => recruit.memories.filter((each) => each.text === text).size();
		expect(about(frankie, "Carried Lou Kowal out of Payroll Run")).toBe(1);
		expect(about(lou, "Carried out of Payroll Run by Frankie Marino")).toBe(1);
		expect(lou.trust.carriedFrom).toBeUndefined();
		expect(bondOf(state, frankie.id, lou.id)!.saves[tostring(frankie.id)]).toBe(1);
		expect(bondLine(state, lou, frankie)!.find("I owe them one", 1, true)[0]).toBeDefined();
		expect(bondLine(state, frankie, lou)!.find("I went back for Lou", 1, true)[0]).toBeDefined();
	});

	it("thanks the Boss only when the Boss did it", () => {
		work({ rescues: [{ by: 0, who: lou.id }] });
		expect(lou.trust.carriedFrom).toBe("Payroll Run");
		expect(feelingOf(lou)).toBe("Remembers that you came back for them at Payroll Run");
	});

	it("keeps a true rescue from a job that was lost, without a win", () => {
		work({ progress: "none", rescues: [{ by: lou.id, who: frankie.id }] });
		expect(bondOf(state, frankie.id, lou.id)!.saves[tostring(lou.id)]).toBe(1);
		expect(frankie.deeds.won).toBe(0);
		expect(frankie.memories.some((each) => each.kind === "job")).toBe(false);
	});

	it("never crowds out the day somebody was carried home", () => {
		work({ rescues: [{ by: 0, who: lou.id }] });
		for (let i = 0; i < 30; i++) work();
		expect(lou.memories.size()).toBeLessThan(13);
		expect(lou.memories.some((each) => each.kind === "carried")).toBe(true);
		expect(lou.memories[0].kind).toBe("hired");
	});
});

describe("Two people", () => {
	beforeEach(reset);

	it("start as old friends when they came together, and as strangers otherwise", () => {
		expect(closenessOf(bondOf(state, frankie.id, lou.id))).toBe("partners");
		state.candidates = [plainFace({ name: "Vera Lund", specialty: "fixer", story: "radio repair" })];
		state.freeHires = 1;
		hire(state, 0, () => true, 0);
		const vera = state.recruits[2];
		expect(closenessOf(bondOf(state, frankie.id, vera.id))).toBe("strangers");
		vera.assignment = "field";
		lou.assignment = "reserve";
		work();
		expect(closenessOf(bondOf(state, frankie.id, vera.id))).toBe("acquainted");
		frankie.assignment = "field";
		work({ job: "tuesday" });
		expect(closenessOf(bondOf(state, frankie.id, vera.id))).toBe("partners");
	});

	it("stop arguing after a job that went well, and never argue about it again", () => {
		bondOf(state, frankie.id, lou.id)!.quarrel = "Something small.";
		expect(talkTo(state, lou, new Rng(1))!.about).toBe("quarrel");
		work();
		const bond = bondOf(state, frankie.id, lou.id)!;
		expect(bond.quarrel).toBeUndefined();
		for (let i = 0; i < 40; i++) work();
		expect(bond.quarrel).toBeUndefined();
	});

	it("are only suggested together when both could go", () => {
		expect(pairIdea(state)).toBeUndefined();
		lou.assignment = "reserve";
		expect(pairIdea(state)?.map((each) => each.name)).toEqual(["Frankie Marino", "Lou Kowal"]);
		lou.injury = 1;
		expect(pairIdea(state)).toBeUndefined();
	});
});

describe("Goals", () => {
	beforeEach(reset);

	it("count what was already true, and ask the Boss once", () => {
		(lou as { story: string }).story = "night repairs";
		expect(needsOf(state, lou).map((need) => need.done)).toEqual([false, false]);
		state.built.garage = true;
		lou.assignment = "garage";
		work();
		expect(isReady(state, lou)).toBe(true);
		expect(hasDecision(state, lou)).toBe(true);
		const talk = talkTo(state, lou, new Rng(1))!;
		expect(talk.about).toBe("goal");
		expect(talk.answers.size()).toBe(3);
		const [cash, crates] = [state.cash, state.crates];
		expect(answerTo(state, lou, "goal", 0, 9)).toBeDefined();
		expect([state.cash, state.crates]).toEqual([cash, crates]);
		expect(state.marks.size()).toBe(1);
		expect(garageNameOf(state)).toBe("KOWAL'S");
		expect(answerTo(state, lou, "goal", 1, 10)).toBeUndefined();
		expect(state.marks.size()).toBe(1);
		expect(hasDecision(state, lou)).toBe(false);
	});

	it("can be reached by everyone, whatever their story", () => {
		for (const { id } of STORIES) {
			reset();
			(lou as { story: string }).story = id;
			lou.level = 4;
			for (const area of AREAS) state.areas[area] = true;
			state.built.garage = true;
			lou.deeds = { contracts: ["a", "b", "c"], shifts: 1, garageShifts: 1, won: 1, taught: frankie.id };
			expect(isReady(state, lou)).toBe(true);
			expect(settleGoal(state, lou, 2, 5)).toBeDefined();
			expect(lou.goalDone).toBe(5);
		}
	});

	it("wait while somebody is hurt or fallen", () => {
		lou.deeds.contracts = ["a", "b", "c"];
		(lou as { story: string }).story = "wedding piano";
		expect(hasDecision(state, lou)).toBe(true);
		lou.injury = 1;
		expect(hasDecision(state, lou)).toBe(false);
		lou.injury = 0;
		lou.fellAt = 1;
		expect(hasDecision(state, lou)).toBe(false);
		expect(talkTo(state, lou, new Rng(1))).toBeUndefined();
	});
});

describe("Being left behind", () => {
	beforeEach(reset);

	it("is talked about by whoever saw it, and by the one who comes back", () => {
		fall(state, lou.id, 100);
		work({ abandoned: [lou.id] });
		expect(frankie.trust.concern?.mine).toBe(false);
		expect(talkTo(state, frankie, new Rng(1))!.about).toBe("concern");
		expect(answerTo(state, frankie, "concern", 2, 1)).toBeDefined();
		// Space leaves it open.
		expect(talkTo(state, frankie, new Rng(1))!.about).toBe("concern");
		expect(answerTo(state, frankie, "concern", 0, 1)).toBeDefined();
		expect(frankie.trust.concern?.answer).toBe("listen");
		work({ lineup: { crew: [frankie.id], managers: [] } });
		expect(frankie.trust.concern?.closed).toBe(true);
		revive(state, lou.id, () => true, 200);
		expect(lou.trust.concern?.mine).toBe(true);
		expect(lou.trust.broughtBack).toBe(true);
	});

	it("is never held against a retreat", () => {
		work({ progress: "none", hurt: [{ id: lou.id, misses: 2 }] });
		expect(lou.trust.concern).toBeUndefined();
		expect(frankie.trust.concern).toBeUndefined();
	});
});

describe("At the pool hall", () => {
	beforeEach(reset);

	it("has a place for the off duty and the hurt, and nobody who is away or fallen", () => {
		expect(whoIsAbout(state).size()).toBe(0);
		frankie.assignment = "reserve";
		lou.assignment = "reserve";
		lou.injury = 1;
		const about = whoIsAbout(state);
		expect(about.map(({ recruit }) => recruit.name)).toEqual(["Lou Kowal", "Frankie Marino"]);
		expect(about[0].at?.seated).toBe(true);
		// Whoever is free decides for themselves where to be.
		expect(about[1].at).toBeUndefined();
		lou.fellAt = 5;
		expect(whoIsAbout(state).map(({ recruit }) => recruit.name)).toEqual(["Frankie Marino"]);
	});

	it("says something new on each visit", () => {
		const said = new Array<string>();
		const rng = new Rng(4);
		for (let i = 0; i < 5; i++) said.push(talkTo(state, frankie, rng)!.line);
		expect(new Set(said).size()).toBe(5);
	});
});

describe("Saying goodbye", () => {
	beforeEach(reset);

	it("comes from somebody close, once, and leaves a keepsake", () => {
		work({ rescues: [{ by: lou.id, who: frankie.id }] });
		lou.fellAt = 0;
		expire(state, REVIVE_SECONDS + 1);
		const grave = waitingFarewell(state)!;
		expect(grave.name).toBe("Lou Kowal");
		expect(speakerFor(state, grave)?.name).toBe("Frankie Marino");
		expect(farewellFor(state, grave).line.find("came back for me", 1, true)[0]).toBeDefined();
		finishFarewell(state, grave, 1);
		expect(waitingFarewell(state)).toBeUndefined();
		expect(state.graves[0].keepsake).toBe("a stack of old scorecards");
		expect(frankie.memories.some((each) => each.text === "Spoke at Lou Kowal's farewell")).toBe(true);
	});

	it("is led by the Boss when nobody close is left", () => {
		frankie.fellAt = 0;
		lou.fellAt = 0;
		expire(state, REVIVE_SECONDS + 1);
		expect(farewellFor(state, state.graves[0]).name).toBe("You");
	});

	it("lets the Boss choose the stones along the path", () => {
		lou.fellAt = 0;
		frankie.fellAt = 0;
		expire(state, REVIVE_SECONDS + 1);
		const [first] = state.graves;
		expect(stonesInOrder(state.graves)[0].id === first.id).toBe(false);
		expect(togglePath(state, first.id)).toBeUndefined();
		expect(stonesInOrder(state.graves)[0].id).toBe(first.id);
		expect(state.graves.size()).toBe(2);
	});
});

describe("The signed receipt", () => {
	beforeEach(reset);

	it("is framed after the first clear of Paid in Full, and only once", () => {
		expect(wallOf(state).size()).toBe(0);
		work({ job: "paid in full" });
		work({ job: "paid in full" });
		expect(
			wallOf(state)
				.filter((each) => each.text === "PAID IN FULL")
				.size(),
		).toBe(1);
	});
});

describe("What hangs in the hall", () => {
	beforeEach(reset);

	it("hangs where the Boss wanted it", () => {
		const mark = { by: 1, name: "Sam", goal: "reunion", text: "a reunion photo", at: 1 } as const;
		state.marks.push({ ...mark, choice: "By the pool tables" }, { ...mark, choice: "Over the counter" });
		expect(wallOf(state).map(({ where }) => where)).toEqual(["tables", "counter"]);
	});

	it("remembers a job by the way it was done, and only once", () => {
		work({ job: "payroll", aftermath: { deed: "kept" } });
		expect(wallOf(state).size()).toBe(1);
		const [hook] = wallOf(state);
		work({ job: "payroll", aftermath: { deed: "shared" } });
		expect(wallOf(state).size()).toBe(1);
		expect(wallOf(state)[0].text === hook.text).toBe(false);
	});
});
