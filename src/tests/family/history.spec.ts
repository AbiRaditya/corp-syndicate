import { describe, expect, it } from "../framework";
import { NORMAL_STATS, statsOf } from "shared/family/crewTraits";
import { newFamily } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { applyOutcome, Outcome, Progress } from "shared/family/operations";
import {
	equipHabit,
	Heavy,
	hideScars,
	historyOf,
	limitWarning,
	Proof,
	visibleScars,
} from "shared/family/people/history";
import { Rng } from "shared/rng";

function family(): { state: FamilyState; inez: Recruit } {
	const state = newFamily("Test", 0, new Rng(5));
	const inez = state.recruits[0];
	return { state, inez };
}
interface Evening {
	readonly heavy?: ReadonlyArray<Heavy>;
	readonly proofs?: ReadonlyArray<Proof>;
	readonly progress?: Progress;
}
function play(state: FamilyState, id: string, { heavy, proofs, progress = "paid" }: Evening) {
	const outcome: Outcome = {
		id,
		title: "Payroll Run",
		progress,
		lineup: { crew: state.recruits.map((each) => each.id), managers: [] },
		minutes: 5,
		pay: { cash: 300, crates: 1 },
		hurt: (heavy ?? []).map((each) => ({ id: each.id, misses: 2 })),
		rescuers: [],
		heavy,
		proofs,
		now: 100,
	};
	return applyOutcome(state, outcome, new Rng(1));
}

describe("Lasting injuries", () => {
	it("leave a scar first, then one limit, and after that only memories", () => {
		const { state, inez } = family();
		const heavy = [{ id: inez.id, doing: "carrying" as const }];
		const before = statsOf(inez);
		play(state, "one", { heavy });
		expect(historyOf(inez).scars.size()).toBe(1);
		expect(historyOf(inez).limit).toBeUndefined();
		// A scar alone costs nothing.
		expect(statsOf(inez).pickupSeconds).toBe(before.pickupSeconds);
		play(state, "two", { heavy });
		expect(historyOf(inez).limit!.kind).toBe("wrist");
		play(state, "three", { heavy: [{ id: inez.id, doing: "sprinting" }] });
		expect(historyOf(inez).limit!.kind).toBe("wrist");
		expect(historyOf(inez).scars.size()).toBe(3);
		expect(statsOf(inez).sprint).toBe(before.sprint);
	});

	it("say what changes, with the real numbers", () => {
		const { state } = family();
		const inez: Recruit = { ...state.recruits[0], trait: "steady" };
		state.recruits[0] = inez;
		const heavy = [{ id: inez.id, doing: "carrying" as const }];
		play(state, "one", { heavy });
		const report = play(state, "two", { heavy })!;
		expect(report.lines.some((line) => line.text.find("0.90 seconds instead of 0.75")[0] !== undefined)).toBe(true);
	});

	it("depend on what they were doing, and come on top of every minimum", () => {
		for (const [doing, kind] of [
			["carrying", "wrist"],
			["sprinting", "knee"],
			["other", "shoulder"],
		] as const) {
			const { state, inez } = family();
			const fresh = statsOf(inez);
			play(state, "one", { heavy: [{ id: inez.id, doing }] });
			play(state, "two", { heavy: [{ id: inez.id, doing }] });
			const now = statsOf(inez);
			expect(historyOf(inez).limit!.kind).toBe(kind);
			expect(now.pickupSeconds - fresh.pickupSeconds).toBeCloseTo(kind === "wrist" ? 0.15 : 0, 5);
			expect(fresh.sprint - now.sprint).toBeCloseTo(kind === "knee" ? 0.5 : 0, 5);
			expect(fresh.reloadSooner - now.reloadSooner).toBeCloseTo(kind === "shoulder" ? 0.15 : 0, 5);
			// Never what they can carry, how fast they load, lift or fight, or how well they aim.
			for (const key of [
				"carrySpeed",
				"allySpeed",
				"loadSeconds",
				"liftSeconds",
				"stepStuds",
				"strength",
				"aimDegrees",
				"health",
			] as const)
				expect(now[key]).toBe(fresh[key]);
		}
	});

	it("count once for each evening, also when a result arrives twice", () => {
		const { state, inez } = family();
		const heavy = [
			{ id: inez.id, doing: "other" as const },
			{ id: inez.id, doing: "carrying" as const },
		];
		play(state, "one", { heavy });
		expect(historyOf(inez).scars.size()).toBe(1);
		expect(play(state, "one", { heavy })).toBeUndefined();
		expect(historyOf(inez).scars.size()).toBe(1);
	});

	it("never come from something that was lost, or only a small raid for practice", () => {
		const { state, inez } = family();
		const heavy = [{ id: inez.id, doing: "other" as const }];
		play(state, "one", { heavy, progress: "none" });
		play(state, "two", { heavy, progress: "npc raid" });
		expect(historyOf(inez).scars.size()).toBe(0);
	});

	it("are announced beforehand, once the next one could stay", () => {
		const { state, inez } = family();
		expect(limitWarning(inez)).toBeUndefined();
		const heavy = [{ id: inez.id, doing: "other" as const }];
		play(state, "one", { heavy });
		expect(limitWarning(inez)).toBeDefined();
		play(state, "two", { heavy });
		expect(limitWarning(inez)).toBeUndefined();
	});

	it("can be hidden, which changes nothing else", () => {
		const { state, inez } = family();
		const heavy = [{ id: inez.id, doing: "carrying" as const }];
		play(state, "one", { heavy });
		play(state, "two", { heavy });
		const slow = statsOf(inez).pickupSeconds;
		expect(visibleScars(inez)).toBe(2);
		hideScars(inez, true);
		expect(visibleScars(inez)).toBe(0);
		expect(statsOf(inez).pickupSeconds).toBe(slow);
	});
});

