/**
 * Economy constants and pricing tables.
 *
 * Every credit movement in the game flows through EconomyService with a
 * reason code from here; costs are pure data so balance passes stay local.
 */

import { NodeKind } from "./types";

/** Credits required to place one node of each kind. */
export const NODE_COSTS: ReadonlyMap<NodeKind, number> = new Map<NodeKind, number>([
	[NodeKind.Extractor, 60],
	[NodeKind.Conveyor, 5],
	[NodeKind.Processor, 80],
	[NodeKind.Assembler, 120],
	[NodeKind.SmartSplitter, 40],
	[NodeKind.OverflowValve, 30],
	[NodeKind.LoadBalancer, 40],
	[NodeKind.DeliveryTerminal, 50],
	// ── Defense & storage ──
	[NodeKind.HQCore, 400],
	[NodeKind.GunTurret, 150],
	[NodeKind.Mortar, 260],
	[NodeKind.ArcPylon, 190],
	[NodeKind.BarrierWall, 15],
	[NodeKind.StorageSilo, 90],
]);

/** Fraction of cost returned when removing a node. */
export const REFUND_RATE = 0.8;

/** Credits a new corporation starts with (banked, raid-safe). */
export const STARTING_BANKED = 500;

/** Upper bound on uncollected vault credits (raid-lootable pool). */
export const VAULT_CAP = 250000;

export type LedgerReason =
	| "construct"
	| "refund"
	| "contract"
	| "spot_sale"
	| "vault_collect"
	| "tech"
	| "repair"
	| "raid_loot"
	| "raid_cost"
	| "scout_fee"
	| "bail_paid"
	| "onboarding";

export function nodeCost(kind: NodeKind): number {
	return NODE_COSTS.get(kind) ?? 25;
}

export function refundFor(kind: NodeKind): number {
	return math.floor(nodeCost(kind) * REFUND_RATE);
}

/** Ammunition item each defense kind consumes (belt-fed). */
export const AMMO_ITEM_FOR: Partial<Record<NodeKind, number>> = {
	[NodeKind.GunTurret]: 19, // ItemType.AmmoCrate
	[NodeKind.Mortar]: 20, // ItemType.Shell
	[NodeKind.ArcPylon]: 21, // ItemType.ChargeCell
};
