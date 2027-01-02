/** Cars and walls seen from above: what touches what, and what stands between two spots. */

import { Rect, Spot } from "shared/world/districtLayout";

/** Something on wheels from above. `yaw` as in shared/sim/carMotion: 0 looks towards -z. */
export interface Box {
	readonly at: Spot;
	readonly yaw: number;
	/** From the middle to either end, and to either side. */
	readonly long: number;
	readonly wide: number;
}

/** The size of every car, a little inside its paint. */
export const CAR_LONG = 5.6;
export const CAR_WIDE = 2.6;

export function carBox(at: Spot, yaw: number): Box {
	return { at, yaw, long: CAR_LONG, wide: CAR_WIDE };
}

export function ahead(yaw: number): Spot {
	return { x: -math.sin(yaw), z: -math.cos(yaw) };
}

export function yawOf(way: Spot): number {
	return math.atan2(-way.x, -way.z);
}

/** A spot as the car sees it: how far ahead of it, and how far to its right. */
export function seenFrom(at: Spot, yaw: number, spot: Spot): { readonly front: number; readonly right: number } {
	const [dx, dz] = [spot.x - at.x, spot.z - at.z];
	const way = ahead(yaw);
	return { front: dx * way.x + dz * way.z, right: -dx * way.z + dz * way.x };
}

export interface Push {
	/** The way out for the first of the two, and how deep it is in. */
	readonly x: number;
	readonly z: number;
	readonly depth: number;
}

function reachAlong({ yaw, long, wide }: Box, x: number, z: number): number {
	const way = ahead(yaw);
	return long * math.abs(way.x * x + way.z * z) + wide * math.abs(-way.z * x + way.x * z);
}

/** The shortest way to get `a` out of `b`. Undefined when they do not touch. */
export function overlap(a: Box, b: Box): Push | undefined {
	const [dx, dz] = [a.at.x - b.at.x, a.at.z - b.at.z];
	const far = a.long + a.wide + b.long + b.wide;
	if (dx * dx + dz * dz > far * far) return undefined;
	let best: Push | undefined;
	for (const yaw of [a.yaw, b.yaw]) {
		const way = ahead(yaw);
		for (const [x, z] of [
			[way.x, way.z],
			[-way.z, way.x],
		]) {
			const off = dx * x + dz * z;
			const depth = reachAlong(a, x, z) + reachAlong(b, x, z) - math.abs(off);
			if (depth <= 0) return undefined;
			const sign = off < 0 ? -1 : 1;
			if (best === undefined || depth < best.depth) best = { x: x * sign, z: z * sign, depth };
		}
	}
	return best;
}

export function rectBox({ x0, x1, z0, z1 }: Rect): Box {
	return { at: { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, yaw: 0, long: (z1 - z0) / 2, wide: (x1 - x0) / 2 };
}

/** Whether a straight line goes through a rect that is `by` wider on every side. */
export function crosses(from: Spot, to: Spot, { x0, x1, z0, z1 }: Rect, by = 0): boolean {
	let [enters, leaves] = [0, 1];
	for (const [start, way, low, high] of [
		[from.x, to.x - from.x, x0 - by, x1 + by],
		[from.z, to.z - from.z, z0 - by, z1 + by],
	]) {
		if (math.abs(way) < 1e-6) {
			if (start <= low || start >= high) return false;
			continue;
		}
		const [a, b] = [(low - start) / way, (high - start) / way];
		enters = math.max(enters, math.min(a, b));
		leaves = math.min(leaves, math.max(a, b));
		if (enters >= leaves) return false;
	}
	return true;
}

export function isOpen(from: Spot, to: Spot, walls: ReadonlyArray<Rect>, by = 0): boolean {
	return !walls.some((wall) => crosses(from, to, wall, by));
}

/** Where somebody steps to when something comes down on them: just beside it, the shortest way first, then further off. */
export function asideOf(under: Rect, { x, z }: Spot, room: number): Array<Spot> {
	const out = new Array<Spot>();
	for (const more of [0, 3, 6]) {
		const by = room + more;
		const sides: Array<Spot> = [
			{ x: under.x0 - by, z },
			{ x: under.x1 + by, z },
			{ x, z: under.z0 - by },
			{ x, z: under.z1 + by },
		];
		const far = (spot: Spot) => math.abs(spot.x - x) + math.abs(spot.z - z);
		sides.sort((a, b) => far(a) < far(b));
		for (const side of sides) out.push(side);
	}
	return out;
}
