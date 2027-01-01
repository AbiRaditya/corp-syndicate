/** What someone has on, how it is drawn at first, and the rules for changing it. */

import { FamilyState, Recruit, Specialty } from "shared/family/familyTypes";
import {
	BeardId,
	BEARDS,
	CLOTH,
	EARS,
	EarsId,
	FACES,
	FaceKind,
	GLASSES,
	GlassesId,
	HAIR,
	HAIR_COLORS,
	HairId,
	HANDS,
	HandsId,
	HatId,
	HATS,
	JacketId,
	JACKETS,
	LAPEL,
	LapelId,
	LEGS,
	LegsId,
	NeckId,
	NECKWEAR,
	PatternId,
	PATTERNS,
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
	readonly pattern: PatternId;
	readonly shirtColor: string;
	readonly legs: LegsId;
	readonly trousersColor: string;
	readonly shoes: ShoeId;
	readonly shoesColor: string;
	readonly hat: HatId;
	readonly hatColor: string;
	readonly bandColor: string;
	readonly glasses: GlassesId;
	readonly neck: NeckId;
	readonly neckColor: string;
	readonly lapel: LapelId;
	readonly hands: HandsId;
	readonly ears: EarsId;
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
	pattern: PATTERNS,
	shirtColor: CLOTH,
	legs: LEGS,
	trousersColor: CLOTH,
	shoes: SHOES,
	shoesColor: CLOTH,
	hat: HATS,
	hatColor: CLOTH,
	bandColor: CLOTH,
	glasses: GLASSES,
	neck: NECKWEAR,
	neckColor: CLOTH,
	lapel: LAPEL,
	hands: HANDS,
	ears: EARS,
	wrist: WRIST,
};
export const PARTS: ReadonlyArray<OutfitPart> = [
	"hair",
	"hairColor",
	"beard",
	"jacket",
	"jacketColor",
	"pattern",
	"shirtColor",
	"legs",
	"trousersColor",
	"shoes",
	"shoesColor",
	"hat",
	"hatColor",
	"bandColor",
	"glasses",
	"neck",
	"neckColor",
	"lapel",
	"hands",
	"ears",
	"wrist",
];

// ── Drawing somebody new ───────────────────────────────────────────────────

/** What is known about a person before they get dressed. */
export interface Wearer {
	readonly specialty?: Specialty;
	/** The face they have, by id. */
	readonly face?: string;
}

export function faceKind(id: string | undefined): FaceKind {
	return FACES.find((each) => each.id === id) ?? FACES[0];
}

type Draw<T> = ReadonlyArray<T>;
/** How people in one line of work dress. Something named twice is twice as likely. */
interface Cut {
	readonly jackets: Draw<JacketId>;
	readonly hats: Draw<HatId>;
	readonly shoes: Draw<ShoeId>;
	readonly necks: Draw<NeckId>;
	readonly hands: Draw<HandsId>;
	/** Colors of the jacket. */
	readonly cloth: Draw<string>;
}
const CUTS: Record<Specialty, Cut> = {
	driver: {
		jackets: ["leather", "leather", "belted", "work"],
		hats: ["none", "cap", "flat cap", "none"],
		shoes: ["boots", "oxfords"],
		necks: ["none", "none", "scarf"],
		hands: ["gloves", "gloves", "none"],
		cloth: ["umber", "umber", "coal", "rust"],
	},
	enforcer: {
		jackets: ["none", "waistcoat", "suit", "leather"],
		hats: ["none", "flat cap", "none", "fedora"],
		shoes: ["boots", "oxfords"],
		necks: ["none", "tie"],
		hands: ["none"],
		cloth: ["coal", "slate", "umber", "navy"],
	},
	lookout: {
		jackets: ["work", "trench", "cardigan", "polo"],
		hats: ["beanie", "flat cap", "fedora", "none"],
		shoes: ["boots", "loafers", "oxfords"],
		necks: ["none", "scarf", "neckerchief"],
		hands: ["none", "gloves"],
		cloth: ["navy", "sand", "slate", "forest"],
	},
	fixer: {
		jackets: ["vest", "none", "work", "bowling"],
		hats: ["flat cap", "none", "beanie", "none"],
		shoes: ["boots", "boots", "loafers"],
		necks: ["none", "tie", "neckerchief"],
		hands: ["none"],
		cloth: ["forest", "denim", "rust", "teal", "mustard"],
	},
};
/** Somebody who has seen it all dresses up, whatever they do. */
const ELDERS: Cut = {
	jackets: ["suit", "waistcoat", "vest", "suit"],
	hats: ["fedora", "none", "flat cap"],
	shoes: ["oxfords", "oxfords", "two-tone"],
	necks: ["tie", "tie", "bow tie"],
	hands: ["none"],
	cloth: ["forest", "coal", "umber", "slate", "navy"],
};
const OLD = 52;

