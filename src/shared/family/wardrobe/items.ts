/** Everything in the wardrobe. All of it is free for everyone, and none of it changes how anyone performs. */

import { Rgb } from "shared/family/style";

export interface Swatch {
	readonly id: string;
	readonly title: string;
	readonly color: Rgb;
}

export interface Piece<T extends string = string> {
	readonly id: T;
	readonly title: string;
	/** The level at which a member may wear it. Anything else is for everybody. */
	readonly from?: number;
}
/** Soldier, Veteran and Capo. familyRules has the same levels, and a test holds them together. */
export const SOLDIER = 2;
export const VETERAN = 4;
export const CAPO = 7;

export type HairId =
	| "bald"
	| "quiff"
	| "slick"
	| "side part"
	| "swept"
	| "temples"
	| "receding"
	| "crew cut"
	| "curls"
	| "rolled"
	| "pin curls"
	| "waves"
	| "bangs"
	| "bob"
	| "bun";
export const HAIR: ReadonlyArray<Piece<HairId>> = [
	{ id: "bald", title: "Shaved" },
	{ id: "quiff", title: "Quiff" },
	{ id: "slick", title: "Slicked back" },
	{ id: "side part", title: "Side part" },
	{ id: "swept", title: "Swept back" },
	{ id: "temples", title: "Grey temples" },
	{ id: "receding", title: "Receding" },
	{ id: "crew cut", title: "Crew cut" },
	{ id: "curls", title: "Tight curls" },
	{ id: "rolled", title: "Victory rolls" },
	{ id: "pin curls", title: "Pin curls" },
	{ id: "waves", title: "Long waves" },
	{ id: "bangs", title: "Straight bangs" },
	{ id: "bob", title: "Curled under" },
	{ id: "bun", title: "Bun" },
];

export type BeardId = "none" | "stubble" | "pencil" | "mustache" | "beard";
export const BEARDS: ReadonlyArray<Piece<BeardId>> = [
	{ id: "none", title: "Clean shaven" },
	{ id: "stubble", title: "Stubble" },
	{ id: "pencil", title: "Pencil mustache" },
	{ id: "mustache", title: "Full mustache" },
	{ id: "beard", title: "Short beard" },
];

/** What they wear over everything else. A coat brings its own shirt. */
export type JacketId =
	| "none"
	| "polo"
	| "bowling"
	| "vest"
	| "cardigan"
	| "waistcoat"
	| "leather"
	| "work"
	| "work shirt"
	| "boiler"
	| "apron"
	| "uniform"
	| "suit"
	| "belted"
	| "trench"
	| "double"
	| "three piece"
	| "overcoat"
	| "draped";
export const JACKETS: ReadonlyArray<Piece<JacketId>> = [
	{ id: "none", title: "Shirt and suspenders" },
	{ id: "polo", title: "Knit polo" },
	{ id: "bowling", title: "Bowling shirt" },
	{ id: "vest", title: "Knitted vest" },
	{ id: "cardigan", title: "Cardigan" },
	{ id: "waistcoat", title: "Waistcoat" },
	{ id: "leather", title: "Leather jacket" },
	{ id: "work", title: "Dock jacket" },
	{ id: "work shirt", title: "Work shirt" },
	{ id: "boiler", title: "Boiler suit" },
	{ id: "apron", title: "Apron" },
	{ id: "uniform", title: "Uniform jacket" },
	{ id: "suit", title: "Suit" },
	{ id: "belted", title: "Belted jacket" },
	{ id: "trench", title: "Trench coat" },
	{ id: "double", title: "Double-breasted suit", from: SOLDIER },
	{ id: "three piece", title: "Three-piece suit", from: VETERAN },
	{ id: "overcoat", title: "Overcoat", from: VETERAN },
	{ id: "draped", title: "Coat over the shoulders", from: CAPO },
];

