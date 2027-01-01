/**
 * What people wear and carry, and what it costs. Everything here belongs to
 * one named person for good. Only ammunition is shared, and only one person in
 * the family carries a gun at a time: one in the field, one at home.
 */

import { Caliber, GunId, GUNS, MeleeId } from "shared/combat/weapons";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import {
	Cost,
	findRecruit,
	holdsDistrict,
	INVESTMENTS,
	MAX_LEVEL,
	Pay,
	priceTag,
	VETERAN_LEVEL,
} from "shared/family/familyRules";

export type GarmentId = "padded" | "vest" | "heavy";
export type AccessoryId = "wraps" | "harness";
/** A hand weapon that is not free. It belongs to one person, like a gun. */
export type BoughtMelee = Extract<MeleeId, "knuckles">;
export type GearId = GarmentId | AccessoryId | BoughtMelee | GunId;
/** The Boss, among everyone else's ids. */
export const BOSS = 0;

interface GearInfo {
	readonly title: string;
	readonly text: string;
	readonly cost: number;
	readonly kind: "garment" | "accessory" | "melee" | "gun";
	readonly seller: "workwear" | "nell";
}

export const GEAR: Record<GearId, GearInfo> = {
	padded: {
		title: "Padded jacket",
		text: "Absorbs 15 damage without slowing them down",
		cost: 600,
		kind: "garment",
		seller: "workwear",
	},
	vest: {
		title: "Protective vest",
		text: "Absorbs 30 damage. Sprints at 16 instead of 18",
		cost: 1500,
		kind: "garment",
		seller: "nell",
	},
	heavy: {
		title: "Heavy vest",
		text: "Absorbs 50 damage. Sprints at 14 and steps aside two studs instead of three",
		cost: 3000,
		kind: "garment",
		seller: "nell",
	},
	wraps: {
		title: "Reinforced wraps",
		text: "Their guard stops three light strikes instead of two. A heavy one still breaks it",
		cost: 350,
		kind: "accessory",
		seller: "workwear",
	},
	harness: {
		title: "Rescue harness",
		text: "Carries a wounded teammate at walking speed. No help with loot",
		cost: 500,
		kind: "accessory",
		seller: "workwear",
	},
	knuckles: {
		title: "Brass knuckles",
		text: "Fists that hurt: 18 a punch, 34 for a heavy one",
		cost: 400,
		kind: "melee",
		seller: "workwear",
	},
	revolver: {
		title: "Revolver",
		text: "60 damage up to 30 studs, 30 up to 55. Six rounds, and slow to reload",
		cost: 2000,
		kind: "gun",
		seller: "nell",
	},
	pistol: {
		title: "Pistol",
		text: "55 damage up to 45 studs, 35 up to 75. Six rounds at a time",
		cost: 3000,
		kind: "gun",
		seller: "nell",
	},
	sawnoff: {
		title: "Sawn-off shotgun",
		text: "Five pellets of 22 damage up to 7 studs, next to nothing beyond. Two shells at a time",
		cost: 4500,
		kind: "gun",
		seller: "nell",
	},
	shotgun: {
		title: "Shotgun",
		text: "Five pellets of 20 damage up to 12 studs, 8 up to 25. Two shells at a time",
		cost: 6000,
		kind: "gun",
		seller: "nell",
	},
};
export const GARMENTS: ReadonlyArray<GarmentId> = ["padded", "vest", "heavy"];
export const ACCESSORIES: ReadonlyArray<AccessoryId> = ["wraps", "harness"];
export const BOUGHT_MELEE: ReadonlyArray<BoughtMelee> = ["knuckles"];
export const GUN_LIST: ReadonlyArray<GunId> = ["revolver", "pistol", "sawnoff", "shotgun"];
export const CALIBERS: ReadonlyArray<Caliber> = ["pistol", "shotgun"];

export const AMMO: Record<Caliber, { readonly title: string; readonly rounds: number; readonly cost: number }> = {
	pistol: { title: "6 pistol rounds", rounds: 6, cost: 300 },
	shotgun: { title: "4 shotgun shells", rounds: 4, cost: 400 },
};

/** What one round costs to replace. */
export function roundPrice(gun: GunId): number {
	const { cost, rounds } = AMMO[GUNS[gun].takes];
	return cost / rounds;
}

/** When someone else's gun hand may fire. The Boss always decides for themselves. */
export type FirePolicy = "melee" | "return" | "will";
export const POLICIES: Record<FirePolicy, { readonly title: string; readonly text: string }> = {
	melee: { title: "Melee only", text: "Keeps it holstered" },
	return: { title: "Return fire", text: "Only once a rival has fired" },
	will: { title: "Fire at will", text: "At any rival in range" },
};