const HIS_HAIR: Draw<HairId> = ["quiff", "slick", "side part", "curls", "crew cut", "slick", "swept"];
const HIS_LATER_HAIR: Draw<HairId> = ["swept", "receding", "temples", "slick", "bald", "curls"];
const HER_HAIR: Draw<HairId> = ["rolled", "pin curls", "waves", "bangs", "bob", "bun", "curls"];
const SHIRTS: Draw<string> = ["ivory", "ivory", "ash", "sand", "denim"];
const TROUSERS: Draw<string> = ["coal", "slate", "umber", "navy", "coal"];
const SHOE_COLORS: Draw<string> = ["coal", "umber", "umber", "rust"];
const ACCENTS: Draw<string> = ["crimson", "navy", "forest", "mustard", "umber", "plum"];
/** With one of these, jacket and trousers are cut from the same cloth. */
const SUITS: ReadonlyArray<JacketId> = ["suit", "double", "three piece"];

export function drawOutfit(age: number, rng: Rng, who: Wearer = {}): Outfit {
	const from = <T extends defined>(list: Draw<T>): T => list[rng.nextInteger(0, list.size() - 1)];
	const chance = (share: number) => rng.nextNumber() < share;
	const cuts = [CUTS.driver, CUTS.enforcer, CUTS.lookout, CUTS.fixer];
	const cut = age >= OLD ? ELDERS : who.specialty !== undefined ? CUTS[who.specialty] : from(cuts);
	const she = who.face !== undefined ? faceKind(who.face).goes === "she" : chance(0.4);
	const grey = age >= OLD && chance(0.75);
	const jacket = from(cut.jackets);
	const jacketColor = from(cut.cloth);
	const matching = SUITS.includes(jacket);
	const shirts = SHIRTS.filter((each) => each !== jacketColor);
	const neck = matching ? from<NeckId>(["tie", "tie", "bow tie"]) : from(cut.necks);
	const hair = she ? from(HER_HAIR) : from(age >= 45 ? HIS_LATER_HAIR : HIS_HAIR);
	const hat = from(cut.hats);
	return {
		hair,
		hairColor: grey
			? from(["silver", "white", "silver"])
			: from(HAIR_COLORS.filter((_, index) => index < (she ? 6 : 5))).id,
		beard: she
			? "none"
			: from<BeardId>(["none", "none", "stubble", "pencil", age >= 40 ? "mustache" : "none", "none"]),
		jacket,
		jacketColor,
		pattern: matching ? from<PatternId>(["plain", "pin", "chalk", "check", "herring"]) : "plain",
		shirtColor: from(shirts),
		legs: she
			? from<LegsId>(["wide", "wide", "skirt", "pleated", "trousers"])
			: from<LegsId>(["turn-ups", "trousers"]),
		trousersColor: matching ? jacketColor : from(TROUSERS),
		shoes: she ? from<ShoeId>(["heels", "loafers", "oxfords"]) : from(cut.shoes),
		shoesColor: from(SHOE_COLORS),
		// A newsboy cap over victory rolls helps nobody.
		hat: she && hat !== "none" && chance(0.5) ? from<HatId>(["headscarf", "pillbox", "cap"]) : hat,
		hatColor: matching ? jacketColor : from(["coal", "umber", "slate", "navy"]),
		bandColor: from(ACCENTS),
		glasses: chance(age >= OLD ? 0.4 : 0.14)
			? from<GlassesId>(["round", "square", she ? "cat eye" : "round"])
			: "none",
		neck,
		neckColor: from(ACCENTS),
		lapel: matching ? from<LapelId>(["square", "none", "flower"]) : "none",
		hands: from(cut.hands),
		ears: she ? from<EarsId>(["pearls", "gold", "none"]) : "none",
		wrist: chance(0.35) ? "watch" : "none",
	};
}

/** What the clothes of the first version turn into. Anything that is not here kept its name. */
const NOW: Partial<Record<OutfitPart, Record<string, string>>> = {
	hair: {
		fringe: "quiff",
		sleek: "slick",
		fade: "crew cut",
		"short curls": "curls",
		afro: "curls",
		"middle part": "side part",
		ponytail: "waves",
		"top knot": "bun",
		surfer: "waves",
		dreads: "curls",
		braids: "pin curls",
		updo: "bun",
	},
	beard: { goatee: "pencil" },
	jacket: { denim: "leather" },
	shoes: { trainers: "loafers" },
	neck: { chain: "neckerchief" },
};
/** What the first version had no choice in yet. */
const ADDED = { pattern: "plain", legs: "trousers", lapel: "none", hands: "none", ears: "none" };

