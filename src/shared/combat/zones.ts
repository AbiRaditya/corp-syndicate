/** Where fighting is allowed, in one district's own coordinates. */

import { Point } from "shared/carry/carryRules";
import { DISTRICT_BOUNDS, Rect, ROUTE_AREAS } from "shared/world/districtLayout";

const PROTECTED: ReadonlyArray<Rect> = [ROUTE_AREAS.garden];

function inside(rect: Rect, at: Point): boolean {
	return at.x >= rect.x0 && at.x <= rect.x1 && at.z >= rect.z0 && at.z <= rect.z1;
}

/** Does the straight line from a to b touch the rectangle? */
export function crosses(rect: Rect, a: Point, b: Point): boolean {
	let enter = 0;
	let leave = 1;
	const clip = (start: number, delta: number, low: number, high: number): boolean => {
		if (delta === 0) return start >= low && start <= high;
		const t0 = (low - start) / delta;
		const t1 = (high - start) / delta;
		enter = math.max(enter, math.min(t0, t1));
		leave = math.min(leave, math.max(t0, t1));
		return enter <= leave;
	};
	return clip(a.x, b.x - a.x, rect.x0, rect.x1) && clip(a.z, b.z - a.z, rect.z0, rect.z1);
}

export function isCombatSpot(at: Point): boolean {
	return inside(DISTRICT_BOUNDS, at) && PROTECTED.every((rect) => !inside(rect, at));
}

/** Both ends in the fight, and nothing protected in between. */
export function attackAllowed(from: Point, to: Point): boolean {
	return isCombatSpot(from) && isCombatSpot(to) && PROTECTED.every((rect) => !crosses(rect, from, to));
}
