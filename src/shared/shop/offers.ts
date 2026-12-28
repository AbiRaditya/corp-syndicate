/**
 * What can be bought with Robux: looks for the whole family, and nothing else.
 * Closed until the Boss of this game has made the passes on Roblox and put
 * their numbers here.
 */

import { FamilyState } from "shared/family/familyTypes";

/** Nothing is shown, asked for or granted while this is false. */
export const SHOP_OPEN = false;

export type CollectionId = "portraits" | "tailor" | "motor club" | "deco";
export type OfferId = CollectionId | "party";

export interface Offer {
	readonly id: OfferId;
	readonly title: string;
	/** Only a proposal. The real price always comes from Roblox. */
	readonly proposed: number;
	readonly contents: ReadonlyArray<string>;
	/** "Yours for good", or how long it lasts. */
	readonly lasts: string;
	/** The game pass, or the developer product for a party. 0 until it exists. */
	readonly roblox: number;
}

export const OFFERS: ReadonlyArray<Offer> = [
	{
		id: "portraits",
		title: "Family Portraits",
		proposed: 49,
		contents: ["Three more poses for the Strip", "Two backgrounds for your First Four portrait"],
		lasts: "Yours for good",
		roblox: 0,
	},
	{
		id: "tailor",
		title: "Midnight Tailor",
		proposed: 99,
		contents: ["Two velvet suits for the Boss", "Matching suits for everyone in the family, now and later"],
		lasts: "Yours for good",
		roblox: 0,
	},
	{
		id: "motor club",
		title: "Executive Motor Club",
		proposed: 199,
		contents: ["Two pearl paints", "Bright wheels", "Headlights that greet everyone when you arrive"],
		lasts: "Yours for good",
		roblox: 0,
	},
	{
		id: "deco",
		title: "Art Deco Pool Hall",
		proposed: 299,
		contents: ["A new look for floor, walls and lamps", "A matching sign outside"],
		lasts: "Yours for good",
		roblox: 0,
	},
	{
		id: "party",
		title: "Block Party",
		proposed: 29,
		contents: ["One party on the Strip, with confetti and lights", "A group photo for everyone who joins"],
		lasts: "60 seconds, once",
		roblox: 0,
	},
];

/** What a family has bought. */
export interface Purse {
	passes: Partial<Record<CollectionId, boolean>>;
	/** Parties paid for and not yet held. */
	parties: number;
	/** Receipts already honored, newest last, so none ever counts twice. */
	receipts: Array<string>;
	/** Which background the First Four stand in front of. */
	backdrop?: "curtain" | "skyline";
	/** The pool hall wears its art deco look. */
	deco?: boolean;
}

const RECEIPTS_KEPT = 60;

export function newPurse(): Purse {
	return { passes: {}, parties: 0, receipts: [] };
}

export function hasPass(state: FamilyState, id: CollectionId): boolean {
	return state.purse.passes[id] === true;
}

/** Returns true when the receipt is written down, now or before. Then Roblox may be told. */
export function honorReceipt(state: FamilyState, purchase: string): boolean {
	const { purse } = state;
	if (purse.receipts.includes(purchase)) return true;
	purse.receipts.push(purchase);
	if (purse.receipts.size() > RECEIPTS_KEPT) purse.receipts.remove(0);
	purse.parties += 1;
	return true;
}

export const PARTY_SECONDS = 60;
/** Why a party cannot start now. A busy Strip never costs a credit. */
export function partyProblem(state: FamilyState, going: boolean): string | undefined {
	if (state.purse.parties < 1) return "You have no party left";
	return going ? "There's a party on already. Yours keeps" : undefined;
}
