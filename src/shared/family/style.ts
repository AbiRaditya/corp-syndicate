/**
 * How a family looks on the Strip: the paint on the car, the Boss's suit, and
 * who stands beside the car and how. Bought with the Boss's personal cash.
 * None of it changes a fight, a job or what a raid can take.
 */

import { dollars, findRecruit } from "shared/family/familyRules";
import { CollectionId, hasPass } from "shared/shop/offers";
import { FamilyState, FamilyStyle, Recruit } from "shared/family/familyTypes";

export type StyleKind = "paint" | "suit" | "pose";
export type Rgb = readonly [number, number, number];

/** Joints that a pose can turn, by the body part that moves. */
export type PosedPart = "RightUpperArm" | "RightLowerArm" | "LeftUpperArm" | "LeftLowerArm" | "Head";
/** Degrees round x, y and z. A positive x swings an arm forward. */
export type Pose = Partial<Record<PosedPart, Rgb>>;

export interface StyleItem {
	readonly id: string;
	readonly kind: StyleKind;
	readonly title: string;
	/** Paint and suits. */
	readonly color?: Rgb;
	/** Poses. */
	readonly pose?: Pose;
	/** Comes with this collection, and is never sold on its own. */
	readonly offer?: CollectionId;
}

/** In personal cash. */
export const STYLE_PRICES: Record<StyleKind, number> = { paint: 200, pose: 300, suit: 500 };

export const STYLE_KINDS: ReadonlyArray<StyleKind> = ["paint", "suit", "pose"];

export const STYLE_ITEMS: ReadonlyArray<StyleItem> = [
	{ id: "paint cherry", kind: "paint", title: "Cherry red", color: [158, 34, 42] },
	{ id: "paint harbor", kind: "paint", title: "Harbor blue", color: [44, 84, 140] },
	{ id: "paint cream", kind: "paint", title: "Cream", color: [222, 208, 172] },
	{ id: "paint sea", kind: "paint", title: "Sea green", color: [58, 128, 112] },
	{ id: "paint plum", kind: "paint", title: "Plum", color: [102, 54, 112] },
	{ id: "paint night", kind: "paint", title: "Midnight", color: [30, 30, 40] },
	{ id: "suit charcoal", kind: "suit", title: "Charcoal suit", color: [58, 58, 66] },
	{ id: "suit navy", kind: "suit", title: "Navy suit", color: [36, 52, 98] },
	{ id: "suit cream", kind: "suit", title: "Cream suit", color: [226, 214, 186] },
	{ id: "suit burgundy", kind: "suit", title: "Burgundy suit", color: [112, 30, 46] },
	{ id: "paint champagne", kind: "paint", title: "Champagne pearl", color: [214, 190, 142], offer: "motor club" },
	{ id: "paint lagoon", kind: "paint", title: "Lagoon pearl", color: [40, 132, 148], offer: "motor club" },
	{ id: "suit velvet", kind: "suit", title: "Midnight velvet", color: [28, 24, 52], offer: "tailor" },
	{ id: "suit wine", kind: "suit", title: "Wine velvet", color: [84, 18, 44], offer: "tailor" },
	{
		id: "pose salute",
		kind: "pose",
		title: "At your service",
		pose: { RightUpperArm: [70, 0, 40], RightLowerArm: [120, 0, -20], LeftUpperArm: [0, 0, -6] },
		offer: "portraits",
	},
	{
		id: "pose champion",
		kind: "pose",
		title: "Champion",
		pose: { RightUpperArm: [0, 0, 150], LeftUpperArm: [0, 0, -150], Head: [10, 0, 0] },
		offer: "portraits",
	},
	{
		id: "pose tip",
		kind: "pose",
		title: "Tip of the hat",
		pose: { RightUpperArm: [110, 0, 12], RightLowerArm: [80, 0, -30], LeftUpperArm: [0, 0, -8], Head: [-10, 8, 0] },
		offer: "portraits",
	},
	{
		id: "pose crossed",
		kind: "pose",
		title: "Arms crossed",
		pose: {
			RightUpperArm: [32, 0, -18],
			RightLowerArm: [75, 0, -60],
			LeftUpperArm: [18, 0, 18],
			LeftLowerArm: [80, 0, 60],
		},
	},
	{
		id: "pose hips",
		kind: "pose",
		title: "Hands on hips",
		pose: {
			RightUpperArm: [0, 0, 36],
			RightLowerArm: [0, 0, -86],
			LeftUpperArm: [0, 0, -36],
			LeftLowerArm: [0, 0, 86],
		},
	},
	{
		id: "pose wave",
		kind: "pose",
		title: "Big hello",
		pose: { RightUpperArm: [0, 0, 122], RightLowerArm: [0, 0, 45], LeftUpperArm: [0, 0, -8], Head: [0, -12, 0] },
	},
	{
		id: "pose thinking",
		kind: "pose",
		title: "Thinking it over",
		pose: {
			RightUpperArm: [60, 0, -25],
			RightLowerArm: [105, 0, -50],
			LeftUpperArm: [18, 0, 18],
			LeftLowerArm: [80, 0, 60],
			Head: [-8, 0, 0],
		},
	},
];

