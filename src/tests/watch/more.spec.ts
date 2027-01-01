import { describe, expect, it } from "../framework";
import { BELOW, NICO, VINCE } from "shared/jobs/cross";
import { DOCK, FOREMAN, GATEKEEPER, INSIDE } from "shared/jobs/payroll";
import { HALE, TOW_MEN } from "shared/jobs/tow";
import { withArmedChief, withMoreGuards } from "shared/watch/more";
import { GuardPlan } from "shared/watch/plan";

const PLACES: ReadonlyArray<ReadonlyArray<GuardPlan>> = [
	[GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK],
	[HALE, ...TOW_MEN],
	[NICO, VINCE, ...BELOW],
];

describe("Two more people on watch", () => {
	it("walk a round of every place the other way, and nobody else changes", () => {
		for (const guards of PLACES) {
			const all = withMoreGuards({ guards }).guards;
			const more = all.filter((_, index) => index >= guards.size());
			expect(all.filter((_, index) => index < guards.size())).toEqual(guards);
			expect(more.size()).toBe(2);
			for (const each of more) {
				const like = guards.find((known) => known.round.includes(each.round[0]))!;
				expect(each.round[0]).toBe(like.round[like.round.size() - 1]);
				expect(each.harmless === true).toBe(false);
			}
		}
	});

	it("are two even where only one person walks a round", () => {
		const all = withMoreGuards({ guards: [NICO, VINCE] }).guards;
		expect(all.size()).toBe(4);
		expect(all[2].round[0] === all[3].round[0]).toBe(false);
	});

	it("leave the gun to whoever runs the place", () => {
		for (const guards of PLACES) {
			const before = guards.filter((each) => each.chief === true).size();
			const armed = withArmedChief(withMoreGuards({ guards })).guards.filter((each) => each.chief === true);
			expect(armed.size()).toBe(before);
		}
	});

	it("have names of their own", () => {
		for (const guards of PLACES) {
			const names = withMoreGuards({ guards }).guards.map((each) => each.name);
			expect(new Set(names).size()).toBe(names.size());
		}
	});
});
