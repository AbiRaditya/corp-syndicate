import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { rankOf, retire } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { statsOf } from "shared/family/crewTraits";
import {
	CHOICES,
	clothFor,
	drawOutfit,
	levelFor,
	modernize,
	Outfit,
	OutfitPart,
	parseOutfit,
	PARTS,
	sameOutfit,
	saveLook,
	shuffleOutfit,
	wearFamilyColors,
} from "shared/family/wardrobe/outfit";
import { bringUpToDate } from "shared/family/saves";
import { CAPO, FACES, SOLDIER, VETERAN } from "shared/family/wardrobe/items";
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

describe("The move to 1950", () => {
	const OLD = {
		hair: "afro",
		hairColor: "black",
		beard: "goatee",
		jacket: "denim",
		jacketColor: "denim",
		shirtColor: "ivory",
		trousersColor: "coal",
		shoes: "trainers",
		shoesColor: "ivory",
		hat: "beanie",
		hatColor: "navy",
		glasses: "round",
		neck: "chain",
		neckColor: "mustard",
		wrist: "watch",
	};

	it("turns an old outfit into the nearest thing", () => {
		const now = modernize(OLD);
		expect(parseOutfit(now)).toEqual(now);
		expect([now.jacket, now.shoes, now.hair, now.beard, now.neck]).toEqual([
			"leather",
			"loafers",
			"curls",
			"pencil",
			"neckerchief",
		]);
		expect([now.hat, now.glasses, now.jacketColor, now.bandColor]).toEqual(["beanie", "round", "denim", "mustard"]);
		expect(modernize(now)).toEqual(now);
	});

	it("gives everybody in an older save a face for good, the same one every time", () => {
		const face = () => {
			const save = knownFamily("Kings", 0);
			for (const each of save.recruits) {
				each.face = undefined;
				(each.wardrobe as unknown as Record<string, unknown>).home = OLD;
			}
			save.version = 3;
			bringUpToDate(save);
			expect(save.recruits[0].wardrobe.home.jacket).toBe("leather");
			expect(save.founders[0].face).toBe(save.recruits[0].face);
			return save.recruits.map((each) => each.face!);
		};
		const first = face();
		expect(first.every((id) => FACES.some((each) => each.id === id))).toBe(true);
		expect(face()).toEqual(first);
	});
});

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

	it("keeps a few pieces for those who earned them, and lets nobody skip the line", () => {
		const coat: Outfit = { ...lou.wardrobe.home, jacket: "draped" };
		lou.level = CAPO - 1;
		expect(saveLook(state, lou.id, "home", coat)).toBe("They haven't earned that yet");
		lou.level = CAPO;
		expect(saveLook(state, lou.id, "home", coat)).toBeUndefined();
		// Once it is theirs, nobody takes it off them.
		lou.level = 1;
		expect(saveLook(state, lou.id, "home", { ...coat, hat: "fedora" })).toBeUndefined();
		for (const part of PARTS)
			for (const { id } of CHOICES[part])
				expect([1, SOLDIER, VETERAN, CAPO].includes(levelFor(part, id))).toBe(true);
		expect([rankOf(SOLDIER), rankOf(VETERAN), rankOf(CAPO)]).toEqual(["Soldier", "Veteran", "Capo"]);
		expect([rankOf(SOLDIER - 1), rankOf(VETERAN - 1), rankOf(CAPO - 1)]).toEqual([
			"Associate",
			"Soldier",
			"Veteran",
		]);
	});

	it("dresses newcomers in nothing they have not earned, and to match who they are", () => {
		const rng = new Rng(5);
		for (let i = 0; i < 80; i++) {
			const face = FACES[i % FACES.size()];
			const outfit = drawOutfit(rng.nextInteger(21, 66), rng, { face: face.id, specialty: "driver" });
			for (const part of PARTS) expect(levelFor(part, outfit[part])).toBe(1);
			if (face.goes === "she") expect(outfit.beard).toBe("none");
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
		expect([lou.wardrobe.field.neckColor, lou.wardrobe.field.bandColor]).toEqual(["navy", "mustard"]);
		expect(lou.wardrobe.field.jacketColor).toBe(before.jacketColor);
		expect(lou.wardrobe.home.neckColor).toBe(lou.wardrobe.original.neckColor);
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
