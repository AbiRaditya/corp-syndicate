/** Turning "that recruit, over there" into one of the GDD's five orders. */

import { distance, LootKind, LootState, Point } from "shared/carry/carryRules";
import { ORDER_SNAP } from "shared/config/balance";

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

function nearest<T extends { readonly position: Point }>(point: Point, options: ReadonlyArray<T>): T | undefined {
	let best: T | undefined;
	for (const option of options) {
		const gap = distance(point, option.position);
		if (gap <= ORDER_SNAP && (best === undefined || gap < distance(point, best.position))) best = option;
	}
	return best;
}

/** A person who is down comes first, then loot, then someone to protect, then the ground itself. */
export function orderFromPoint(
	recruitId: string,
	point: Point,
	loot: ReadonlyArray<LootOption>,
	allies: ReadonlyArray<AllyOption>,
): CrewOrder {
	const others = allies.filter((ally) => ally.id !== recruitId && !ally.sittingOut);
	const downed = nearest(
		point,
		others.filter((ally) => ally.down),
	);
	if (downed !== undefined) return { kind: "rescue", point, allyId: downed.id };
	const item = nearest(
		point,
		loot.filter((option) => option.state === "home" || option.state === "dropped"),
	);
	if (item !== undefined) return { kind: "collect", point, lootId: item.id };
	const friend = nearest(
		point,
		others.filter((ally) => !ally.down),
	);
	if (friend !== undefined) return { kind: "cover", point, allyId: friend.id };
	return { kind: "hold", point };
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
