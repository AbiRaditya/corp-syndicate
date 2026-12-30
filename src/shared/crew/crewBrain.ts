/**
 * What one crew member does next. Called several times a second with what they
 * can see, and returns a place to go, someone to fight and something to do
 * with their hands. It never touches the world itself.
 */

import { distance, LootState, Point } from "shared/carry/carryRules";
import { MELEE_LEASH, PICKUP_REACH, VAN_REACH } from "shared/config/balance";
import { Mood } from "shared/combat/moods";
import { CrewOrder } from "shared/crew/orders";
import { GUARD_LEASH, GuardStyle } from "shared/crew/traits";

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
	/** How close to the van they can load from. */
	readonly vanReach?: number;
	/** What they hold does not fit any more. */
	readonly vanFull?: boolean;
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
	/** Where to stand between a teammate with full hands and whoever threatens them. */
	readonly shield?: Point;
	/** Where the bell last rang, for a guard on patrol. */
	readonly alarm?: Point;
	/** A teammate who is down and needs carrying, for guards told to rescue. */
	readonly wounded?: { readonly id: string; readonly name: string; readonly position: Point };
	/** A home guard on the ground floor, who leaves their post for a thief close by. */
	readonly guarding?: boolean;
	/** How they keep their post, for whoever has one. */
	readonly style?: GuardStyle;
	/** Where they like to stand, near the post. */
	readonly stand?: Point;
	/** The other guard, when both are on their feet. */
	readonly friend?: Point;
	/** Who the other guard is fighting. */
	readonly shared?: string;
	/** Rivals who have hit one of us. */
	readonly wronged?: ReadonlySet<string>;
	/** Hit a moment ago, so wide awake. */
	readonly stirred?: boolean;
	/** Rivals with loot in their hands, nearest first. */
	readonly thieves?: ReadonlyArray<Point>;
	/** Loot of ours that someone dropped nearby. Only defenders are told about it. */
	readonly loose?: Point;
	/** They share the work with the others, so following means following. Somebody else has been sent. */
	readonly teamwork?: boolean;
	/** Between whoever they protect and the danger. */
	readonly between?: Point;
	/** How far from the Boss they go after a rival, when that is more than usual. */
	readonly leash?: number;
	/** Who the Boss, a teammate or their own task is about: that one first. */
	readonly focus?: string;
}

export type Hands = "take" | "deliver" | "lift" | "drop" | "recover";

export interface CrewDecision {
	readonly goal: Point;
	readonly status: string;
	readonly attackId?: string;
	readonly hands?: Hands;
	/** Who to lift, when nobody ordered it. */
	readonly liftId?: string;
	/** How they stand there while nothing is wrong. */
	readonly mood?: Mood;
	/** Reached this end of the patrol. */
	readonly turn?: boolean;
	/** Shown beside the portrait when an order cannot be carried out. */
	readonly problem?: string;
	/** The order is over, one way or the other: go back to following. */
	readonly finished?: boolean;
}

const COVER_DISTANCE = 7;
const RECOVER_LEASH = 45;
/** With a rival nearer than this to them or to the loot, nobody bends down for it. */
const TIDIES_BEYOND = 16;
/** This near, there is no running away from it. */
const CORNERED = 9;
/** A gun reaches farther, so whoever keeps still starts earlier. */
const WAKES_FOR_A_SHOT = 2;
/** How far from the Boss somebody goes to stop a rival. */
const INTERCEPT_LEASH = 26;
const LIFT_REACH = PICKUP_REACH - 1.5;

function targetInRange(view: CrewView): string | undefined {
	if (view.holding !== "nothing") return undefined;
	const near = view.rivals.filter((rival) => distance(view.self, rival.position) <= view.weaponRange);
	return (near.find((rival) => rival.id === view.focus) ?? near[0])?.id;
}

/** Melee crew may step out to meet someone who comes close to their post. */
function stepOut(view: CrewView, post: Point, leash = MELEE_LEASH): Point | undefined {
	if (!view.melee || view.holding !== "nothing") return undefined;
	return view.rivals.find((rival) => distance(post, rival.position) <= leash)?.position;
}

