/**
 * What one crew member does next. Called several times a second with what they
 * can see, and returns a place to go, someone to fight and something to do
 * with their hands. It never touches the world itself.
 */

import { distance, LootState, Point } from "shared/carry/carryRules";
import { MELEE_LEASH, PICKUP_REACH, VAN_REACH } from "shared/config/balance";
import { CrewOrder } from "shared/crew/orders";

export interface CrewView {
	readonly self: Point;
	readonly order: CrewOrder;
	readonly holding: "nothing" | "loot" | "person";
	/** Where this member stands when following the Boss. */
	readonly formation: Point;
	/** Rivals this member can actually see, nearest first. */
	readonly rivals: ReadonlyArray<{ readonly id: string; readonly position: Point }>;
	readonly weaponRange: number;
	readonly melee: boolean;
	readonly van: Point;
	readonly loot?: { readonly position: Point; readonly state: LootState; readonly mine: boolean };
	readonly ally?: {
		readonly name: string;
		readonly position: Point;
		readonly down: boolean;
		readonly sittingOut: boolean;
		readonly carriedByOther: boolean;
	};
	/** The covered ally has been away from the van, so reaching it means something. */
	readonly allyLeftVan: boolean;
	readonly routeBlocked: boolean;
}

export type Hands = "take" | "deliver" | "lift" | "drop";

export interface CrewDecision {
	readonly goal: Point;
	readonly status: string;
	readonly attackId?: string;
	readonly hands?: Hands;
	/** Shown beside the portrait when an order cannot be carried out. */
	readonly problem?: string;
	/** The order is over, one way or the other: go back to following. */
	readonly finished?: boolean;
}

const COVER_DISTANCE = 7;
const LIFT_REACH = PICKUP_REACH - 1.5;

function targetInRange(view: CrewView): string | undefined {
	if (view.holding !== "nothing") return undefined;
	return view.rivals.find((rival) => distance(view.self, rival.position) <= view.weaponRange)?.id;
}

/** Melee crew may step out to meet someone who comes close to their post. */
function stepOut(view: CrewView, post: Point): Point | undefined {
	if (!view.melee || view.holding !== "nothing") return undefined;
	return view.rivals.find((rival) => distance(post, rival.position) <= MELEE_LEASH)?.position;
}

function deliver(view: CrewView, status: string): CrewDecision {
	if (distance(view.self, view.van) <= VAN_REACH - 1) {
		return { goal: view.self, status: "Loaded", hands: "deliver", finished: true };
	}
	if (view.routeBlocked) return { goal: view.self, status, problem: "Route blocked" };
	return { goal: view.van, status };
}

function collect(view: CrewView): CrewDecision {
	const loot = view.loot;
	if (view.holding === "person")
		return { goal: view.self, status: "Hands full", problem: "Hands full", finished: true };
	if (view.holding === "loot") return deliver(view, "Bringing it to the van");
	if (loot === undefined || loot.state === "delivered")
		return { goal: view.self, status: "Already gone", finished: true };
	if (loot.state === "carried") {
		return { goal: view.self, status: "Too late", problem: "Someone else has it", finished: true };
	}
	const attackId = targetInRange(view);
	if (distance(view.self, loot.position) <= LIFT_REACH) {
		return { goal: view.self, status: "Picking it up", hands: "take", attackId };
	}
	if (view.routeBlocked) return { goal: view.self, status: "Waiting", problem: "Route blocked", attackId };
	return { goal: loot.position, status: "Going for the loot", attackId };
}

function rescue(view: CrewView): CrewDecision {
	const ally = view.ally;
	if (view.holding === "loot") return { goal: view.self, status: "Dropping the loot", hands: "drop" };
	if (view.holding === "person") return deliver(view, "Carrying them out");
	if (ally === undefined || ally.sittingOut || !ally.down)
		return { goal: view.self, status: "They're safe", finished: true };
	if (ally.carriedByOther) return { goal: view.self, status: "They're being carried", finished: true };
	const attackId = targetInRange(view);
	if (distance(view.self, ally.position) <= LIFT_REACH) {
		return { goal: view.self, status: `Lifting ${ally.name}`, hands: "lift", attackId };
	}
	if (view.routeBlocked) return { goal: view.self, status: "Waiting", problem: "Can't reach them", attackId };
	return { goal: ally.position, status: `Going to ${ally.name}`, attackId };
}

function cover(view: CrewView): CrewDecision {
	const ally = view.ally;
	if (ally === undefined || ally.sittingOut) return { goal: view.self, status: "Nobody to cover", finished: true };
	if (ally.down) return { goal: ally.position, status: `${ally.name} is down`, problem: `${ally.name} is down` };
	if (view.allyLeftVan && distance(ally.position, view.van) <= VAN_REACH) {
		return { goal: view.self, status: `${ally.name} made it`, finished: true };
	}
	const attackId = targetInRange(view);
	const near = distance(view.self, ally.position) <= COVER_DISTANCE;
	const goal = stepOut(view, ally.position) ?? (near ? view.self : ally.position);
	return { goal, status: `Covering ${ally.name}`, attackId };
}

export function decide(view: CrewView): CrewDecision {
	const kind = view.order.kind;
	if (kind === "collect") return collect(view);
	if (kind === "rescue") return rescue(view);
	if (kind === "cover") return cover(view);
	const attackId = targetInRange(view);
	if (kind === "hold") {
		const arrived = distance(view.self, view.order.point) <= 2;
		if (view.routeBlocked && !arrived) {
			return { goal: view.self, status: "Waiting", problem: "Can't get there", attackId };
		}
		// Holding never chases: the goal stays the post whatever is in sight.
		return { goal: view.order.point, status: arrived ? "Holding" : "Moving up", attackId };
	}
	return { goal: stepOut(view, view.formation) ?? view.formation, status: "With you", attackId };
}
