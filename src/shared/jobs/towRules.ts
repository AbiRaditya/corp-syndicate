/** What can happen in the tow yard, apart from the driving itself. */

import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";
import { SHUTTER_TOP } from "shared/jobs/towLayout";

/** The shutter comes down while you make up your mind. */
export const SHUTTER_SECONDS = 11;
export const SHUTTER_WAITS = 1.5;
/** A saloon fits under this. */
export const SALOON_HEIGHT = 5.4;
export const FIXER_SECONDS = 2;

/** How high the shutter hangs this long after it started. */
export function shutterHeight(seconds: number): number {
	return SHUTTER_TOP * math.clamp(1 - (seconds - SHUTTER_WAITS) / SHUTTER_SECONDS, 0, 1);
}

// ── A car on a hook ────────────────────────────────────────────────────────
/** From the wrecker's middle to its hook, and from there to the middle of what hangs on it. */
export const HOOK_BACK = 7;
export const TOW_LENGTH = 7.5;
export const SNAP_REACH = 10;
/** Slow enough to hook something up. */
export const SNAP_SPEED = 7;

export function hookOf(at: Spot, ahead: Spot): Spot {
	return { x: at.x - ahead.x * HOOK_BACK, z: at.z - ahead.z * HOOK_BACK };
}

/** The towed car always points at the hook, and comes along on its own string. */
export function follow(tow: Spot, hook: Spot): Spot {
	const [dx, dz] = [tow.x - hook.x, tow.z - hook.z];
	const far = math.sqrt(dx * dx + dz * dz);
	if (far < 0.01) return { x: hook.x, z: hook.z + TOW_LENGTH };
	return { x: hook.x + (dx / far) * TOW_LENGTH, z: hook.z + (dz / far) * TOW_LENGTH };
}

// ── The patrol ─────────────────────────────────────────────────────────────
export type Lane = "left" | "right";
export interface DecoyPlan {
	/** Which old car rolls best tonight. Both roll. */
	readonly first: Lane;
}
export function planDecoy(rng: Rng): DecoyPlan {
	return { first: rng.nextInteger(0, 1) === 0 ? "left" : "right" };
}
export const DECOY_CARS: Record<Lane, Spot> = { left: { x: -26, z: -44 }, right: { x: 24, z: -48 } };
/** Round the scrap, to where they hit the fence. */
export const DECOY_ROUTES: Record<Lane, ReadonlyArray<Spot>> = {
	left: [DECOY_CARS.left, { x: -26, z: -80 }, { x: -46, z: -108 }],
	right: [DECOY_CARS.right, { x: 24, z: -84 }, { x: 44, z: -104 }],
};
export function crashAt(lane: Lane): Spot {
	const route = DECOY_ROUTES[lane];
	return route[route.size() - 1];
}
export const DECOY_REACH = 13;
export const ROLL_SPEED = 17;
export const PATROL_POST: Spot = { x: 0, z: -124 };
export const PATROL_SPEED = 21;
export const CHASE_SPEED = 29;
/** How long the noise of a crash keeps him looking. */
export const LOOKS_FOR = 7;
/** An engine closer than this he hears, unless something louder is going on. */
export const HEARS = 34;
export const LOUD_ENGINE = 14;
export const LOSES_YOU = 62;
export const CATCHES = 9;

export type PatrolMood = "post" | "to noise" | "looking" | "back" | "chase";

/** Does he turn round? */
export function hears(mood: PatrolMood, far: number, speed: number): boolean {
	if (mood === "chase" || mood === "to noise" || mood === "looking") return false;
	return far < HEARS && math.abs(speed) > LOUD_ENGINE;
}
