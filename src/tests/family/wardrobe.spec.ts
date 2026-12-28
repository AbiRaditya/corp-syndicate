import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { retire } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { statsOf } from "shared/family/crewTraits";
import {
	CHOICES,
	clothFor,
	drawOutfit,
	Outfit,
	OutfitPart,
	parseOutfit,
	PARTS,
	sameOutfit,
	saveLook,
	shuffleOutfit,
	wearFamilyColors,
} from "shared/family/wardrobe/outfit";
import { HOUSE_COLORS } from "shared/family/house";
import { Rng } from "shared/rng";

let state: FamilyState;
let lou: Recruit;
let other: Outfit;

function reset(): void {
	state = knownFamily("Kings", 0);
	lou = state.recruits[1];
	other = shuffleOutfit(lou.wardrobe.home, new Set<OutfitPart>(), new Rng(99));
}

describe("The wardrobe", () => {
	beforeEach(reset);

	it("draws whole outfits, and not the same one for everybody", () => {
		const rng = new Rng(17);
		const seen = new Set<string>();
		for (let i = 0; i < 60; i++) {
			const outfit = drawOutfit(rng.nextInteger(21, 66), rng);
			expect(parseOutfit(outfit)).toEqual(outfit);
			expect(outfit.jacketColor === outfit.shirtColor).toBe(false);
			seen.add(PARTS.map((part) => outfit[part]).join(","));
		}
		expect(seen.size()).toBe(60);
	});

	it("has a choice for every part, each with its own id", () => {
		for (const part of PARTS) {
			const ids = CHOICES[part].map((each) => each.id);
			expect(ids.size()).toBeGreaterThan(2);
			expect(new Set(ids).size()).toBe(ids.size());
		}
	});

	it("takes nothing that is not on the shelves", () => {
		expect(parseOutfit({ ...other, hat: "crown" })).toBeUndefined();
		expect(parseOutfit(undefined)).toBeUndefined();
		expect(saveLook(state, lou.id, "home", { ...other, hair: 5 })).toBe("That isn't in the wardrobe");
	});

	it("changes one look of one person and nothing else", () => {
		const [field, first] = [lou.wardrobe.field, state.recruits[0].wardrobe.home];
		expect(saveLook(state, lou.id, "home", other)).toBeUndefined();
		expect(sameOutfit(lou.wardrobe.home, other)).toBe(true);
		expect(lou.wardrobe.field).toEqual(field);
		expect(state.recruits[0].wardrobe.home).toEqual(first);
		expect(sameOutfit(lou.wardrobe.original, field)).toBe(true);
	});

	it("keeps locked pieces when shuffling", () => {
		const locked = new Set<OutfitPart>(["hair", "hairColor", "hat"]);
		for (let seed = 1; seed < 12; seed++) {
			const idea = shuffleOutfit(other, locked, new Rng(seed * 31));
			for (const part of locked) expect(idea[part]).toBe(other[part]);
		}
	});

	it("never changes what anybody can do", () => {
		const before = statsOf(lou);
		saveLook(state, lou.id, "field", other);
		expect(statsOf(lou)).toEqual(before);
	});

	it("waits while someone may still be brought back", () => {
		lou.fellAt = 0;
		expect(saveLook(state, lou.id, "home", other)).toBeDefined();
		expect(wearFamilyColors(state, [lou.id], "home", "navy", "mustard")).toBe("Choose who wears them first");
	});

	it("puts the family's colors only on the people and the look that were chosen", () => {
		const before = state.recruits[0].wardrobe.field;
		expect(wearFamilyColors(state, [lou.id], "field", "navy", "mustard")).toBeUndefined();
		expect([lou.wardrobe.field.jacketColor, lou.wardrobe.field.neckColor]).toEqual(["navy", "mustard"]);
		expect(lou.wardrobe.home.jacketColor).toBe(lou.wardrobe.original.jacketColor);
		expect(state.recruits[0].wardrobe.field).toEqual(before);
		for (const { id } of HOUSE_COLORS)
			expect(CHOICES.jacketColor.some((each) => each.id === clothFor(id))).toBe(true);
	});

	it("keeps an old photograph, and the last look of someone who leaves", () => {
		const photo = state.founders[1].outfit;
		saveLook(state, lou.id, "strip", other);
		expect(state.founders[1].outfit).toEqual(photo);
		lou.assignment = "reserve";
		retire(state, lou.id, 5);
		expect(state.alumni[0].outfit).toEqual(other);
	});
});
