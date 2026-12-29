/** The last stand: Silas and his Tollmen against the family's own defense. */

import { ATTACK_START, HOME, LANE_START, Spot } from "shared/world/districtLayout";

export const STAND_START = HOME;
export const LEDGER_SPOT: Spot = { x: 54, z: -107 };
export const STAND_SECONDS = 90;
/** Silas and the second runner come through the service lane this long after the first pair. */
export const SECOND_PAIR_AT = 45;
/** The garage light gives them away this much earlier. */
export const LIGHT_AT = 40;
export const BELL_MARK_SECONDS = 3;

export const FIRST_PAIR: ReadonlyArray<Spot> = [ATTACK_START, { x: ATTACK_START.x - 5, z: ATTACK_START.z }];
export const SECOND_PAIR: ReadonlyArray<Spot> = [LANE_START, { x: LANE_START.x + 5, z: LANE_START.z }];

export type Approach = "road" | "lane";
/** What a guard has to be near to count as holding that way. */
export const APPROACHES: Record<Approach, ReadonlyArray<Spot>> = {
	road: [
		{ x: 0, z: -95 },
		{ x: 22, z: -106 },
		{ x: 0, z: -89 },
	],
	lane: [
		{ x: -60, z: -138 },
		{ x: -84, z: -100 },
		{ x: -32, z: -100 },
		{ x: 0, z: -186 },
	],
};
/** Where Silas stands to keep a way open for his runner. */
export const SCREENS: Record<Approach | "safe", Spot> = {
	road: { x: 18, z: -108 },
	lane: { x: 66, z: -142 },
	safe: { x: 50, z: -107 },
};

function gapTo(at: Spot, spots: ReadonlyArray<Spot>): number {
	let best = math.huge;
	for (const { x, z } of spots) best = math.min(best, math.sqrt((at.x - x) ** 2 + (at.z - z) ** 2));
	return best;
}

export function approachOf(at: Spot): Approach {
	return gapTo(at, APPROACHES.road) <= gapTo(at, APPROACHES.lane) ? "road" : "lane";
}

/** He goes where fewer guards are standing, through the lane when it's even, and straight for the safe when nobody is. */
export function silasGoes(guards: ReadonlyArray<Spot>): Approach | "safe" {
	if (guards.size() === 0) return "safe";
	const road = guards.filter((each) => approachOf(each) === "road").size();
	return road < guards.size() - road ? "road" : "lane";
}

// ── Looking around ─────────────────────────────────────────────────────────

/** From the safe to the van, either way. */
export const RUNS: Record<Approach, ReadonlyArray<Spot>> = {
	road: [
		{ x: 40, z: -106 },
		{ x: 24, z: -106 },
		{ x: 20, z: -74 },
		{ x: 9, z: -61 },
	],
	lane: [
		{ x: 66, z: -128 },
		{ x: 66, z: -144 },
		{ x: 10, z: -152 },
		{ x: -38, z: -154 },
		{ x: -38, z: -138 },
		{ x: -87, z: -138 },
		{ x: -87, z: -64 },
		{ x: -30, z: -66 },
		{ x: 9, z: -61 },
	],
};
/** The first corner on each way where nobody in front of the house can see you any more. */
export const BLIND_CORNERS: Record<Approach, Spot> = {
	road: { x: 22, z: -84 },
	lane: { x: -87, z: -130 },
};

export function otherWay(way: Approach): Approach {
	return way === "road" ? "lane" : "road";
}

/** Which way somebody has set out, once they are far enough out of the door to tell. */
export function wayTaken(at: Spot): Approach | undefined {
	if (at.x < 29) return "road";
	return at.z < -138 ? "lane" : undefined;
}
