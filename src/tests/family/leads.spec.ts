import { describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { assign, fall } from "shared/family/familyRules";
import { leadsOf, streetOf, streetsOf } from "shared/family/leads";
import { coverText, previewMove, seatsAt } from "shared/family/moves";

describe("Leads", () => {
	it("puts somebody who can still be saved above everything else", () => {
		const state = knownFamily("Kings", 0);
		state.opened = true;
		const [frankie] = state.recruits;
		fall(state, frankie.id, 0);
		const { main } = leadsOf(state);
		expect(main.urgent).toBe(true);
		expect(main.screen).toBe("person");
		expect(main.about).toBe(frankie.id);
	});

	it("goes on with the story, and to the planning table once it is time", () => {
		const state = knownFamily("Kings", 0);
		state.opened = true;
		expect(leadsOf(state).main.request?.kind).toBe("chapter");
		state.chapters["garage row"] = { step: "prepare", tactic: "bell" };
		const { main } = leadsOf(state);
		expect(main.request).toBeUndefined();
		expect(main.screen).toBe("plan");
		expect(main.about).toBe("garage row");
		const street = streetOf(state, "garage row");
		expect(street.tactics?.size()).toBe(2);
		expect(street.tactic).toBe("bell");
	});

	it("says how every street stands", () => {
		const state = knownFamily("Kings", 0);
		expect(streetsOf(state).size()).toBe(5);
		expect(streetOf(state, "pool hall").phase).toBe("owned");
		expect(streetOf(state, "garage row").phase).toBe("locked");
		expect(streetOf(state, "garage row").lock).toContain("Payroll Run");
		state.opened = true;
		expect(streetOf(state, "garage row").phase).toBe("scout");
		expect(streetOf(state, "viaduct crossing").lock).toBe("Take Garage Row first");
	});
});

describe("Changing posts", () => {
	it("says what the family gives up before it happens", () => {
		const state = knownFamily("Kings", 0);
		const [frankie, lou] = state.recruits;
		expect(previewMove(state, frankie, "guard").givesUp).toBe("Only Lou comes along");
		assign(state, lou.id, "pool hall");
		expect(previewMove(state, lou, "field").givesUp).toContain("$20 less");
		expect(previewMove(state, frankie, "guard").givesUp).toBe("You go out alone");
		expect(previewMove(state, frankie, "pool hall").replaces).toBe("Lou goes to reserve");
		expect(previewMove(state, frankie, "garage").blocked).toBe("Finish the garage door first");
		assign(state, lou.id, "reserve");
		expect(previewMove(state, lou, "field").givesUp).toBeUndefined();
	});

	it("counts the seats and who keeps the block", () => {
		const state = knownFamily("Kings", 0);
		expect(seatsAt(state, "field")).toBe("2 of 2");
		expect(coverText(state)).toContain("Nobody");
		assign(state, state.recruits[0].id, "guard");
		expect(coverText(state)).toBe("Frankie keeps the block alone.");
	});
});
