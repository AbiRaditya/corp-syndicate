/**
 * What a defense plan looks like on the street: the extra blocks it adds, where
 * posts, corners and alarms are, and whether everything can still be reached.
 */

import { AlarmSite, BarrierSite, CornerId, DefensePlan, PostId } from "shared/defense/plan";
import {
	ATTACK_START,
	Block,
	CRATE_SPOTS,
	DISTRICT_BLOCKS,
	GARAGE_SHUTTERS,
	HOME,
	HOME_RESCUE,
	inFarBay,
	JEWELRY_SPOT,
	LANE_START,
	LOOKOUT_POST,
	Post,
	Rect,
	SAFE_SPOTS,
	Spot,
	TILL_SPOTS,
	VAN_DROP,
	WAREHOUSE_POST,
} from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

export const BARRIERS: Record<BarrierSite, { readonly title: string; readonly area: Rect }> = {
	"road south": { title: "Road, by the clinic", area: { x0: -6, x1: 6, z0: -73, z1: -70 } },
	"road north": { title: "Road, by the garage", area: { x0: -6, x1: 6, z0: -136, z1: -133 } },
	forecourt: { title: "Garage forecourt", area: { x0: -37, x1: -34, z0: -69, z1: -58 } },
	"yard west": { title: "Yard, lane side", area: { x0: -50, x1: -38, z0: -180, z1: -177 } },
	"yard east": { title: "Yard, pool hall side", area: { x0: 38, x1: 50, z0: -180, z1: -177 } },
};
export const BARRIER_SITES: ReadonlyArray<BarrierSite> = [
	"road south",
	"road north",
	"forecourt",
	"yard west",
	"yard east",
];
export const MOST_BARRIERS = 2;
const BARRIER_HEIGHT = 4.5;

/** The freight fence runs across the yard. Its one opening is at the end the Boss picks. */
const FENCE_Z: readonly [number, number] = [-159, -158];
const FENCE_HEIGHT = 6;
export const FENCE_GATES = { lane: { from: -26, to: -8 }, street: { from: 10, to: 28 } } as const;

/** The roof perch looks down on both loading docks. */
export const ROOF_POST: Post = { x: 0, y: 25, z: -198 };
/** Below it, in the yard. */
export const ROOF_FOOT: Spot = { x: 0, z: -188 };

export const POSTS: Record<Exclude<PostId, "perch" | "warehouse">, Post> = {
	safe: { x: 60, y: 0, z: -107 },
	"pool hall till": { x: 44, y: 0, z: -124 },
	"garage till": { x: -40, y: 0, z: -102 },
	"jewelry case": { x: 45, y: 0, z: -100 },
};
export const CORNERS: Record<CornerId, Spot> = {
	"front gate": { x: -10, z: -88 },
	"clinic corner": { x: -84, z: -66 },
	"garage rear": { x: -60, z: -138 },
	yard: { x: 0, z: -186 },
	"pool hall door": { x: 22, z: -106 },
};
/** Crossing one of these rings the bell. */
export const ALARMS: Record<AlarmSite, Rect> = {
	"front entrance": { x0: -20, x1: 30, z0: -82, z1: -76 },
	"garage shutter": { x0: -58, x1: -42, z0: -82, z1: -74 },
};

export function postOf(plan: DefensePlan, post: PostId): Post {
	if (post === "perch") return plan.perch === "roof" ? ROOF_POST : LOOKOUT_POST;
	if (post === "warehouse") return plan.bay === "far" ? inFarBay(WAREHOUSE_POST) : WAREHOUSE_POST;
	return POSTS[post];
}

export function crateSpots(plan: DefensePlan): ReadonlyArray<Spot> {
	return plan.bay === "far" ? CRATE_SPOTS.map(inFarBay) : CRATE_SPOTS;
}

function fence(name: string, x0: number, x1: number, z: readonly [number, number]): Block {
	return { name, look: "metal", x0, x1, z0: z[0], z1: z[1], y0: 0, y1: FENCE_HEIGHT };
}

