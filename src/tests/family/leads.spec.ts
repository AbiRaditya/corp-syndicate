import { describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { assign, fall, REVIVE_COST } from "shared/family/familyRules";
import { leadsOf, streetOf, streetsOf } from "shared/family/leads";
import { coverText, previewMove, seatsAt } from "shared/family/moves";

describe("Leads", () => {
	it("starts a new family at the phone", () => {
		const { main, other } = leadsOf(knownFamily("Kings", 0));
		expect(main.id).toBe("job");
		expect(main.about).toBe("payroll");
		expect(other).toBeUndefined();
	});

	it("puts somebody who can still be saved above everything else", () => {
		const state = knownFamily("Kings", 0);
		state.opened = true;
		const [frankie] = state.recruits;
		fall(state, frankie.id, 0);
		state.cash = REVIVE_COST;
		expect(leadsOf(state).main.about).toBe(frankie.id);
		expect(leadsOf(state).main.urgent).toBe(true);
		// Short of money, the way to help is to earn it.
		state.cash = REVIVE_COST - 100;
		expect(leadsOf(state).main.screen).toBe("jobs");
		expect(leadsOf(state).main.action).toContain("$100");
	});

	it("offers the street first and the phone as the other choice", () => {
		const state = knownFamily("Kings", 0);
		state.opened = true;
		expect(leadsOf(state).main.about).toBe("garage row");
		expect(leadsOf(state).other?.screen).toBe("jobs");
		// After Garage Row there are two streets to choose from.
		state.areas["garage row"] = true;
		const { main, other } = leadsOf(state);
		expect(main.about).toBe("market square");
		expect(other?.about).toBe("freight yard");
	});

	it("says how every street stands", () => {
		const state = knownFamily("Kings", 0);
		expect(streetsOf(state).size()).toBe(5);
		expect(streetOf(state, "pool hall").phase).toBe("owned");
		expect(streetOf(state, "garage row").phase).toBe("locked");
		expect(streetOf(state, "garage row").lock).toContain("Payroll Run");
		state.opened = true;
		expect(streetOf(state, "garage row").phase).toBe("prepare");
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
