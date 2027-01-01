/** Where there is room in the pool hall, and which way somebody has to look. */

import { distance, Point } from "shared/carry/carryRules";
import { BENCH, ENTRANCE, HALL, HALL_SPOTS, HallSpot, LISTENERS, YARD_CORNER } from "shared/family/home/spots";

/** Elbow to elbow, but not on anybody's toes. */
export const BESIDE = 3.4;
/** Nobody stands closer than this to somebody else. */
export const ELBOWS = 2.3;
/** The Boss gets a little more room. */
export const BOSS_ROOM = 5.5;

/** Everything that takes up room: who stands where, and where the Boss is. */
export interface Crowd {
	readonly guests: ReadonlyArray<{ readonly id: number; readonly at: Point; readonly spot?: string }>;
	readonly boss?: { readonly at: Point };
}

export function facingTo(from: Point, to: Point): number {
	return math.deg(math.atan2(to.x - from.x, from.z - to.z));
}

/** In the direction they look, or behind them when it is negative. */
export function ahead({ at, facing }: { readonly at: Point; readonly facing: number }, far: number): Point {
	const angle = math.rad(facing);
	return { x: at.x + math.sin(angle) * far, z: at.z - math.cos(angle) * far };
}

export function isInHall({ x, z }: Point): boolean {
	return x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1;
}

/** Tables, the counter, the bench, the piano, two chairs, the jukebox, the plant, the bin and the camera, with room for somebody's hips. Then what hangs in the yard. */
const FURNITURE: ReadonlyArray<readonly [number, number, number, number]> = [
	[44, 50, -94, -84],
	[58, 64, -94, -84],
	[36, 54, -135, -132],
	[34, 41, -81, -78],
	[42.7, 47.7, -80.6, -78],
	[66, 82, -80, -78],
	[80.5, 84, -111, -103],
	[62, 66, -115, -111],
	[32, 34.6, -97.8, -94.6],
	[80.6, 83.6, -127.4, -124.6],
	[32, 34.8, -132.6, -130.6],
	[68.9, 70.3, -97.3, -95.9],
	[78.6, 80.6, -142.5, -140.5],
	[84.2, 86, -150.6, -148.6],
];
const HIPS = 1.1;

export function isClear({ x, z }: Point): boolean {
	const { x0, x1, z0, z1 } = z < HALL.z0 ? YARD_CORNER : HALL;
	if (x < x0 + HIPS || x > x1 - HIPS || z < z0 + HIPS || z > z1 - HIPS) return false;
	// Both doors stay open, whoever feels like leaning there.
	if (distance({ x, z }, ENTRANCE) < 8 || (z < -128 && z > -142 && x > 57 && x < 75)) return false;
	return !FURNITURE.some(([a, b, c, d]) => x > a - HIPS && x < b + HIPS && z > c - HIPS && z < d + HIPS);
}

export function spotOf(id: string | undefined): HallSpot | undefined {
	if (id === undefined) return undefined;
	const isIt = (each: HallSpot) => each.id === id;
	return HALL_SPOTS.find(isIt) ?? BENCH.find(isIt) ?? LISTENERS.find(isIt);
}

/** Where somebody is going to be, when they are on their way. */
export function whereTo({ at, spot }: { readonly at: Point; readonly spot?: string }): Point {
	return spotOf(spot) ?? at;
}

export function hasRoom(at: Point, me: number, { guests, boss }: Crowd): boolean {
	if (boss !== undefined && distance(boss.at, at) < BOSS_ROOM - 1.5) return false;
	return guests.every((each) => each.id === me || distance(whereTo(each), at) >= ELBOWS);
}

/** A free place next to somebody, or nothing when they are hemmed in. Their own side first. */
export function beside(
	me: { readonly id: number; readonly at: Point },
	to: Point,
	crowd: Crowd,
	far: number,
): Point | undefined {
	const start = math.atan2(me.at.z - to.z, me.at.x - to.x);
	for (let i = 0; i < 12; i++) {
		const turn = math.ceil(i / 2) * (i % 2 === 0 ? 1 : -1) * math.rad(30);
		const at = { x: to.x + math.cos(start + turn) * far, z: to.z + math.sin(start + turn) * far };
		if (isClear(at) && hasRoom(at, me.id, crowd)) return at;
	}
	return undefined;
}

/** What the Boss is standing at, if it is anything. */
export function nearestSpot(at: Point): HallSpot | undefined {
	let best: HallSpot | undefined;
	for (const spot of HALL_SPOTS) {
		if (distance(spot, at) > 9 || spot.kind === "pace") continue;
		if (best === undefined || distance(spot, at) < distance(best, at)) best = spot;
	}
	return best;
}