/** Nothing chosen yet: a car in primer, and somebody standing easy. */
export const PRIMER: Rgb = [128, 128, 126];
export const STANDING: Pose = { RightUpperArm: [0, 0, 6], LeftUpperArm: [0, 0, -6] };

export function styleItem(id: string | undefined): StyleItem | undefined {
	return id !== undefined ? STYLE_ITEMS.find((each) => each.id === id) : undefined;
}

/** What this family can pick from. Collections stay out of sight until they are theirs. */
export function itemsOf(kind: StyleKind, state?: FamilyState): ReadonlyArray<StyleItem> {
	return STYLE_ITEMS.filter(
		({ kind: its, offer }) =>
			its === kind && (offer === undefined || (state !== undefined && hasPass(state, offer))),
	);
}

export function owns(state: FamilyState, id: string): boolean {
	const offer = styleItem(id)?.offer;
	return offer !== undefined ? hasPass(state, offer) : state.style.owned[id] === true;
}

/** What is on now, if anything. */
export function worn(state: FamilyState, kind: StyleKind): StyleItem | undefined {
	return styleItem(state.style[kind]);
}

function putOn(style: FamilyStyle, item: StyleItem): void {
	style[item.kind] = item.id;
}

// ── Decisions. Each returns why not, or undefined when it is done ──────────

/** Why the first look cannot be picked now. */
export function firstLookProblem(state: FamilyState): string | undefined {
	if (!state.opened) return "Clear your first job to pick a free suit, paint and pose";
	return state.style.chosen ? "You already had your free picks" : undefined;
}

/** One suit, one paint and one pose for free, once. */
export function pickFirstLook(state: FamilyState, picks: Record<StyleKind, string>): string | undefined {
	const problem = firstLookProblem(state);
	if (problem !== undefined) return problem;
	const free = (kind: StyleKind) => itemsOf(kind).some((each) => each.id === picks[kind]);
	if (STYLE_KINDS.some((kind) => !free(kind))) {
		return "Pick one suit, one paint and one pose";
	}
	for (const kind of STYLE_KINDS) {
		const item = styleItem(picks[kind])!;
		state.style.owned[item.id] = true;
		putOn(state.style, item);
	}
	state.style.chosen = true;
	return undefined;
}

export function buyProblem(state: FamilyState, id: string): string | undefined {
	const item = styleItem(id);
	if (item === undefined || (item.offer !== undefined && !owns(state, id))) return "Nobody sells that";
	if (!state.style.chosen) return firstLookProblem(state) ?? "Make your free picks first";
	if (owns(state, id)) return "You already own it";
	const price = STYLE_PRICES[item.kind];
	if (state.wallet < price) return `You need ${dollars(price)} of personal cash`;
	return undefined;
}

/** Paid for with the Boss's own money, and put on right away. */
export function buyStyle(state: FamilyState, id: string): string | undefined {
	const problem = buyProblem(state, id);
	if (problem !== undefined) return problem;
	const item = styleItem(id)!;
	state.wallet -= STYLE_PRICES[item.kind];
	state.style.owned[id] = true;
	putOn(state.style, item);
	return undefined;
}

export function wear(state: FamilyState, id: string): string | undefined {
	const item = styleItem(id);
	if (item === undefined || !owns(state, id)) return "You don't own that yet";
	putOn(state.style, item);
	return undefined;
}

/** Stand someone beside the car, or nobody. What they do for the family stays the same. */
export function feature(state: FamilyState, id: number | undefined): string | undefined {
	const recruit = id !== undefined ? findRecruit(state, id) : undefined;
	if (id !== undefined && (recruit === undefined || recruit.fellAt !== undefined)) return "They can't be there now";
	state.style.friend = id;
	return undefined;
}

export function featured(state: FamilyState): Recruit | undefined {
	const { friend } = state.style;
	const recruit = friend !== undefined ? findRecruit(state, friend) : undefined;
	return recruit?.fellAt === undefined ? recruit : undefined;
}
