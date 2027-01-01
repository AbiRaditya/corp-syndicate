/** What a hand goes to, and where a throw goes. The same on the server and on the screen that shows it. */

import { HELD, HeldId } from "shared/props/held";
import { TOUCHES } from "shared/props/kinds";
import { arcAt } from "shared/watch/toss";

const FLAT = new Vector3(1, 0, 1);
/** Farther from somebody than this nothing has to be looked at twice. */
export const TOUCHED = 14;
/** Up or down, from somebody's feet. */
const SAME_FLOOR = 4.5;
/** What is straight ahead may be this much farther away than what is behind. */
const AHEAD_COUNTS = 1.6;

export interface Reachable {
	/** Its middle, down at its foot. */
	readonly at: Vector3;
	readonly size: readonly [number, number, number];
}

/** How far somebody would have to stretch. Whatever is wide is nearer than its middle. */
export function stretchTo(feet: Vector3, { at, size }: Reachable): number {
	const gap = at.sub(feet).mul(FLAT).Magnitude;
	return math.max(0, gap - math.max(size[0], size[2]) / 2);
}

export function isInReach(feet: Vector3, thing: Reachable, reach = TOUCHES): boolean {
	return math.abs(thing.at.Y - feet.Y) < SAME_FLOOR && stretchTo(feet, thing) <= reach;
}

/** The index of the one a hand goes to, or -1. Near counts, and ahead counts more. */
export function handGoesTo(feet: Vector3, facing: Vector3, things: ReadonlyArray<Reachable>): number {
	const ahead = facing.mul(FLAT);
	let best = -1;
	let least = math.huge;
	things.forEach((thing, index) => {
		if (!isInReach(feet, thing)) return;
		const way = thing.at.sub(feet).mul(FLAT);
		const dot = way.Magnitude > 0.1 && ahead.Magnitude > 0.1 ? way.Unit.Dot(ahead.Unit) : 1;
		const score = stretchTo(feet, thing) - dot * AHEAD_COUNTS;
		if (score >= least) return;
		best = index;
		least = score;
	});
	return best;
}

// ── Throwing ───────────────────────────────────────────────────────────────

/** From letting go of the button until it leaves the hand. Everybody but a player takes longer, so one can see it. */
export const HURL_SECONDS = 0.26;
export const HURL_WARNING = 0.62;
/** And until they have their hands free again. */
export const HURL_RECOVERS = 0.3;
/** Half the angle in which a throw finds somebody by itself. */
const FINDS = math.cos(math.rad(38));
/** Nobody there: it goes about this share of as far as it can. */
const NOBODY = 0.7;
const SHORTEST = 0.16;
/** How near the middle of somebody it has to come. */
export const HITS_WITHIN = 1.9;
export const HITS_TALL = 3.1;

/** The index of whoever a throw in this direction is meant for, or -1. */
export function meantFor(from: Vector3, way: Vector3, far: number, others: ReadonlyArray<Vector3>): number {
	const ahead = way.mul(FLAT);
	if (ahead.Magnitude < 0.1) return -1;
	let best = -1;
	let least = math.huge;
	others.forEach((at, index) => {
		const gap = at.sub(from).mul(FLAT);
		if (gap.Magnitude > far || gap.Magnitude < 0.5) return;
		const dot = gap.Unit.Dot(ahead.Unit);
		if (dot < FINDS) return;
		// Rather somebody right ahead and farther away than somebody at the edge of it.
		const score = gap.Magnitude * (1 + (1 - dot) * 5);
		if (score >= least) return;
		best = index;
		least = score;
	});
	return best;
}

/** Where a throw at nobody comes down, before anything is in the way. */
export function pastNobody(from: Vector3, way: Vector3, thing: HeldId, floor: number): Vector3 {
	const ahead = way.mul(FLAT);
	const unit = ahead.Magnitude > 0.1 ? ahead.Unit : new Vector3(0, 0, -1);
	const at = from.add(unit.mul(HELD[thing].thrown.far * NOBODY));
	return new Vector3(at.X, floor, at.Z);
}

export function flightOf(from: Vector3, to: Vector3, thing: HeldId): number {
	return math.max(SHORTEST, to.sub(from).Magnitude / HELD[thing].thrown.speed);
}

/** Where it is after this share of the way. Past 1 it simply goes on falling. */
export function flyingAt(from: Vector3, to: Vector3, share: number): Vector3 {
	return arcAt(from, to, share);
}