/** Who carries the one gun, and how many rounds they may spend. */
export interface Arms {
	readonly who: number;
	readonly gun: GunId;
	/** Never more than they can carry. At home, these have left the shared stock already. */
	readonly rounds: number;
	readonly policy: FirePolicy;
}
export type Side = "field" | "home";

/** What one person owns and has on. */
export interface Kit {
	owned: Array<GearId>;
	garment?: GarmentId;
	accessory?: AccessoryId;
}

export function kitOf(state: FamilyState, who: number): Kit | undefined {
	return who === BOSS ? state.bossKit : findRecruit(state, who)?.kit;
}

export function nameOf(state: FamilyState, who: number): string {
	return who === BOSS ? "You" : (findRecruit(state, who)?.name.split(" ")[0] ?? "Nobody");
}

// ── Nell ───────────────────────────────────────────────────────────────────

/** Everyone who ever reached this rank counts, even if they are gone. */
function everReached(state: FamilyState, level: number): boolean {
	const reached = (each: { readonly level: number }) => each.level >= level;
	return state.recruits.some(reached) || state.graves.some(reached) || state.alumni.some(reached);
}

/** What still has to happen before Rosa leaves the brass token. */
export function tokenNeeds(state: FamilyState): Array<string> {
	const needs = new Array<string>();
	if (state.areas["freight yard"] !== true) needs.push("Take Freight Yard");
	if (!everReached(state, VETERAN_LEVEL)) needs.push("Promote someone to Veteran, level 4");
	return needs;
}

export function hasToken(state: FamilyState): boolean {
	return state.metNell !== true && tokenNeeds(state).size() === 0;
}

/** Rosa has made the introduction, so somebody will open. */
export function canMeetNell(state: FamilyState): boolean {
	return state.metNell !== true && state.works.agreements.introduction === true;
}

/** Nothing to pay and nothing to lose. It happens once. */
export function meetNell(state: FamilyState): string | undefined {
	if (state.metNell === true) return undefined;
	if (!canMeetNell(state)) {
		return hasToken(state) ? "Rosa still has to introduce you" : "Nobody answers. You'd need a token";
	}
	state.metNell = true;
	return undefined;
}

/** Why this is not for sale yet, or undefined when it is. */
export function notForSale(state: FamilyState, item: GearId): string | undefined {
	if (item === "harness") return state.areas["market square"] === true ? undefined : "Take Market Square first";
	if (GEAR[item].seller === "workwear") {
		return state.areas["garage row"] === true ? undefined : "Take Garage Row first";
	}
	if (state.metNell !== true) return "Meet Nell first";
	if (item === "heavy" || item === "shotgun" || item === "sawnoff") {
		if (!holdsDistrict(state)) return "Hold all five areas first";
		if (item === "shotgun" && !everReached(state, MAX_LEVEL)) return "Promote someone to Capo first";
	}
	return undefined;
}

function charge(pay: Pay, cost: Cost): string | undefined {
	return pay(cost) ? undefined : `You need ${priceTag(cost)}`;
}

export function buyGear(state: FamilyState, who: number, item: GearId, pay: Pay): string | undefined {
	const kit = kitOf(state, who);
	if (kit === undefined || (who !== BOSS && findRecruit(state, who)?.fellAt !== undefined)) return "Not for them now";
	if (kit.owned.includes(item)) return "They have one already";
	const closed = notForSale(state, item);
	if (closed !== undefined) return closed;
	const short = charge(pay, { cash: GEAR[item].cost, crates: 0 });
	if (short !== undefined) return short;
	kit.owned.push(item);
	// New things are put on at once when nothing is in the way.
	if (kit.garment === undefined && GARMENTS.includes(item as GarmentId)) kit.garment = item as GarmentId;
	if (kit.accessory === undefined && ACCESSORIES.includes(item as AccessoryId)) kit.accessory = item as AccessoryId;
	return undefined;
}

/** Put something on, or take it off by choosing it again. */
export function wearGear(state: FamilyState, who: number, item: GarmentId | AccessoryId): string | undefined {
	const kit = kitOf(state, who);
	if (kit === undefined || !kit.owned.includes(item)) return "They don't have that";
	if (GARMENTS.includes(item as GarmentId)) {
		kit.garment = kit.garment === item ? undefined : (item as GarmentId);
	} else kit.accessory = kit.accessory === item ? undefined : (item as AccessoryId);
	return undefined;
}

// ── Ammunition ─────────────────────────────────────────────────────────────

