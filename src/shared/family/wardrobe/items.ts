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
}

export type HairId =
	| "bald"
	| "fringe"
	| "sleek"
	| "side part"
	| "fade"
	| "short curls"
	| "afro"
	| "middle part"
	| "waves"
	| "bangs"
	| "ponytail"
	| "top knot"
	| "surfer"
	| "dreads"
	| "braids"
	| "updo";
export const HAIR: ReadonlyArray<Piece<HairId>> = [
	{ id: "bald", title: "Shaved" },
	{ id: "fringe", title: "Short fringe" },
	{ id: "sleek", title: "Short and sleek" },
	{ id: "side part", title: "Side part" },
	{ id: "fade", title: "Curly fade" },
	{ id: "short curls", title: "Short curls" },
	{ id: "afro", title: "Afro" },
	{ id: "middle part", title: "Middle part" },
	{ id: "waves", title: "Waves" },
	{ id: "bangs", title: "Straight bangs" },
	{ id: "ponytail", title: "Ponytail" },
	{ id: "top knot", title: "Top knot" },
	{ id: "surfer", title: "Long and loose" },
	{ id: "dreads", title: "Swept dreads" },
	{ id: "braids", title: "Braids" },
	{ id: "updo", title: "Bun" },
];

export type BeardId = "none" | "stubble" | "mustache" | "goatee" | "beard";
export const BEARDS: ReadonlyArray<Piece<BeardId>> = [
	{ id: "none", title: "Clean shaven" },
	{ id: "stubble", title: "Stubble" },
	{ id: "mustache", title: "Mustache" },
	{ id: "goatee", title: "Goatee" },
	{ id: "beard", title: "Full beard" },
];

export type JacketId = "none" | "work" | "suit" | "denim" | "bowling" | "waistcoat";
export const JACKETS: ReadonlyArray<Piece<JacketId>> = [
	{ id: "none", title: "Rolled sleeves" },
	{ id: "work", title: "Work jacket" },
	{ id: "suit", title: "Suit jacket" },
	{ id: "denim", title: "Denim jacket" },
	{ id: "bowling", title: "Bowling shirt" },
	{ id: "waistcoat", title: "Waistcoat" },
];

export type ShoeId = "loafers" | "trainers" | "boots";
export const SHOES: ReadonlyArray<Piece<ShoeId>> = [
	{ id: "loafers", title: "Loafers" },
	{ id: "trainers", title: "Trainers" },
	{ id: "boots", title: "Work boots" },
];

export type HatId = "none" | "fedora" | "cap" | "beanie" | "flat cap";
export const HATS: ReadonlyArray<Piece<HatId>> = [
	{ id: "none", title: "No hat" },
	{ id: "fedora", title: "Fedora" },
	{ id: "flat cap", title: "Flat cap" },
	{ id: "cap", title: "Baseball cap" },
	{ id: "beanie", title: "Beanie" },
];

export type GlassesId = "none" | "round" | "square" | "shades";
export const GLASSES: ReadonlyArray<Piece<GlassesId>> = [
	{ id: "none", title: "None" },
	{ id: "round", title: "Round" },
	{ id: "square", title: "Square" },
	{ id: "shades", title: "Shades" },
];

export type NeckId = "none" | "tie" | "bow tie" | "scarf" | "chain";
export const NECKWEAR: ReadonlyArray<Piece<NeckId>> = [
	{ id: "none", title: "Open collar" },
	{ id: "tie", title: "Tie" },
	{ id: "bow tie", title: "Bow tie" },
	{ id: "scarf", title: "Scarf" },
	{ id: "chain", title: "Chain" },
];

export type WristId = "none" | "watch" | "bracelet";
export const WRIST: ReadonlyArray<Piece<WristId>> = [
	{ id: "none", title: "Nothing" },
	{ id: "watch", title: "Watch" },
	{ id: "bracelet", title: "Bracelet" },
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

export const CLOTH: ReadonlyArray<Swatch> = [
	{ id: "coal", title: "Coal", color: [40, 38, 42] },
	{ id: "slate", title: "Slate", color: [84, 92, 106] },
	{ id: "ash", title: "Ash", color: [146, 146, 148] },
	{ id: "ivory", title: "Ivory", color: [236, 226, 204] },
	{ id: "sand", title: "Sand", color: [196, 170, 128] },
	{ id: "camel", title: "Camel", color: [166, 118, 64] },
	{ id: "umber", title: "Umber", color: [96, 64, 44] },
	{ id: "rust", title: "Rust", color: [158, 78, 44] },
	{ id: "crimson", title: "Crimson", color: [146, 40, 48] },
	{ id: "plum", title: "Plum", color: [96, 58, 100] },
	{ id: "navy", title: "Navy", color: [42, 56, 98] },
	{ id: "denim", title: "Denim blue", color: [82, 112, 152] },
	{ id: "teal", title: "Teal", color: [44, 112, 112] },
	{ id: "forest", title: "Forest", color: [50, 84, 62] },
	{ id: "mustard", title: "Mustard", color: [204, 152, 48] },
	{ id: "rose", title: "Rose", color: [204, 128, 136] },
];
