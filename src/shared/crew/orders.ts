/** Turning "that recruit, over there" into one of the GDD's five orders. */

import { distance, LootKind, LootState, Point } from "shared/carry/carryRules";

/**
 * The Boss gives the first five. Guards also patrol, when their plan says so.
 * The last four are only ever what a free member picks for themselves.
 */
export type OrderKind =
	| "hold"
	| "cover"
	| "collect"
	| "rescue"
	| "regroup"
	| "patrol"
	| "protect"
	| "intercept"
	| "watch"
	| "repair";

export interface CrewOrder {
	readonly kind: OrderKind;
	readonly point: Point;
	/** How high the floor is there, for places with more than one. */
	readonly floor?: number;
	/** The other end of a patrol. */
	readonly to?: Point;
	/** Who to cover or rescue. */
	readonly allyId?: string;
	readonly lootId?: number;
	/** Who to stop. */
	readonly targetId?: string;
}

/** Whether two orders come down to the same thing, so whoever is on it can simply go on. */
export function sameOrder(a: CrewOrder | undefined, b: CrewOrder | undefined): boolean {
	if (a === undefined || b === undefined) return a === b;
	if (a.kind !== b.kind || a.allyId !== b.allyId || a.lootId !== b.lootId || a.targetId !== b.targetId) return false;
	const named = a.allyId !== undefined || a.lootId !== undefined || a.targetId !== undefined;
	return named || a.kind === "regroup" || distance(a.point, b.point) < 1;
}

export interface LootOption {
	readonly id: number;
	readonly kind: LootKind;
	readonly position: Point;
	readonly state: LootState;
}

export interface AllyOption {
	readonly id: string;
	readonly name: string;
	readonly position: Point;
	readonly down: boolean;
	readonly sittingOut: boolean;
}

const LOOT_NAMES: Record<LootKind, string> = { cash: "cash", crate: "crate", jewel: "jewelry" };

export function describeOrder(
	order: CrewOrder,
	loot: ReadonlyArray<LootOption>,
	allies: ReadonlyArray<AllyOption>,
	holdingLoot: boolean,
): string {
	const ally = allies.find((option) => option.id === order.allyId)?.name ?? "them";
	if (order.kind === "rescue") return holdingLoot ? `Rescue ${ally} (drops loot)` : `Rescue ${ally}`;
	if (order.kind === "cover") return `Cover ${ally}`;
	if (order.kind === "collect") {
		return `Collect ${LOOT_NAMES[loot.find((option) => option.id === order.lootId)?.kind ?? "cash"]}`;
	}
	return order.kind === "hold" ? "Hold here" : "Regroup";
}