/** Nell sells rounds as soon as she sells anything that fires them. */
export function roundsNotForSale(state: FamilyState, caliber: Caliber): string | undefined {
	return notForSale(state, caliber === "pistol" ? "revolver" : "sawnoff");
}

export function buyRounds(state: FamilyState, caliber: Caliber, pay: Pay): string | undefined {
	const closed = roundsNotForSale(state, caliber);
	if (closed !== undefined) return closed;
	const { rounds, cost } = AMMO[caliber];
	const short = charge(pay, { cash: cost, crates: 0 });
	if (short !== undefined) return short;
	state.ammo[caliber] += rounds;
	return undefined;
}

/** Whoever this is may still be handed this gun. */
function canCarry(state: FamilyState, who: number, gun: GunId): boolean {
	if (kitOf(state, who)?.owned.includes(gun) !== true) return false;
	return who === BOSS || findRecruit(state, who)?.fellAt === undefined;
}

/** Take a home allotment back into the shared stock. */
function release(state: FamilyState): void {
	const { homeArms } = state;
	if (homeArms === undefined) return;
	state.ammo[GUNS[homeArms.gun].takes] += homeArms.rounds;
	state.homeArms = undefined;
}

/** Decide who is armed on this side. Nobody when missing. */
export function setArms(state: FamilyState, side: Side, wanted: Arms | undefined): string | undefined {
	if (wanted === undefined) {
		if (side === "home") release(state);
		else state.fieldArms = undefined;
		return undefined;
	}
	const { who, gun, policy } = wanted;
	if (!canCarry(state, who, gun)) return `${nameOf(state, who)} doesn't own a ${GEAR[gun].title.lower()}`;
	if (wanted.rounds < 0 || wanted.rounds !== math.floor(wanted.rounds)) return "That isn't a whole number of rounds";
	if (side === "field") {
		state.fieldArms = { who, gun, policy, rounds: math.min(wanted.rounds, GUNS[gun].carried) };
		return undefined;
	}
	release(state);
	const rounds = math.min(wanted.rounds, GUNS[gun].carried, state.ammo[GUNS[gun].takes]);
	state.ammo[GUNS[gun].takes] -= rounds;
	state.homeArms = { who, gun, policy, rounds };
	return undefined;
}

/** Someone moved, fell or left: a gun never stays with a person who is not there to carry it. */
export function tidyArms(state: FamilyState): void {
	const { fieldArms, homeArms } = state;
	const there = (who: number, assignment: "field" | "guard") =>
		who === BOSS || findRecruit(state, who)?.assignment === assignment;
	if (fieldArms !== undefined && !(there(fieldArms.who, "field") && canCarry(state, fieldArms.who, fieldArms.gun))) {
		state.fieldArms = undefined;
	}
	if (homeArms !== undefined && !(there(homeArms.who, "guard") && canCarry(state, homeArms.who, homeArms.gun))) {
		release(state);
	}
}

/** Who goes out armed now, with no more than the stock still holds. */
export function issuedArms(state: FamilyState, side: Side): Arms | undefined {
	const arms = side === "field" ? state.fieldArms : state.homeArms;
	if (arms === undefined || !canCarry(state, arms.who, arms.gun)) return undefined;
	const rounds = side === "field" ? math.min(arms.rounds, state.ammo[GUNS[arms.gun].takes]) : arms.rounds;
	return rounds > 0 ? { ...arms, rounds } : undefined;
}

/** Rounds that were fired are gone, win or lose. */
export function spendRounds(state: FamilyState, side: Side, gun: GunId, fired: number): void {
	if (fired <= 0) return;
	const { takes } = GUNS[gun];
	if (side === "field") state.ammo[takes] = math.max(0, state.ammo[takes] - fired);
	else if (state.homeArms !== undefined && state.homeArms.gun === gun) {
		state.homeArms = { ...state.homeArms, rounds: math.max(0, state.homeArms.rounds - fired) };
	}
}

// ── What could be lost ─────────────────────────────────────────────────────

export interface Loss {
	readonly text: string;
	readonly cost: number;
}

/** Family cash put into somebody, item by item. What a mentor passed on was free. */
export function atRisk(recruit: Recruit): Array<Loss> {
	const out = new Array<Loss>();
	for (let i = recruit.gifted === true ? 1 : 0; i < recruit.invested; i++) {
		out.push({ text: INVESTMENTS[i].title, cost: INVESTMENTS[i].cost });
	}
	for (const item of recruit.kit.owned) out.push({ text: GEAR[item].title, cost: GEAR[item].cost });
	return out;
}

export function totalRisk(recruit: Recruit): number {
	return atRisk(recruit).reduce((sum, each) => sum + each.cost, 0);
}