/** Who a guard goes out to meet, in the way that is like them. */
function meet(view: CrewView, post: Point): Point | undefined {
	const { style, rivals, shared, wronged, friend } = view;
	if (!view.melee || view.holding !== "nothing") return undefined;
	const within = (id: string | undefined, leash: number) =>
		rivals.find((rival) => rival.id === id && distance(post, rival.position) <= leash)?.position;
	if (style?.remembers === true) {
		const culprit = rivals.find((rival) => wronged?.has(rival.id) === true);
		const at = within(culprit?.id, GUARD_LEASH);
		if (at !== undefined) return at;
	}
	if (style?.shares === true) {
		const at = within(shared, style.leash);
		if (at !== undefined) return at;
	}
	// Together or not at all, as long as that does not take them out of their area.
	if (style?.joins === true && friend !== undefined && rivals.size() > 0 && distance(post, friend) <= GUARD_LEASH) {
		const cornered = stepOut(view, view.self, CORNERED);
		if (cornered !== undefined) return cornered;
		return distance(view.self, friend) > MELEE_LEASH ? friend : stepOut(view, post, style.leash);
	}
	return stepOut(view, post, style?.leash ?? GUARD_LEASH);
}

/** Whether somebody who keeps still has a reason not to. */
function isAwake({ style, rivals, alarm, stirred, self: here, melee, thieves }: CrewView): boolean {
	if (style?.wakes === undefined || alarm !== undefined || stirred === true) return true;
	const reach = style.wakes * (melee ? 1 : WAKES_FOR_A_SHOT);
	return rivals.some((rival) => distance(here, rival.position) <= reach) || (thieves?.size() ?? 0) > 0;
}

