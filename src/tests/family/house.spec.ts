import { describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { familyCard } from "shared/family/card";
import { familyTitle, HOUSE_COLORS, HOUSE_NAMES, parseHouse, setHouse, signsOf } from "shared/family/house";
import { matchRivals } from "shared/raid/raidRules";

describe("Naming the family", () => {
	it("only takes names and colors from the lists", () => {
		const state = knownFamily("Kings", 0);
		expect(familyTitle(state)).toBe("Kings");
		expect(setHouse(state, { name: "Something rude", main: "gold", accent: "navy" })).toBeDefined();
		expect(setHouse(state, { name: "Marlowe", main: "gold", accent: "gold" })).toBe("Pick two different colors");
		expect(state.house).toBeUndefined();
		expect(setHouse(state, { name: "Marlowe", main: "gold", accent: "navy" })).toBeUndefined();
		expect(familyTitle(state)).toBe("The Marlowe family");
		expect(familyCard(1, "Player", state).house).toBe("The Marlowe family");
		expect(parseHouse("Marlowe")).toBeUndefined();
	});

	it("has no name or color twice", () => {
		expect(new Set(HOUSE_NAMES).size()).toBe(HOUSE_NAMES.size());
		expect(new Set(HOUSE_COLORS.map((each) => each.id)).size()).toBe(HOUSE_COLORS.size());
	});

	it("goes on the shop at 3 reputation and on the roof at 25", () => {
		const state = knownFamily("Kings", 0);
		const at = (reputation: number) => {
			state.reputation = reputation;
			const { shop, rooftop } = signsOf(state);
			return [shop, rooftop];
		};
		expect([at(2), at(3), at(24), at(25)]).toEqual([
			[false, false],
			[true, false],
			[true, false],
			[true, true],
		]);
		expect(signsOf(state).text).toBe("KINGS");
	});
});

describe("Finding a fair rival", () => {
	const rival = (strength: number, revenge = false) => ({ strength, revenge });
	it("looks within 10 points first, then within 20, and no farther", () => {
		expect(matchRivals(30, [rival(38), rival(45), rival(70)]).map((each) => each.strength)).toEqual([38]);
		expect(matchRivals(30, [rival(45), rival(70)]).map((each) => each.strength)).toEqual([45]);
		expect(matchRivals(30, [rival(70)])).toEqual([]);
	});
	it("always shows a family that is owed revenge, and everyone among friends", () => {
		expect(matchRivals(30, [rival(38), rival(70, true)]).size()).toBe(2);
		expect(matchRivals(30, [rival(70)], true).size()).toBe(1);
	});
});
