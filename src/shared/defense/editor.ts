/**
 * What the district screens work out before drawing anything: what is still
 * locked, how a tap changes a plan, and where everything goes on the map.
 */

import { CORNERS, MOST_BARRIERS, postOf } from "shared/defense/layout";
import { BarrierSite, CornerId, DefensePlan, GuardOrder, GuardPlan, POST_LIST, PostId } from "shared/defense/plan";
import { usablePost } from "shared/defense/sheet";
import { assignedTo, openAreas, titleCase } from "shared/family/familyRules";
import { listNames } from "shared/family/familyText";
import { Area, FamilyState } from "shared/family/familyTypes";
import { Block, DISTRICT_BLOCKS, DISTRICT_BOUNDS, Rect, Spot } from "shared/world/districtLayout";

// ── What is locked ─────────────────────────────────────────────────────────

/** Why an area cannot be fought for yet, or undefined when it can, or is theirs already. */
export function areaLock(state: FamilyState, area: Area): string | undefined {
	if (state.areas[area] === true) return undefined;
	if (!state.opened) return "Finish your first Payroll Run";
	if (state.freeHires > 0) return "Hire your free founders first";
	const open = openAreas(state);
	return open.includes(area) ? undefined : `Take ${open.map(titleCase).join(" and ")} first`;
}

/** Who fights beside the Boss for an area: guards in the last stand, the field crew everywhere else. */
export function companyText(state: FamilyState, area: Area): string {
	const lastStand = area === "viaduct crossing";
	const crew = assignedTo(state, lastStand ? "guard" : "field");
	if (crew.size() === 0) return lastStand ? "Nobody is on guard, so you fight alone" : "You go alone";
	const names = listNames(crew.map((each) => each.name));
	const one = crew.size() === 1;
	if (lastStand) return `${names} ${one ? "fights" : "fight"} beside you`;
	return `${names} ${one ? "comes" : "come"} along`;
}

export type Piece = "barriers" | "fence" | "bay" | "perch";

/** Why the family cannot move this piece yet. */
export function pieceLock(state: FamilyState, piece: Piece): string | undefined {
	if (piece === "barriers") return state.areas["garage row"] === true ? undefined : "Take Garage Row first";
	if (piece === "fence") return state.areas["freight yard"] === true ? undefined : "Take Freight Yard first";
	if (piece === "bay") return state.built.warehouse === true ? undefined : "Build the warehouse loading bay first";
	return state.built.lookout === true ? undefined : "Build the observation post first";
}

/** Why nobody can be sent to this post yet: a raid would put them somewhere else. */
export function postLock(state: FamilyState, post: PostId): string | undefined {
	if (usablePost(post, state.built) === post) return undefined;
	return post === "perch" ? pieceLock(state, "perch") : "Improve the garage first";
}

// ── Changing a plan ────────────────────────────────────────────────────────

/** Which of the two home guards. */
export type GuardIndex = 0 | 1;

/** Put a barrier up, or take it down. Nothing happens when both are already standing elsewhere. */
export function toggleBarrier(plan: DefensePlan, site: BarrierSite): DefensePlan {
	if (plan.barriers.includes(site)) return { ...plan, barriers: plan.barriers.filter((each) => each !== site) };
	return plan.barriers.size() < MOST_BARRIERS ? { ...plan, barriers: [...plan.barriers, site] } : plan;
}

export function withGuard(plan: DefensePlan, index: GuardIndex, changes: Partial<GuardPlan>): DefensePlan {
	const [first, second] = plan.guards;
	return {
		...plan,
		guards: index === 0 ? [{ ...first, ...changes }, second] : [first, { ...second, ...changes }],
	};
}

/** A first order to adjust: the first post that is free, or a walk up the main road. */
export function freshOrder(
	state: FamilyState,
	plan: DefensePlan,
	index: GuardIndex,
	kind: GuardOrder["kind"],
): GuardOrder {
	if (kind === "patrol") return { kind, from: "front gate", to: "yard" };
	const other = plan.guards[index === 0 ? 1 : 0].order;
	const taken = other.kind === "hold" ? other.post : undefined;
	return { kind, post: POST_LIST.find((post) => post !== taken && postLock(state, post) === undefined)! };
}

/** Walk to this corner too. The one tapped longest ago drops out, so there are always two different ones. */
export function walkTo(order: GuardOrder & { readonly kind: "patrol" }, corner: CornerId): GuardOrder {
	if (corner === order.from || corner === order.to) return order;
	return { kind: "patrol", from: order.to, to: corner };
}

