/**
 * What the family calls itself, and its two colors. Both come from lists, so
 * nothing that shows up on a sign ever needs checking.
 */

import { ROOFTOP_SIGN_AT, SHOP_SIGN_AT } from "shared/family/reputation";
import { FamilyState } from "shared/family/familyTypes";
import { Rgb } from "shared/family/style";

export const HOUSE_NAMES: ReadonlyArray<string> = [
	"Marlowe",
	"Castellan",
	"Ashby",
	"Vantongeren",
	"Delacroix",
	"Harrow",
	"Montrose",
	"Okonjo",
	"Santoro",
	"Whitlock",
	"Volkov",
	"Nakamura",
	"Bellweather",
	"Pemberton",
	"Rosario",
	"Kingsley",
	"Halloran",
	"Farouk",
	"Lindgren",
	"Abernathy",
	"Corvino",
	"Draper",
	"Esposito",
	"Gallowglass",
];

export interface HouseColor {
	readonly id: string;
	readonly title: string;
	readonly color: Rgb;
}

/** Readable on a dark sign, and different from each other for most color-blind players. */
export const HOUSE_COLORS: ReadonlyArray<HouseColor> = [
	{ id: "gold", title: "Gold", color: [236, 182, 44] },
	{ id: "crimson", title: "Crimson", color: [186, 44, 54] },
	{ id: "ivory", title: "Ivory", color: [240, 230, 206] },
	{ id: "navy", title: "Navy", color: [44, 74, 138] },
	{ id: "teal", title: "Teal", color: [38, 140, 138] },
	{ id: "plum", title: "Plum", color: [122, 62, 128] },
	{ id: "copper", title: "Copper", color: [196, 110, 58] },
	{ id: "slate", title: "Slate", color: [116, 128, 146] },
	{ id: "rose", title: "Rose", color: [222, 130, 146] },
	{ id: "coal", title: "Coal", color: [40, 38, 42] },
];

/** Chosen once, and changed whenever the Boss likes. */
export interface House {
	readonly name: string;
	readonly main: string;
	readonly accent: string;
}

export function houseColor(id: string | undefined): HouseColor {
	return HOUSE_COLORS.find((each) => each.id === id) ?? HOUSE_COLORS[0];
}

export function parseHouse(value: unknown): House | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { name, main, accent } = value as Record<string, unknown>;
	const known = (id: unknown) => HOUSE_COLORS.some((each) => each.id === id);
	if (!HOUSE_NAMES.includes(name as string) || !known(main) || !known(accent)) return undefined;
	return { name: name as string, main: main as string, accent: accent as string };
}

export function setHouse(state: FamilyState, value: unknown): string | undefined {
	const house = parseHouse(value);
	if (house === undefined) return "Pick a name and two colors from the lists";
	if (house.main === house.accent) return "Pick two different colors";
	state.house = house;
	return undefined;
}

/** "The Marlowe family", or the Boss's own name until they have picked one. */
export function familyTitle(state: FamilyState): string {
	return state.house !== undefined ? `The ${state.house.name} family` : state.name;
}

/** On a sign over the street. */
export function signText(state: FamilyState): string {
	return (state.house?.name ?? state.name).upper();
}

/** What is painted on the pool hall, for the street to see. */
export interface HouseSigns {
	readonly text: string;
	readonly main: Rgb;
	readonly accent: Rgb;
	/** Over the shop door, and up on the roof. Both are earned. */
	readonly shop: boolean;
	readonly rooftop: boolean;
}

export function signsOf(state: FamilyState): HouseSigns {
	return {
		text: signText(state),
		main: houseColor(state.house?.main).color,
		accent: houseColor(state.house?.accent ?? "crimson").color,
		shop: state.reputation >= SHOP_SIGN_AT,
		rooftop: state.reputation >= ROOFTOP_SIGN_AT,
	};
}