function deliver(view: CrewView, status: string): CrewDecision {
	if (distance(view.self, view.van) <= (view.vanReach ?? VAN_REACH) - 1) {
		if (view.vanFull === true) return { goal: view.self, status, problem: "No room in the car" };
		// Loading takes a moment, so the order lasts until it is really in there.
		return { goal: view.self, status: "Loading", hands: "deliver" };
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
		return { goal: view.self, status: "That one is taken care of", finished: true };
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
	// Covering somebody who is down helps nobody. Now they are free to carry them out.
	if (ally.down)
		return { goal: ally.position, status: `${ally.name} is down`, problem: `${ally.name} is down`, finished: true };
	if (view.allyLeftVan && distance(ally.position, view.van) <= VAN_REACH) {
		return { goal: view.self, status: `${ally.name} made it`, finished: true };
	}
	const attackId = targetInRange(view);
	const near = distance(view.self, ally.position) <= COVER_DISTANCE;
	const goal = stepOut(view, ally.position) ?? (near ? view.self : ally.position);
	return { goal, status: `Covering ${ally.name}`, attackId };
}

/** In front of somebody with full hands, and at whoever comes for them. Never after a rival who leaves. */
function protect(view: CrewView): CrewDecision {
	const { ally, between, order } = view;
	const attackId = targetInRange(view);
	const name = ally?.name ?? "the Boss";
	return { goal: between ?? ally?.position ?? order.point, status: `Protecting ${name}`, attackId };
}

/** Meet one rival, as long as they are still near. */
function intercept(view: CrewView): CrewDecision {
	const attackId = targetInRange(view);
	const target = view.rivals.find((rival) => rival.id === view.order.targetId);
	const near = target !== undefined && distance(view.formation, target.position) <= (view.leash ?? INTERCEPT_LEASH);
	return { goal: near ? target.position : view.formation, status: near ? "Stopping them" : "With you", attackId };
}

/** A guard told to rescue drops everything for a teammate, and carries them home. */
function carryHome(view: CrewView): CrewDecision | undefined {
	if (view.holding === "person") return deliver(view, "Carrying them home");
	const wounded = view.wounded;
	if (wounded === undefined || view.holding !== "nothing") return undefined;
	const attackId = targetInRange(view);
	if (distance(view.self, wounded.position) <= LIFT_REACH) {
		return { goal: view.self, status: `Lifting ${wounded.name}`, hands: "lift", liftId: wounded.id, attackId };
	}
	return view.routeBlocked ? undefined : { goal: wounded.position, status: `Going to ${wounded.name}`, attackId };
}

/** Back and forth between two corners. A bell or a thief close by comes first. */
function patrol(view: CrewView): CrewDecision {
	const attackId = targetInRange(view);
	const thief = view.thieves?.find((at) => distance(view.self, at) <= GUARD_LEASH);
	if (thief !== undefined) return { goal: thief, status: "Stopping the thief", attackId };
	const rival = meet(view, view.self);
	if (rival !== undefined) return { goal: rival, status: "Seeing them off", attackId };
	if (attackId !== undefined) return { goal: view.self, status: "Seeing them off", attackId };
	if (view.alarm !== undefined && !view.routeBlocked) return { goal: view.alarm, status: "Checking the alarm" };
	const turn = view.routeBlocked || distance(view.self, view.order.point) <= 3;
	return { goal: view.order.point, status: "On patrol", turn };
}

/** With nobody in sight, a guard puts dropped loot back before returning to their place. */
function tidyUp(view: CrewView, post: Point): CrewDecision | undefined {
	const loose = view.loose;
	if (loose === undefined || view.holding !== "nothing") return undefined;
	const near = (at: Point) => view.rivals.some((rival) => distance(rival.position, at) <= TIDIES_BEYOND);
	if (view.rivals.size() > 0 && (view.style?.tidies !== true || near(view.self) || near(loose))) return undefined;
	if (distance(post, loose) > RECOVER_LEASH) return undefined;
	if (distance(view.self, loose) <= LIFT_REACH) {
		return { goal: view.self, status: "Putting it back", hands: "recover" };
	}
	return view.routeBlocked ? undefined : { goal: loose, status: "Getting our loot back" };
}

export function decide(view: CrewView): CrewDecision {
	const decision = carryOut(view);
	const { shield, order } = view;
	// Hold means hold, and whoever shares the work has been given a task that already thinks of this.
	const busy =
		view.teamwork === true ||
		(order.kind === "hold" && view.guarding !== true) ||
		order.kind === "collect" ||
		order.kind === "rescue" ||
		view.holding !== "nothing";
	if (shield === undefined || busy || decision.hands !== undefined) return decision;
	// Someone who protects others leaves their place for a teammate who cannot defend themselves.
	return { goal: shield, status: "Keeping them off", attackId: decision.attackId };
}

/** On their post, in the place and the way that suits them. */
function stayPut({ self: here, order, stand, style, rivals }: CrewView): CrewDecision {
	const goal = stand ?? order.point;
	const there = distance(here, goal) <= 2;
	const still = style?.wakes !== undefined || rivals.size() === 0;
	return { goal, status: there ? "Holding" : "Moving up", mood: there && still ? style?.mood : undefined };
}

function carryOut(view: CrewView): CrewDecision {
	const kind = view.order.kind;
	if (kind === "collect") return collect(view);
	if (kind === "rescue") return rescue(view);
	if (kind === "cover") return cover(view);
	if (kind === "protect") return protect(view);
	if (kind === "intercept") return intercept(view);
	if (kind === "watch" || kind === "repair") {
		const status = kind === "watch" ? "Waiting where it lands" : "Clearing the shutter";
		return { goal: view.order.point, status, attackId: targetInRange(view) };
	}
	const saving = carryHome(view);
	if (saving !== undefined) return saving;
	const tidy = tidyUp(view, kind === "hold" ? view.order.point : kind === "patrol" ? view.self : view.formation);
	if (tidy !== undefined) return tidy;
	if (kind === "patrol") return patrol(view);
	const attackId = targetInRange(view);
	if (kind === "hold") {
		const arrived = distance(view.self, view.order.point) <= 2;
		if (view.routeBlocked && !arrived) {
			return { goal: view.self, status: "Waiting", problem: "Can't get there", attackId };
		}
		if (view.guarding === true) {
			const thief = view.thieves?.find((at) => distance(view.order.point, at) <= GUARD_LEASH);
			if (thief === undefined && !isAwake(view)) return stayPut(view);
			const goal = thief ?? meet(view, view.order.point);
			if (goal !== undefined) return { goal, status: thief ? "Stopping the thief" : "Seeing them off", attackId };
			if (attackId === undefined) return stayPut(view);
		}
		// Anyone else who holds never chases: the goal stays the post whatever is in sight.
		return { goal: view.order.point, status: arrived ? "Holding" : "Moving up", attackId };
	}
	if (view.teamwork === true) return { goal: view.formation, status: "With you", attackId };
	return { goal: stepOut(view, view.formation) ?? view.formation, status: "With you", attackId };
}