/** What is woven into a jacket, and into trousers of the same color. */
export type PatternId = "plain" | "pin" | "chalk" | "check" | "herring";
export const PATTERNS: ReadonlyArray<Piece<PatternId>> = [
	{ id: "plain", title: "Plain" },
	{ id: "pin", title: "Pinstripe" },
	{ id: "chalk", title: "Chalk stripe" },
	{ id: "check", title: "Check" },
	{ id: "herring", title: "Herringbone" },
];

export type LegsId = "trousers" | "turn-ups" | "wide" | "skirt" | "pleated" | "overalls" | "boiler" | "uniform";
export const LEGS: ReadonlyArray<Piece<LegsId>> = [
	{ id: "trousers", title: "Pressed trousers" },
	{ id: "turn-ups", title: "Turn-ups" },
	{ id: "wide", title: "Wide trousers" },
	{ id: "skirt", title: "Straight skirt" },
	{ id: "pleated", title: "Pleated skirt" },
	{ id: "overalls", title: "Overalls" },
	{ id: "boiler", title: "Boiler suit" },
	{ id: "uniform", title: "Uniform trousers" },
];

export type ShoeId = "oxfords" | "two-tone" | "loafers" | "boots" | "heels";
export const SHOES: ReadonlyArray<Piece<ShoeId>> = [
	{ id: "oxfords", title: "Oxfords" },
	{ id: "two-tone", title: "Two-tone shoes" },
	{ id: "loafers", title: "Loafers" },
	{ id: "boots", title: "Work boots" },
	{ id: "heels", title: "Low heels" },
];

export type HatId =
	| "none"
	| "fedora"
	| "flat cap"
	| "cap"
	| "beanie"
	| "headscarf"
	| "pillbox"
	| "homburg"
	| "work cap"
	| "hard hat";
export const HATS: ReadonlyArray<Piece<HatId>> = [
	{ id: "none", title: "No hat" },
	{ id: "fedora", title: "Fedora" },
	{ id: "flat cap", title: "Newsboy cap" },
	{ id: "cap", title: "Peaked cap" },
	{ id: "beanie", title: "Docker's knit cap" },
	{ id: "headscarf", title: "Headscarf" },
	{ id: "pillbox", title: "Pillbox hat" },
	{ id: "work cap", title: "Work cap" },
	{ id: "hard hat", title: "Hard hat" },
	{ id: "homburg", title: "Homburg", from: CAPO },
];

export type GlassesId = "none" | "round" | "square" | "cat eye" | "shades";
export const GLASSES: ReadonlyArray<Piece<GlassesId>> = [
	{ id: "none", title: "None" },
	{ id: "round", title: "Round" },
	{ id: "square", title: "Horn-rimmed" },
	{ id: "cat eye", title: "Cat-eye" },
	{ id: "shades", title: "Tinted" },
];

export type NeckId = "none" | "tie" | "bow tie" | "scarf" | "neckerchief";
export const NECKWEAR: ReadonlyArray<Piece<NeckId>> = [
	{ id: "none", title: "Open collar" },
	{ id: "tie", title: "Tie" },
	{ id: "bow tie", title: "Bow tie" },
	{ id: "scarf", title: "Scarf" },
	{ id: "neckerchief", title: "Neckerchief" },
];

export type LapelId = "none" | "square" | "flower" | "pin";
export const LAPEL: ReadonlyArray<Piece<LapelId>> = [
	{ id: "none", title: "Nothing" },
	{ id: "square", title: "Pocket square" },
	{ id: "flower", title: "Flower" },
	{ id: "pin", title: "Family pin", from: SOLDIER },
];

export type HandsId = "none" | "gloves" | "work gloves" | "ring";
export const HANDS: ReadonlyArray<Piece<HandsId>> = [
	{ id: "none", title: "Nothing" },
	{ id: "gloves", title: "Gloves" },
	{ id: "work gloves", title: "Work gloves" },
	{ id: "ring", title: "Signet ring", from: CAPO },
];

