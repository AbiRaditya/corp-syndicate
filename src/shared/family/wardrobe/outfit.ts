/** What someone has on, how it is drawn at first, and the rules for changing it. */

import { FamilyState, Recruit } from "shared/family/familyTypes";
import {
	BeardId,
	BEARDS,
	CLOTH,
	GLASSES,
	GlassesId,
	HAIR,
	HAIR_COLORS,
	HairId,
	HatId,
	HATS,
	JacketId,
	JACKETS,
	NeckId,
	NECKWEAR,
	Piece,
	ShoeId,
	SHOES,
	Swatch,
	WRIST,
	WristId,
} from "shared/family/wardrobe/items";
import { Rng } from "shared/rng";

function findRecruit(state: FamilyState, id: number): Recruit | undefined {
	return state.recruits.find((each) => each.id === id);
}

export interface Outfit {
	readonly hair: HairId;
	readonly hairColor: string;
	readonly beard: BeardId;
	readonly jacket: JacketId;
	readonly jacketColor: string;
	readonly shirtColor: string;
	readonly trousersColor: string;
	readonly shoes: ShoeId;
	readonly shoesColor: string;
	readonly hat: HatId;
	readonly hatColor: string;
	readonly glasses: GlassesId;
	readonly neck: NeckId;
	readonly neckColor: string;
	readonly wrist: WristId;
}
export type OutfitPart = keyof Outfit;

/** Home is for the hall, field for work, and strip for the evening out. */
export type Slot = "home" | "field" | "strip";
export const SLOTS_OF_LOOKS: ReadonlyArray<{ readonly id: Slot; readonly title: string; readonly text: string }> = [
	{ id: "home", title: "Home", text: "At the pool hall and in the neighborhood" },
	{ id: "field", title: "Field", text: "On jobs, takeovers and defense" },
	{ id: "strip", title: "Strip", text: "Beside your car, and in portraits" },
];

/** The clothes they came in, and three looks that start out the same. */
export interface Wardrobe {
	readonly original: Outfit;
	home: Outfit;
	field: Outfit;
	strip: Outfit;
}

/** Every choice, by the part of the outfit it changes. */
export const CHOICES: Record<OutfitPart, ReadonlyArray<Piece | Swatch>> = {
	hair: HAIR,
	hairColor: HAIR_COLORS,
	beard: BEARDS,
	jacket: JACKETS,
	jacketColor: CLOTH,
	shirtColor: CLOTH,
	trousersColor: CLOTH,
	shoes: SHOES,
	shoesColor: CLOTH,
	hat: HATS,
	hatColor: CLOTH,
	glasses: GLASSES,
	neck: NECKWEAR,
	neckColor: CLOTH,
	wrist: WRIST,
};
export const PARTS: ReadonlyArray<OutfitPart> = [
	"hair",
	"hairColor",
	"beard",
	"jacket",
	"jacketColor",
	"shirtColor",
	"trousersColor",
	"shoes",
	"shoesColor",
	"hat",
	"hatColor",
	"glasses",
	"neck",
	"neckColor",
	"wrist",
];

function pickId(list: ReadonlyArray<Piece | Swatch>, rng: Rng): string {
	return list[rng.nextInteger(0, list.size() - 1)].id;
}

/** Mostly nothing, now and then something: not everyone wears a hat. */
function sometimes(list: ReadonlyArray<Piece | Swatch>, chance: number, rng: Rng): string {
	if (rng.nextNumber() >= chance) return list[0].id;
	return list[rng.nextInteger(1, list.size() - 1)].id;
}

/** Colors that sit well together, from the shirt out. */
const SHIRTS = ["ivory", "ash", "sand", "rose", "denim", "mustard", "slate"];
const TROUSERS = ["coal", "slate", "navy", "umber", "camel", "denim", "forest"];
const SHOE_COLORS = ["coal", "umber", "rust"];

