import { describe, expect, it } from "../framework";
import { blankFamily } from "shared/family/familyRules";
import { applyOutcome, Outcome } from "shared/family/operations";
import { bringUpToDate } from "shared/family/saves";
import { FamilyState } from "shared/family/familyTypes";
import { mannerOf, QUIET } from "shared/jobs/deeds";
import { commit, rememberFailure, TWISTS } from "shared/jobs/rotation";
import { Rng } from "shared/rng";

const outcome = (id: string, more: Partial<Outcome>): Outcome => ({
	id,
	title: "Payroll Run",
	progress: "paid",
	job: "payroll",
	lineup: { crew: [], managers: [] },
	minutes: 2,
	pay: { cash: 300, crates: 1 },
	hurt: [],
	rescuers: [],
	now: 1,
	...more,
});

describe("what a job leaves behind", () => {
	it("keeps the last thing the Boss decided, and only when the job was done", () => {
		const state = blankFamily("Marlowe");
		applyOutcome(state, outcome("a", { aftermath: { deed: "shared" } }), new Rng(1));
		expect(state.deeds.payroll).toBe("shared");
		applyOutcome(state, outcome("b", { progress: "none", aftermath: { deed: "kept" } }), new Rng(1));
		expect(state.deeds.payroll).toBe("shared");
		applyOutcome(state, outcome("c", { aftermath: { deed: "kept" } }), new Rng(1));
		expect(state.deeds.payroll).toBe("kept");
	});

	it("is there in saves from before", () => {
		const old = blankFamily("Marlowe") as unknown as Record<string, unknown>;
		old.deeds = undefined;
		bringUpToDate(old as unknown as FamilyState);
		expect((old as unknown as FamilyState).deeds !== undefined).toBe(true);
	});

	it("has a word for how it was done", () => {
		expect(mannerOf(QUIET)).toBe("ghost");
		expect(mannerOf({ ...QUIET, noticed: 2 })).toBe("quiet");
		expect(mannerOf({ ...QUIET, loud: true })).toBe("loud");
		expect(mannerOf({ ...QUIET, loud: true, shots: 1 })).toBe("gunfire");
	});
});

describe("what goes wrong", () => {
	it("is something else every time, and starts with the first for everybody", () => {
		const state = blankFamily("Marlowe");
		const seen = new Array<number>();
		for (let i = 0; i < TWISTS + 1; i++) seen.push(commit(state, "payroll", "line", new Rng(i))!.twist!);
		expect(seen.join(" ")).toBe("0 1 2 0");
	});

	it("is the same again for somebody who tries again", () => {
		const state = blankFamily("Marlowe");
		commit(state, "payroll", "line", new Rng(1));
		const setup = commit(state, "payroll", "line", new Rng(2))!;
		rememberFailure(state, "payroll", setup);
		expect(commit(state, "payroll", "retry", new Rng(3))!.twist).toBe(setup.twist);
	});
});
