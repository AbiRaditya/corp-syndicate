/** What an attacker faces: made from a saved family, so it is the same whether anyone is home or not. */

import { DefensePlan, GuardPlan, PostId } from "shared/defense/plan";
import { GunId } from "shared/combat/weapons";
import { Arms, issuedArms } from "shared/family/gear";
import { Gear } from "shared/family/crewTraits";
import { FamilyState, Jewel, Recruit } from "shared/family/familyTypes";
import { assignedTo, gearOf, staffedBusinesses } from "shared/family/familyRules";
import { districtStrength, Haul, quoteFor, valueOf } from "shared/raid/raidEconomy";
import { addUp, LootPile, planLoot } from "shared/raid/raidRules";

export interface PostedGuard {
	readonly recruit: Recruit;
	readonly plan: GuardPlan;
	readonly gear: Gear;
	/** The gun they carry, and the rounds set aside for it. */
	readonly arms?: Arms;
}

export interface DefenseSheet {
	readonly id: number;
	readonly name: string;
	readonly plan: DefensePlan;
	readonly built: Record<string, boolean>;
	readonly floors: number;
	readonly guards: ReadonlyArray<PostedGuard>;
	readonly piles: ReadonlyArray<LootPile>;
	readonly haul: Haul;
	readonly jewel?: Jewel;
	readonly strength: number;
	/** Somebody at the docks shows where the first crate goes. */
	readonly dockWatch?: boolean;
}

/** The one piece in the jewelry case: the Boss's pick, or the newest that is not in the vault. */
export function jewelInCase(state: FamilyState): Jewel | undefined {
	const loose = state.jewelry.filter((each) => each.id !== state.vaulted);
	return loose.find((each) => each.id === state.shown) ?? loose[loose.size() - 1];
}

export function strengthOf(state: FamilyState): number {
	return districtStrength(state.recruits.filter((each) => each.fellAt === undefined).map((each) => each.level));
}

/** Leave out pieces whose building or area is not there yet. */
export function usablePlan(state: FamilyState, plan: DefensePlan): DefensePlan {
	return {
		...plan,
		barriers: state.areas["garage row"] === true ? plan.barriers : [],
		gate: state.areas["freight yard"] === true ? plan.gate : "open",
		bay: state.built.warehouse === true ? plan.bay : "near",
	};
}

/** Posts that depend on a building fall back to the nearest thing worth watching. */
export function usablePost(post: PostId, built: Record<string, boolean>): PostId {
	if (post === "perch" && built.lookout !== true) return "warehouse";
	if (post === "garage till" && built.garage !== true) return "pool hall till";
	return post;
}

export function sheetOf(id: number, state: FamilyState, plan: DefensePlan = state.defense): DefenseSheet {
	const jewel = jewelInCase(state);
	const arms = issuedArms(state, "home");
	const piles = planLoot(state, staffedBusinesses(state), jewel !== undefined);
	return {
		id,
		name: state.name,
		plan: usablePlan(state, plan),
		built: state.built,
		floors: state.seatsBought,
		guards: assignedTo(state, "guard").map((recruit, index) => ({
			recruit,
			plan: plan.guards[index],
			gear: gearOf(state, recruit),
			arms: arms?.who === recruit.id ? arms : undefined,
		})),
		piles,
		haul: addUp(piles),
		jewel,
		strength: strengthOf(state),
		dockWatch: state.works.line === "dock watch" ? true : undefined,
	};
}

/** What a scout can see. Patrols and alarms stay secret. */
export interface RivalCard {
	readonly id: number;
	readonly name: string;
	readonly npc: boolean;
	readonly offline: boolean;
	readonly revenge: boolean;
	readonly strength: number;
	readonly guards: number;
	/** A guard carries this. */
	readonly armed?: GunId;
	readonly haul: Haul;
	readonly value: number;
	/** What the least valuable thing lying about is worth. */
	readonly smallest: number;
	/** The outfitter's price for the Boss alone. Nothing for the NPC block. */
	readonly soloFee: number;
	readonly plan: Pick<DefensePlan, "barriers" | "gate" | "bay">;
	readonly garageOpen: boolean;
	/** Changes when anything a scout can see changes, so a raid is never sprung on old terms. */
	readonly seal: string;
	/** Why not, or missing when they can be raided. */
	readonly blocked?: string;
}

/** One trip with nearly empty hands, to hold against the fee. */
function smallestOf(piles: ReadonlyArray<LootPile>): number {
	let least = math.huge;
	for (const pile of piles)
		least = math.min(least, valueOf(addUp([pile.kind === "cash" ? pile : { ...pile, amount: 1 }])));
	return least < math.huge ? least : 0;
}

export function cardFor(
	sheet: DefenseSheet,
	about: { npc: boolean; offline: boolean; revenge: boolean; blocked?: string },
): RivalCard {
	const { barriers, gate, bay } = sheet.plan;
	const garageOpen = sheet.built.garage === true;
	const armed = sheet.guards.find((each) => each.arms !== undefined)?.arms?.gun;
	const seal = [
		...sheet.piles.map((pile) => `${pile.place}:${pile.amount}`),
		tostring(sheet.guards.size()),
		...barriers,
		gate,
		bay,
		tostring(garageOpen),
		armed ?? "",
	].join("|");
	return {
		id: sheet.id,
		name: sheet.name,
		...about,
		strength: sheet.strength,
		guards: sheet.guards.size(),
		armed,
		haul: sheet.haul,
		value: valueOf(sheet.haul),
		smallest: smallestOf(sheet.piles),
		soloFee: about.npc ? 0 : quoteFor(sheet.haul, 0).total,
		plan: { barriers, gate, bay },
		garageOpen,
		seal,
	};
}