export function drawOutfit(age: number, rng: Rng): Outfit {
	const from = (list: ReadonlyArray<string>) => list[rng.nextInteger(0, list.size() - 1)];
	const grey = age >= 52 && rng.nextNumber() < 0.7;
	const jacket = pickId(JACKETS, rng) as JacketId;
	const shirtColor = from(SHIRTS);
	let jacketColor = pickId(CLOTH, rng);
	while (jacketColor === shirtColor) jacketColor = pickId(CLOTH, rng);
	const dressy = jacket === "suit" || jacket === "waistcoat";
	const hat = sometimes(HATS, 0.28, rng) as HatId;
	const shoes = (dressy ? "loafers" : pickId(SHOES, rng)) as ShoeId;
	return {
		hair: pickId(HAIR, rng) as HairId,
		hairColor: grey
			? from(["silver", "white"])
			: pickId(
					HAIR_COLORS.filter((_, index) => index < 6),
					rng,
				),
		beard: sometimes(BEARDS, 0.34, rng) as BeardId,
		jacket,
		jacketColor,
		shirtColor,
		trousersColor: from(TROUSERS),
		shoes,
		// Nobody keeps a pair of white work boots white.
		shoesColor: from(shoes === "trainers" ? [...SHOE_COLORS, "ivory", "ash"] : SHOE_COLORS),
		hat,
		hatColor: pickId(CLOTH, rng),
		glasses: sometimes(GLASSES, 0.24, rng) as GlassesId,
		neck: (dressy ? from(["tie", "bow tie", "none"]) : sometimes(NECKWEAR, 0.25, rng)) as NeckId,
		neckColor: pickId(CLOTH, rng),
		wrist: sometimes(WRIST, 0.4, rng) as WristId,
	};
}

export function newWardrobe(original: Outfit): Wardrobe {
	return { original, home: original, field: original, strip: original };
}

/** Rebuild an outfit from whatever a client sent, or nothing when any of it is not in the wardrobe. */
export function parseOutfit(value: unknown): Outfit | undefined {
	if (!typeIs(value, "table")) return undefined;
	const ask = value as Record<string, unknown>;
	const out: Record<string, string> = {};
	for (const part of PARTS) {
		const known = CHOICES[part].find((each) => each.id === ask[part]);
		if (known === undefined) return undefined;
		out[part] = known.id;
	}
	return out as unknown as Outfit;
}

export function sameOutfit(a: Outfit, b: Outfit): boolean {
	return PARTS.every((part) => a[part] === b[part]);
}

/** A new idea for everything that is not locked. */
export function shuffleOutfit(outfit: Outfit, locked: ReadonlySet<OutfitPart>, rng: Rng): Outfit {
	const fresh = drawOutfit(30, rng);
	const out: Record<string, string> = {};
	for (const part of PARTS) out[part] = locked.has(part) ? outfit[part] : fresh[part];
	return out as unknown as Outfit;
}

export function swatch(list: ReadonlyArray<Swatch>, id: string): Swatch {
	return list.find((each) => each.id === id) ?? list[0];
}

// ── Decisions ──────────────────────────────────────────────────────────────

export function saveLook(state: FamilyState, id: number, slot: Slot, value: unknown): string | undefined {
	const recruit = findRecruit(state, id);
	if (recruit === undefined) return "They're not in the family";
	// Nobody dresses someone who may never come back.
	if (recruit.fellAt !== undefined) return "Not while they're waiting to come back";
	const outfit = parseOutfit(value);
	if (outfit === undefined) return "That isn't in the wardrobe";
	recruit.wardrobe[slot] = outfit;
	return undefined;
}

/** Put the family's two colors on some people, in one of their looks. Everything else stays theirs. */
export function wearFamilyColors(
	state: FamilyState,
	ids: ReadonlyArray<number>,
	slot: Slot,
	main: string,
	accent: string,
): string | undefined {
	if (![main, accent].every((id) => CLOTH.some((each) => each.id === id))) return "That isn't in the wardrobe";
	const people = ids.mapFiltered((id) => findRecruit(state, id)).filter((each) => each.fellAt === undefined);
	if (people.size() === 0) return "Choose who wears them first";
	for (const each of people) {
		each.wardrobe[slot] = { ...each.wardrobe[slot], jacketColor: main, neckColor: accent, hatColor: accent };
	}
	return undefined;
}

/** The same velvet suit for everyone chosen, on the Strip and in pictures. Their other looks stay as they were. */
export function suitUp(state: FamilyState, ids: ReadonlyArray<number>, color: string): string | undefined {
	if (!CLOTH.some((each) => each.id === color)) return "That isn't in the wardrobe";
	const people = ids.mapFiltered((id) => findRecruit(state, id)).filter((each) => each.fellAt === undefined);
	if (people.size() === 0) return "Choose who wears them first";
	for (const each of people) {
		each.wardrobe.strip = { ...each.wardrobe.strip, jacket: "suit", jacketColor: color, shoes: "loafers" };
	}
	return undefined;
}

/** What someone wears when they are pictured or parked on the Strip. */
export function portraitLook(recruit: Recruit): Outfit {
	return recruit.wardrobe.strip;
}

/** The cloth closest to one of the family's own colors. */
export function clothFor(houseColor: string): string {
	const close: Record<string, string> = { gold: "mustard", copper: "rust" };
	const id = close[houseColor] ?? houseColor;
	return CLOTH.some((each) => each.id === id) ? id : "coal";
}
