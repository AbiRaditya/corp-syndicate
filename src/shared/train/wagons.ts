/**
 * The train as plain data, and the way over it on foot. Roofs lie at y = 0, so
 * everything that knows how to fight on a floor knows how to fight up here. The
 * track is far below.
 */

import { Spot } from "shared/world/districtLayout";

export const RAILS = -13;
/** Lower than this, somebody is not on the train any more. */
export const OFF_TRAIN = -10.6;
export const HALF_WIDE = 5;

/** Something to stand on, front to back. */
export interface Pad {
	readonly id: string;
	readonly wagon: number;
	readonly z0: number;
	readonly z1: number;
	readonly top: number;
	/** How far to the side it is still safe to walk. */
	readonly wide: number;
	/** The clear way along it. */
	readonly lane: number;
}

export interface Wagon {
	readonly name: "boxcar" | "flatcar" | "tank" | "caboose";
	readonly z0: number;
	readonly z1: number;
}
export const WAGONS: ReadonlyArray<Wagon> = [
	{ name: "boxcar", z0: -100, z1: -60 },
	{ name: "flatcar", z0: -56, z1: 0 },
	{ name: "tank", z0: 4, z1: 38 },
	{ name: "caboose", z0: 42, z1: 72 },
];
export const ENGINE_Z0 = -146;

/** A floor to fight on, low enough for any bridge, and crates like stairs up to the roofs at both ends of it. */
export const DECK = -8;
export const PADS: ReadonlyArray<Pad> = [
	{ id: "boxcar", wagon: 0, z0: -100, z1: -60, top: 0, wide: 4.2, lane: 0 },
	{ id: "front crates", wagon: 1, z0: -56, z1: -50, top: -2, wide: 4.2, lane: 0 },
	{ id: "front step", wagon: 1, z0: -50, z1: -44, top: -5, wide: 4.2, lane: 0 },
	{ id: "deck", wagon: 1, z0: -44, z1: -12, top: DECK, wide: 4.2, lane: 2.4 },
	{ id: "back step", wagon: 1, z0: -12, z1: -6, top: -5, wide: 4.2, lane: 0 },
	{ id: "back crates", wagon: 1, z0: -6, z1: 0, top: -2, wide: 4.2, lane: 0 },
	{ id: "tank", wagon: 2, z0: 4, z1: 38, top: 0, wide: 2.2, lane: 0 },
	{ id: "caboose", wagon: 3, z0: 42, z1: 72, top: 0, wide: 4.2, lane: 0 },
];

/** Cargo on the deck: cover to fight round. */
export const CARGO: ReadonlyArray<{
	readonly x0: number;
	readonly x1: number;
	readonly z0: number;
	readonly z1: number;
}> = [
	{ x0: -5, x1: -0.4, z0: -37, z1: -32 },
	{ x0: -5, x1: -1.4, z0: -24, z1: -20 },
];

/** The pad somebody is on, or the nearest one when they are in the air or hanging on. */
export function padAt(z: number): number {
	let best = 0;
	let least = math.huge;
	PADS.forEach(({ z0, z1 }, index) => {
		const off = math.max(z0 - z, z - z1, 0);
		if (off < least) [best, least] = [index, off];
	});
	return best;
}

export interface Step {
	readonly to: Spot;
	/** It is time to jump, right now. Until they have landed they keep going to this same spot, or they would sail on over it. */
	readonly jump: boolean;
}

/** They jump from this close to the edge, and land this far past the other one. */
const TAKES_OFF = 1.5;
const LANDS = 2.4;

/** One step of the way to somebody else on the train. Nobody ever walks off an edge on purpose. */
export function stepTo(here: Spot, y: number, goal: Spot): Step {
	const from = padAt(here.z);
	const to = padAt(goal.z);
	const pad = PADS[from];
	const keep = (x: number, { wide }: Pad) => math.clamp(x, -wide, wide);
	if (from === to) {
		const z = math.clamp(goal.z, pad.z0 + 0.8, pad.z1 - 0.8);
		return { to: { x: keep(goal.x, pad), z }, jump: false };
	}
	const way = to > from ? 1 : -1;
	const target = PADS[from + way];
	const edge = way > 0 ? pad.z1 : pad.z0;
	const far = way > 0 ? target.z0 : target.z1;
	const left = (edge - here.z) * way;
	const gap = math.abs(far - edge);
	const climbs = target.top - pad.top;
	const beyond = { x: keep(target.lane, target), z: far + way * LANDS };
	// Still a way to go on this one: along the clear side of it.
	if (left > 7) return { to: { x: keep(pad.lane, pad), z: edge - way * 2 }, jump: false };
	// Level on the other side they only need a hop. A crate needs a real jump, from a little further back.
	const reach = climbs > 1 ? math.max(TAKES_OFF, 2.6 - gap * 0.3) : TAKES_OFF;
	const stands = y - pad.top < 4.2;
	return { to: beyond, jump: stands && left < reach && (gap > 1 || climbs > 1) };
}

/** Where somebody who fell hangs on, and where they get back up: the ladder at the nearer end of the wagon. */
export function ladderFor(z: number): { readonly hang: Spot; readonly top: Spot; readonly height: number } {
	const wagon = WAGONS[PADS[padAt(z)].wagon];
	const front = math.abs(z - wagon.z0) < math.abs(z - wagon.z1);
	const at = front ? wagon.z0 + 2 : wagon.z1 - 2;
	const side = at % 2 < 1 ? 1 : -1;
	const pad = PADS[padAt(at)];
	return { hang: { x: side * 6.2, z: at }, top: { x: side * math.min(3, pad.wide), z: at }, height: pad.top };
}

// ── Low bridges ────────────────────────────────────────────────────────────
/** From roof to beam. Lying down there is room to spare, standing there is not. */
export const HEADROOM = 3.4;
/** From feet to the middle of a body, as everywhere. */
export const MIDDLE = 3;
/** Whoever ducks a moment too late on their own screen was still in time. */
export const GRACE = 0.18;
/** The whistle, and the moment most people begin to think about it. */
export const WARNS = 3.2;

export function isHit(y: number, ducks: boolean): boolean {
	if (ducks) return false;
	return y + 2 > HEADROOM;
}

/** What a rival does about a bridge this many seconds away. Somebody busy notices it late or not at all. */
export function heeds(seconds: number, busy: boolean, nerve: number): boolean {
	const chance = busy ? 0.5 : 0.9;
	return nerve < chance && seconds < (busy ? 0.45 : 0.95);
}