/** The pieces this plan puts on the street. */
export function planBlocks(plan: DefensePlan): Array<Block> {
	const out = new Array<Block>();
	for (const site of plan.barriers) {
		out.push({ name: "RoadBarrier", look: "concrete", ...BARRIERS[site].area, y0: 0, y1: BARRIER_HEIGHT });
	}
	if (plan.gate !== "open") {
		const { from, to } = FENCE_GATES[plan.gate];
		out.push(fence("FreightFence", -50, -49, [-159, -152]));
		if (from > -49) out.push(fence("FreightFence", -49, from, FENCE_Z));
		out.push(fence("FreightFence", to, 86, FENCE_Z));
	}
	return out;
}

/** Low walls on the warehouse roof, for a lookout who watches the docks. */
export const ROOF_PERCH: ReadonlyArray<Block> = [
	{ name: "RoofPerch", look: "metal", x0: -10, x1: 10, y0: 25, y1: 27, z0: -195.6, z1: -195 },
	{ name: "RoofPerch", look: "metal", x0: -10, x1: -9.4, y0: 25, y1: 27, z0: -202, z1: -195.6 },
	{ name: "RoofPerch", look: "metal", x0: 9.4, x1: 10, y0: 25, y1: 27, z0: -202, z1: -195.6 },
];

/** Whether a block stands in this plan: the road perch goes away when the lookout is on the roof. */
export function standsIn(plan: DefensePlan, hasPerch: boolean, block: Block): boolean {
	return block.name.sub(1, 7) !== "Lookout" || (hasPerch && plan.perch === "road");
}

/** Everything solid, with the garage shut unless told otherwise. */
export function solidBlocks(plan: DefensePlan, garageOpen: boolean): Array<Block> {
	const out = DISTRICT_BLOCKS.filter((block) => standsIn(plan, true, block));
	for (const block of planBlocks(plan)) out.push(block);
	if (!garageOpen) for (const block of GARAGE_SHUTTERS) out.push(block);
	return out;
}

/** Every spot an attacker may need to get to. */
export function targetsOf(plan: DefensePlan): Array<Spot> {
	return [...SAFE_SPOTS, JEWELRY_SPOT, TILL_SPOTS["pool hall"], ...crateSpots(plan)];
}

/** Close off one way in at a time to prove the other still works. */
const STREET_CLOSED: Rect = { x0: -21, x1: 30, z0: -128, z1: -112 };
const LANE_CLOSED: Rect = { x0: -98, x1: -76, z0: -128, z1: -112 };

/** Why this plan cannot be published, in words for the Boss, or undefined when it is fine. */
export function planProblem(plan: DefensePlan): string | undefined {
	if (plan.barriers.size() > MOST_BARRIERS) return "You have two barriers";
	for (let i = 0; i < plan.barriers.size(); i++) {
		if (BARRIERS[plan.barriers[i]] === undefined) return "That isn't a building site";
		if (plan.barriers.indexOf(plan.barriers[i]) !== i) return "Two barriers can't stand in the same place";
	}
	const [first, second] = plan.guards;
	const sameHold =
		first.order.kind === "hold" && second.order.kind === "hold" && first.order.post === second.order.post;
	if (sameHold) return "Two guards can't hold the same post";
	for (const { order } of plan.guards) {
		if (order.kind === "patrol" && order.from === order.to) return "A patrol needs two different corners";
	}
	const blocks = solidBlocks(plan, false);
	const lane = new RouteMap(blocks, [STREET_CLOSED]);
	const street = new RouteMap(blocks, [LANE_CLOSED]);
	const byLane = lane.distancesFrom(LANE_START);
	const byStreet = street.distancesFrom(ATTACK_START);
	for (const spot of crateSpots(plan)) {
		if (!byLane.has(lane.cellAt(spot))) return "The service lane has to stay open";
		if (!byStreet.has(street.cellAt(spot))) return "The main road has to stay open";
	}
	const all = new RouteMap(blocks);
	const fromVan = all.distancesFrom(VAN_DROP);
	for (const spot of [...targetsOf(plan), HOME, HOME_RESCUE, LANE_START, ...cornersOf(plan)]) {
		if (!fromVan.has(all.cellAt(spot))) return "Everything has to be reachable from the van";
	}
	return undefined;
}

function cornersOf(plan: DefensePlan): Array<Spot> {
	const out = new Array<Spot>();
	for (const { order } of plan.guards) {
		if (order.kind === "patrol") out.push(CORNERS[order.from], CORNERS[order.to]);
	}
	return out;
}