/** An outfit from an older save, with the nearest thing for whatever is out of fashion. */
export function modernize(old: object): Outfit {
	const worn = old as Record<string, string | undefined>;
	const out: Record<string, string> = {};
	for (const part of PARTS) {
		const before = worn[part] ?? (part === "bandColor" ? worn.neckColor : (ADDED as Record<string, string>)[part]);
		const id = before !== undefined ? (NOW[part]?.[before] ?? before) : undefined;
		out[part] = CHOICES[part].some((each) => each.id === id) ? id! : CHOICES[part][0].id;
	}
	return out as unknown as Outfit;
}

/** The best suit in the city, for the one it belongs to. */
export const BOSS_SUIT: Outfit = {
	hair: "slick",
	hairColor: "black",
	beard: "none",
	jacket: "three piece",
	jacketColor: "navy",
	pattern: "pin",
	shirtColor: "ivory",
	legs: "turn-ups",
	trousersColor: "navy",
	shoes: "oxfords",
	shoesColor: "coal",
	hat: "none",
	hatColor: "umber",
	bandColor: "coal",
	glasses: "none",
	neck: "tie",
	neckColor: "crimson",
	lapel: "square",
	hands: "none",
	ears: "none",
	wrist: "watch",
};

/** Nobody tells the Boss what they have not earned. */
export function saveBossLook(state: FamilyState, value: unknown): string | undefined {
	const outfit = parseOutfit(value);
	if (outfit === undefined) return "That isn't in the wardrobe";
	state.bossLook = outfit;
	return undefined;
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
export function shuffleOutfit(
	outfit: Outfit,
	locked: ReadonlySet<OutfitPart>,
	rng: Rng,
	who: Wearer = {},
	age = 30,
): Outfit {
	const fresh = drawOutfit(age, rng, who);
	const out: Record<string, string> = {};
	for (const part of PARTS) out[part] = locked.has(part) ? outfit[part] : fresh[part];
	return out as unknown as Outfit;
}

export function swatch(list: ReadonlyArray<Swatch>, id: string): Swatch {
	return list.find((each) => each.id === id) ?? list[0];
}

/** From which level somebody may put this on. */
export function levelFor(part: OutfitPart, id: string): number {
	const piece = CHOICES[part].find((each) => each.id === id);
	return (piece as Piece | undefined)?.from ?? 1;
}

/** The first piece of `wanted` that they have not earned. What they already have on stays theirs. */
function unearned(wanted: Outfit, worn: Outfit, level: number): OutfitPart | undefined {
	return PARTS.find((part) => wanted[part] !== worn[part] && levelFor(part, wanted[part]) > level);
}

// ── Decisions ──────────────────────────────────────────────────────────────

export function saveLook(state: FamilyState, id: number, slot: Slot, value: unknown): string | undefined {
	const recruit = findRecruit(state, id);
	if (recruit === undefined) return "They're not in the family";
	// Nobody dresses someone who may never come back.
	if (recruit.fellAt !== undefined) return "Not while they're waiting to come back";
	const outfit = parseOutfit(value);
	if (outfit === undefined) return "That isn't in the wardrobe";
	if (unearned(outfit, recruit.wardrobe[slot], recruit.level) !== undefined) return "They haven't earned that yet";
	recruit.wardrobe[slot] = outfit;
	return undefined;
}

/** The family's two colors, on the tie and the hat band of some people. Everything else stays theirs. */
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
		each.wardrobe[slot] = { ...each.wardrobe[slot], neckColor: main, bandColor: accent };
	}
	return undefined;
}

/** The same suit for everyone chosen, on the Strip and in pictures. Their other looks stay as they were. */
export function suitUp(state: FamilyState, ids: ReadonlyArray<number>, color: string): string | undefined {
	if (!CLOTH.some((each) => each.id === color)) return "That isn't in the wardrobe";
	const people = ids.mapFiltered((id) => findRecruit(state, id)).filter((each) => each.fellAt === undefined);
	if (people.size() === 0) return "Choose who wears them first";
	for (const each of people) {
		each.wardrobe.strip = {
			...each.wardrobe.strip,
			jacket: "suit",
			jacketColor: color,
			trousersColor: color,
			pattern: "plain",
			shoes: "oxfords",
		};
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