function sameOrder(a: GuardOrder, b: GuardOrder): boolean {
	if (a.kind === "hold") return b.kind === "hold" && a.post === b.post;
	return b.kind === "patrol" && a.from === b.from && a.to === b.to;
}

export function samePlan(a: DefensePlan, b: DefensePlan): boolean {
	return (
		a.barriers.size() === b.barriers.size() &&
		a.barriers.every((site) => b.barriers.includes(site)) &&
		a.gate === b.gate &&
		a.bay === b.bay &&
		a.perch === b.perch &&
		a.alarm === b.alarm &&
		a.guards.every(
			(guard, index) =>
				guard.rescues === b.guards[index].rescues && sameOrder(guard.order, b.guards[index].order),
		)
	);
}

/** Whether a plan is the one defending the block, a saved draft, or neither yet. */
export function planStatus(state: FamilyState, plan: DefensePlan): "live" | "draft" | "unsaved" {
	if (!samePlan(plan, state.draft ?? state.defense)) return "unsaved";
	return samePlan(plan, state.defense) ? "live" : "draft";
}

// ── The map ────────────────────────────────────────────────────────────────

const { x0: LEFT, x1: RIGHT, z0: TOP, z1: BOTTOM } = DISTRICT_BOUNDS;
/** How wide the map is for its height. */
export const MAP_SHAPE = (RIGHT - LEFT) / (BOTTOM - TOP);

/** A place on the map as shares of its width and height, with the entrance at the bottom. */
export interface MapPoint {
	readonly x: number;
	readonly y: number;
}

export interface MapBox extends MapPoint {
	readonly width: number;
	readonly height: number;
}

export function pointOnMap(spot: Spot): MapPoint {
	return { x: (spot.x - LEFT) / (RIGHT - LEFT), y: (spot.z - TOP) / (BOTTOM - TOP) };
}

export function boxOnMap(area: Rect): MapBox {
	return {
		...pointOnMap({ x: area.x0, z: area.z0 }),
		width: (area.x1 - area.x0) / (RIGHT - LEFT),
		height: (area.z1 - area.z0) / (BOTTOM - TOP),
	};
}

export function middleOf(area: Rect): Spot {
	return { x: (area.x0 + area.x1) / 2, z: (area.z0 + area.z1) / 2 };
}

export interface MapBlock {
	readonly block: Block;
	readonly layer: "street" | "floor" | "wall";
}

/** Anything smaller, in square studs, would only be a speck. */
const SPECK = 20;
const OVERHEAD = 5;
/** Furniture lower than this is left out: people see and shoot over it. */
const LOW = 4;

function mapLayer(block: Block): MapBlock["layer"] | undefined {
	if (block.name === "Ground") return undefined;
	if ((block.x1 - block.x0) * (block.z1 - block.z0) < SPECK) return undefined;
	if (block.y1 < 1) return "street";
	// Seen from above, a roof shows which walls belong together.
	if (block.look === "roof") return "floor";
	return block.y0 < OVERHEAD && block.y1 >= LOW ? "wall" : undefined;
}

function readMap(): Array<MapBlock> {
	const out = new Array<MapBlock>();
	for (const block of DISTRICT_BLOCKS) {
		const layer = mapLayer(block);
		if (layer !== undefined) out.push({ block, layer });
	}
	return out;
}

/** The district from above, without the ground itself. */
export const MAP_BLOCKS: ReadonlyArray<MapBlock> = readMap();

export interface GuardMark {
	/** One post, or the two ends of a walk. */
	readonly stops: ReadonlyArray<Spot>;
	/** Where their number goes. */
	readonly at: Spot;
}

/** How far along the walk each guard's number goes, so two guards on one walk can both be read. */
const ALONG = [0.4, 0.2];

export function guardMark(plan: DefensePlan, index: GuardIndex, built: Record<string, boolean>): GuardMark {
	const { order } = plan.guards[index];
	if (order.kind === "hold") {
		const { x, z } = postOf(plan, usablePost(order.post, built));
		return { stops: [{ x, z }], at: { x, z } };
	}
	const from = CORNERS[order.from];
	const to = CORNERS[order.to];
	const share = ALONG[index];
	return { stops: [from, to], at: { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share } };
}

/** A straight line between two places: its middle, its length as a share of the map's width, and its turn in degrees. */
export function lineOnMap(from: Spot, to: Spot): MapPoint & { readonly length: number; readonly turn: number } {
	const [dx, dz] = [to.x - from.x, to.z - from.z];
	return {
		...pointOnMap({ x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }),
		length: math.sqrt(dx * dx + dz * dz) / (RIGHT - LEFT),
		turn: math.deg(math.atan2(dz, dx)),
	};
}
