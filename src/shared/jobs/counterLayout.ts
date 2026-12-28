/**
 * Twice on Tuesday, "Behind the counter": Sal's diner with its counter grown
 * into a horseshoe. From the middle a bill slides to either corner. Round the
 * corner a long arm runs out into the room, and straight on it stops short of
 * the wall, so people can still walk round.
 */

import { Stop } from "shared/jobs/counterRules";
import { COUNTER, COUNTER_TOP, DINER_BLOCKS } from "shared/jobs/dinerLayout";
import { Seat, SEATS } from "shared/jobs/sting";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Piece, Sketch, Span } from "shared/world/dressingLayout";

/** West is where x shrinks. The two counters mirror each other. */
export const SIGN: Record<Seat, 1 | -1> = { west: -1, east: 1 };
function across(seat: Seat, from: number, to: number): Span {
	return seat === "east" ? [from, to] : [-to, -from];
}

/** The booths make room for the long arms. By name, as the diner builds them. */
export const CLEARED: ReadonlyArray<string> = [
	"BoothTable",
	"BoothSeat",
	"BoothBack",
	"TableTop",
	"SeatTrim",
	"Coffee",
	"Plate",
	"SugarJar",
];

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
const ARM: Span = [15, 18];
const ARM_ENDS = -41;
const TAIL_ENDS = 24;
for (const seat of SEATS) {
	add("CounterTail", "metal", across(seat, COUNTER.x1, TAIL_ENDS), [COUNTER.z0, COUNTER.z1], [0, COUNTER_TOP]);
	add("CounterArm", "metal", across(seat, ...ARM), [COUNTER.z1, ARM_ENDS], [0, COUNTER_TOP]);
}
/** What this version adds. */
export const COUNTER_BLOCKS: ReadonlyArray<Block> = blocks;
/** Everything solid, for whoever has to walk here. */
export const COUNTER_ROOM: ReadonlyArray<Block> = [
	...DINER_BLOCKS.filter((block) => !CLEARED.includes(block.name)),
	...blocks,
];

// ── Where people stand and what they do ────────────────────────────────────
/** The Boss slides the bill from either side of the middle. */
export const SLIDE_SPOTS: Record<Seat, Spot> = { west: { x: -7, z: -65 }, east: { x: 7, z: -65 } };
export const SLIDE_REACH = 7;
/** On the staff's side of each corner. */
export const CORNER_SPOTS: Record<Seat, Spot> = { west: { x: -18, z: -65 }, east: { x: 18, z: -65 } };
export const CORNER_REACH = 8;

/** Where the men stand: over the end of the long arm, or at the short end by the wall. */
export function manSpot(seat: Seat, stop: Stop): Spot {
	return stop === "arm" ? { x: SIGN[seat] * 16.5, z: -38.4 } : { x: SIGN[seat] * 26.8, z: -60.5 };
}
/** From one end to the other, round the outside of his own counter. */
export function moveUp(seat: Seat): ReadonlyArray<Spot> {
	const x = SIGN[seat] * 22.5;
	return [manSpot(seat, "arm"), { x, z: -38.4 }, { x, z: -55 }, manSpot(seat, "tail")];
}
export const TAKE_REACH = 8;
/** Out of the way of everything, for giving up. */
export const FRONT_DOOR: Spot = { x: 0, z: -33 };
/** Sal comes out to meet you beside the end of the counter where it happened. */
export function handover(seat: Seat, stop: Stop): Spot {
	return { x: SIGN[seat] * 24, z: stop === "arm" ? -49 : -54 };
}
export const SAL_WAITS: Spot = { x: 0, z: -37 };
export function salWalks(seat: Seat, stop: Stop): ReadonlyArray<Spot> {
	const { x, z } = handover(seat, stop);
	return [SAL_WAITS, { x: SIGN[seat] * 9, z: -33.5 }, { x: SIGN[seat] * 24, z: -33.5 }, { x, z: z + 4 }];
}

// ── The bill ───────────────────────────────────────────────────────────────
/** The middle of the tray it slides on. */
export const TRAY_Y = COUNTER_TOP + 0.35;
const ALONG = (COUNTER.z0 + COUNTER.z1) / 2;
export const MIDDLE = new Vector3(0, TRAY_Y, ALONG);
export function cornerOf(seat: Seat): Vector3 {
	return new Vector3(SIGN[seat] * 16.5, TRAY_Y, ALONG);
}
export function endOf(seat: Seat, stop: Stop): Vector3 {
	return stop === "arm"
		? new Vector3(SIGN[seat] * 16.5, TRAY_Y, -42.8)
		: new Vector3(SIGN[seat] * 22.6, TRAY_Y, ALONG);
}
/** Slow enough to walk beside, all the way to the corner. */
export const SLIDE_SPEED = 6.5;
export const RETURN_SPEED = 14;

// ── What it looks like ─────────────────────────────────────────────────────
const s = new Sketch();
const TOP: Span = [COUNTER_TOP, COUNTER_TOP + 0.2];
for (const seat of SEATS) {
	s.put("CounterTop", "ivory", across(seat, 19.4, TAIL_ENDS + 0.4), [-62.4, -58.6], TOP);
	s.put("CounterTop", "ivory", across(seat, ARM[0] - 0.4, ARM[1] + 0.4), [-58.6, ARM_ENDS + 0.4], TOP);
	const outside = seat === "east" ? "E" : "W";
	const inside = seat === "east" ? "W" : "E";
	const faces = (at: number) => SIGN[seat] * at;
	s.panel("CounterBand", "toolRed", outside, faces(ARM[1]), [-58.9, ARM_ENDS], [1.2, 2.2], 0.15);
	s.panel("CounterBand", "toolRed", inside, faces(ARM[0]), [-58.9, ARM_ENDS], [1.2, 2.2], 0.15);
	s.panel("CounterBand", "toolRed", "S", ARM_ENDS, across(seat, ...ARM), [1.2, 2.2], 0.15);
	// Paper mats where a bill can end up.
	for (const stop of ["arm", "tail"] as ReadonlyArray<Stop>) {
		const { X, Z } = endOf(seat, stop);
		s.put("Mat", "toolRed", [X - 1.3, X + 1.3], [Z - 1.4, Z + 1.4], [TOP[1], TOP[1] + 0.05]);
	}
	for (const z of [-54, -48]) s.post("Cup", "teal", faces(ARM[0] + 0.7), z, 0.7, [TOP[1], TOP[1] + 0.7]);
}
export const COUNTER_TRIM: ReadonlyArray<Piece> = s.pieces;

/** Closing either way round, to prove that the other one is enough. */
export const WAYS_ROUND: Record<Seat, Rect> = {
	west: { x0: -34, x1: -24, z0: -62, z1: -59 },
	east: { x0: 24, x1: 34, z0: -62, z1: -59 },
};
