import { describe, expect, it } from "../framework";
import { newFamily } from "shared/family/familyRules";
import { Rng } from "shared/rng";
import { errandsOf, MOST_ERRANDS } from "shared/ui/errands";

describe("errands", () => {
	it("is never more than a glance, whatever there is to do", () => {
		const state = newFamily("Marlowe", 0, new Rng(3));
		state.opened = true;
		const errands = errandsOf(state);
		expect(errands.size() > 0 && errands.size() <= MOST_ERRANDS).toBe(true);
		for (const { title } of errands) expect(title.size() <= 24).toBe(true);
	});

	it("puts whoever is running out of time first", () => {
		const state = newFamily("Marlowe", 0, new Rng(3));
		state.opened = true;
		const [first] = state.recruits;
		if (first === undefined) return;
		first.fellAt = 100;
		expect(errandsOf(state)[0].page).toBe("person");
		expect(errandsOf(state)[0].since).toBe(100);
	});
});