describe("Habits", () => {
	it("take the same thing on two different evenings", () => {
		const { state, inez } = family();
		const proofs = [
			{ id: inez.id, habit: "watch" as const, partner: "Lou" },
			{ id: inez.id, habit: "watch" as const, partner: "Lou" },
		];
		play(state, "one", { proofs });
		expect(historyOf(inez).first.watch!.text).toContain("Lou");
		expect(historyOf(inez).learned.watch).toBeUndefined();
		play(state, "two", { proofs });
		expect(historyOf(inez).learned.watch).toBeDefined();
	});

	it("are the Boss's choice, one at a time, and only once learned", () => {
		const { state, inez } = family();
		expect(equipHabit(inez, "courier")).toBeDefined();
		const proofs = [
			{ id: inez.id, habit: "courier" as const },
			{ id: inez.id, habit: "responder" as const, partner: "Lou" },
		];
		play(state, "one", { proofs });
		play(state, "two", { proofs });
		// Nobody chooses for them.
		expect(statsOf(inez).nature!.habit).toBeUndefined();
		expect(equipHabit(inez, "courier")).toBeUndefined();
		expect(statsOf(inez).nature!.habit).toBe("courier");
		expect(equipHabit(inez, "responder")).toBeUndefined();
		expect(statsOf(inez).nature!.habit).toBe("responder");
		equipHabit(inez, undefined);
		expect(statsOf(inez).nature!.habit).toBeUndefined();
	});

	it("change no number at all", () => {
		const { state, inez } = family();
		const proofs = [{ id: inez.id, habit: "courier" as const }];
		play(state, "one", { proofs });
		play(state, "two", { proofs });
		const before = statsOf(inez);
		equipHabit(inez, "courier");
		const after = statsOf(inez);
		for (const [key] of pairs(NORMAL_STATS))
			if (key !== "nature" && key !== "manner") expect(after[key]).toBe(before[key]);
	});
});

describe("Families from before", () => {
	it("start without scars, and nothing is guessed from the past", () => {
		const { state, inez } = family();
		inez.injury = 2;
		inez.jobs = 40;
		expect(inez.history).toBeUndefined();
		expect(visibleScars(inez)).toBe(0);
		expect(historyOf(inez).scars.size()).toBe(0);
		play(state, "one", {});
		expect(inez.history).toBeUndefined();
	});
});
