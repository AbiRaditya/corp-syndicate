/**
 * Payroll Run, "Shift change": three lanes of lunch carts roll along the
 * street past two checkers. Each checker looks into one lane at a time.
 */

import { Rng } from "shared/rng";
import { Post, Spot } from "shared/world/districtLayout";

/** From north to south. */
export const LANE_Z: ReadonlyArray<number> = [-29, -21, -13];
/** The carts come out of gate 2 and end at the canteen tent, right beside the car. */
export const CARTS_FROM = -72;
export const CARTS_TO = 18;
/** Slower than a walk, so there is time to go round and push. */
export const CART_SPEED = 5;
/** Between carts in one lane. The lanes are staggered, so there is always a gap to slip into. */
export const CART_GAP = 18;
export const STAGGER: ReadonlyArray<number> = [0, 6, 12];
/** How far ahead of the push the cart settles into its new lane. */
export const SLIP = 5;

export const SHIFT_START: Spot = { x: -44, z: -6 };
export const CHECKPOINTS: ReadonlyArray<number> = [-32, -4];
/** A cart is in view for this far on either side of the checkpoint. */
export const VIEW = 4;
export const CHECKERS: ReadonlyArray<Post> = [
	{ x: -32, y: 0, z: -39 },
	{ x: 6, y: 0, z: -37 },
];
export const TENT: Spot = { x: 25, z: -21 };

/** Longer than a cart takes to pass, so a watchful Boss always finds a lane nobody looks into. */
export const LOOK_SECONDS = 2.4;
const LOOKS = 40;

/** Which lane a checker looks into, look by look. Never the same twice running. */
export function lookPattern(rng: Rng): ReadonlyArray<number> {
	const out = new Array<number>();
	let lane = rng.nextInteger(0, 2);
	for (let i = 0; i < LOOKS; i++) {
		out.push(lane);
		lane = (lane + rng.nextInteger(1, 2)) % 3;
	}
	return out;
}

export function watchedLane(pattern: ReadonlyArray<number>, seconds: number): number {
	return pattern[math.floor(math.max(0, seconds) / LOOK_SECONDS) % pattern.size()];
}

/** Where they look next, shown on the lamps before they do. */
export function nextLane(pattern: ReadonlyArray<number>, seconds: number): number {
	return watchedLane(pattern, seconds + LOOK_SECONDS);
}

export function inView(x: number, checkpoint: number): boolean {
	return math.abs(x - checkpoint) <= VIEW;
}

/** Pushing from the south sends it north, and the other way round. Undefined when there is no lane there. */
export function pushedLane(lane: number, cartZ: number, bossZ: number): number | undefined {
	const to = bossZ > cartZ ? lane - 1 : lane + 1;
	return LANE_Z[to] !== undefined ? to : undefined;
}