export type EarsId = "none" | "pearls" | "gold";
export const EARS: ReadonlyArray<Piece<EarsId>> = [
	{ id: "none", title: "Nothing" },
	{ id: "pearls", title: "Pearl earrings" },
	{ id: "gold", title: "Gold earrings" },
];

export type WristId = "none" | "watch" | "bracelet";
export const WRIST: ReadonlyArray<Piece<WristId>> = [
	{ id: "none", title: "Nothing" },
	{ id: "watch", title: "Watch" },
	{ id: "bracelet", title: "Bracelet" },
];

/** A face belongs to the person and never changes. What it can express is in shared/face. */
export interface FaceKind {
	readonly id: string;
	/** How old somebody with this face looks. */
	readonly ages: readonly [number, number];
	/** Which shape of head goes with it. */
	readonly head: "broad" | "long" | "soft";
	/** Drawn with the first names, so that a face and a name sound like the same person. */
	readonly goes: "he" | "she";
}
export const FACES: ReadonlyArray<FaceKind> = [
	{ id: "young", ages: [18, 34], head: "broad", goes: "he" },
	{ id: "rival", ages: [26, 48], head: "broad", goes: "he" },
	{ id: "boss", ages: [36, 58], head: "long", goes: "he" },
	{ id: "capo", ages: [50, 80], head: "broad", goes: "he" },
	{ id: "iris", ages: [22, 52], head: "soft", goes: "she" },
];

export const HAIR_COLORS: ReadonlyArray<Swatch> = [
	{ id: "black", title: "Black", color: [34, 28, 28] },
	{ id: "espresso", title: "Espresso", color: [62, 42, 32] },
	{ id: "chestnut", title: "Chestnut", color: [104, 62, 38] },
	{ id: "auburn", title: "Auburn", color: [142, 64, 38] },
	{ id: "honey", title: "Honey", color: [188, 138, 72] },
	{ id: "blond", title: "Blond", color: [224, 192, 128] },
	{ id: "silver", title: "Silver", color: [172, 172, 176] },
	{ id: "white", title: "White", color: [232, 230, 226] },
];

/** Eight skin tones, spread evenly from deep to light. */
export const COMPLEXION_COLORS: ReadonlyArray<Rgb> = [
	[72, 48, 38],
	[98, 66, 50],
	[128, 86, 62],
	[156, 108, 78],
	[182, 132, 98],
	[208, 160, 124],
	[228, 186, 152],
	[242, 208, 182],
];

/** Wool, cotton and leather as they were dyed around 1950: deep and a little dusty, nothing that shouts. */
export const CLOTH: ReadonlyArray<Swatch> = [
	{ id: "coal", title: "Coal", color: [36, 34, 37] },
	{ id: "slate", title: "Slate", color: [70, 74, 82] },
	{ id: "ash", title: "Ash", color: [124, 116, 106] },
	{ id: "ivory", title: "Ivory", color: [222, 208, 184] },
	{ id: "sand", title: "Sand", color: [166, 146, 118] },
	{ id: "camel", title: "Camel", color: [146, 108, 72] },
	{ id: "umber", title: "Umber", color: [76, 54, 44] },
	{ id: "rust", title: "Rust", color: [120, 70, 48] },
	{ id: "crimson", title: "Crimson", color: [98, 40, 38] },
	{ id: "plum", title: "Plum", color: [70, 42, 58] },
	{ id: "navy", title: "Navy", color: [34, 36, 52] },
	{ id: "denim", title: "Work blue", color: [70, 84, 104] },
	{ id: "teal", title: "Teal", color: [44, 76, 76] },
	{ id: "forest", title: "Forest", color: [44, 54, 42] },
	{ id: "mustard", title: "Mustard", color: [156, 118, 58] },
	{ id: "rose", title: "Rose", color: [150, 104, 100] },
];
