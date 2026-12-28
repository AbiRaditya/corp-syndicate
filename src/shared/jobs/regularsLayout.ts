/**
 * Twice on Tuesday, "The regulars": Sal's diner with six numbered seats, four
 * places people remember, and three folding screens that stand differently
 * every time. Who can see what follows from where things stand.
 */

import { DINER_BLOCKS, UNSEEN } from "shared/jobs/dinerLayout";
import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Piece, Sketch } from "shared/world/dressingLayout";

export type Landmark = "jukebox" | "door" | "hatch" | "phone";
export const LANDMARKS: ReadonlyArray<Landmark> = ["jukebox", "door", "hatch", "phone"];
export type SeatNumber = 1 | 2 | 3 | 4 | 5 | 6;
export const SEAT_NUMBERS: ReadonlyArray<SeatNumber> = [1, 2, 3, 4, 5, 6];

/** Where each half could have happened, a step away from its wall. */
export const PLACES: Record<Landmark, Spot> = {
	jukebox: { x: -29.5, z: -41.5 },
	door: { x: 0, z: -31 },
	hatch: { x: 12, z: -77.5 },
	phone: { x: 33, z: -64 },
};
/** Two booths, two stools at the counter, the wall by the phone and the window. */
export const SEATS_AT: Record<SeatNumber, Spot> = {
	1: { x: -14, z: -47.6 },
	2: { x: 14, z: -47.6 },
	3: { x: 30, z: -47.5 },
	4: { x: -8, z: -56 },
	5: { x: 8, z: -56 },
	6: { x: 18, z: -34 },
};
/** Where to stand to try one. The booths and the wall seat are tried from beside their tables. */
export const LOOK_FROM: Record<SeatNumber, Spot> = {
	...SEATS_AT,
	1: { x: -7.6, z: -45.5 },
	2: { x: 7.6, z: -45.5 },
	3: { x: 30, z: -49 },
};
export const SEAT_REACH = 6;

// ── Folding screens ────────────────────────────────────────────────────────
const SCREEN_HEIGHT = 8;
function standing(x: number, z: number): Block {
	return { name: "Screen", look: "garage", x0: x - 0.5, x1: x + 0.5, z0: z - 4, z1: z + 4, y0: 0, y1: SCREEN_HEIGHT };
}
function lying(x: number, z: number): Block {
	return { name: "Screen", look: "garage", x0: x - 4, x1: x + 4, z0: z - 0.5, z1: z + 0.5, y0: 0, y1: SCREEN_HEIGHT };
}
export const ROOMS: ReadonlyArray<ReadonlyArray<Block>> = [
	[standing(-24, -47), standing(7, -74), standing(25, -55)],
	[standing(-24, -47), lying(8, -70), standing(27, -62)],
	[standing(-24, -47), lying(14, -70), standing(25, -66)],
	[standing(-24, -40), lying(13, -39), standing(28, -61)],
];

// ── Who can see what ───────────────────────────────────────────────────────
/** Eyes of someone sitting down. */
const EYES = 4.2;

function crosses(from: Spot, to: Spot, { x0, x1, z0, z1 }: Rect): boolean {
	let enter = 0;
	let leave = 1;
	const clip = (at: number, along: number, low: number, high: number): boolean => {
		if (math.abs(along) < 1e-6) return at >= low && at <= high;
		const [a, b] = [(low - at) / along, (high - at) / along];
		enter = math.max(enter, math.min(a, b));
		leave = math.min(leave, math.max(a, b));
		return enter <= leave;
	};
	return clip(from.x, to.x - from.x, x0, x1) && clip(from.z, to.z - from.z, z0, z1);
}

/** `slack` makes everything that much wider, to prove that nothing depends on a hair's breadth. */
export function sees(room: number, seat: SeatNumber, place: Landmark, slack = 0): boolean {
	const tall = [...DINER_BLOCKS, ...ROOMS[room]].filter(
		(block) => block.y0 < EYES && block.y1 > EYES && !UNSEEN.includes(block.name),
	);
	return tall.every((block) => {
		const { x0, x1, z0, z1 } = block;
		// Only what stands about in the room can be nudged. The walls are where they are.
		const by = block.name === "Screen" || block.name === "BoothBack" ? slack : 0;
		return !crosses(SEATS_AT[seat], PLACES[place], { x0: x0 - by, x1: x1 + by, z0: z0 - by, z1: z1 + by });
	});
}

/** A room, two places, and the only seat that sees both. */
export interface SightCase {
	readonly room: number;
	readonly between: readonly [Landmark, Landmark];
	readonly seat: SeatNumber;
}
const cases = new Array<SightCase>();
ROOMS.forEach((_, room) => {
	LANDMARKS.forEach((a, i) => {
		LANDMARKS.forEach((b, j) => {
			if (j <= i) return;
			const both = SEAT_NUMBERS.filter((seat) => sees(room, seat, a, -0.3) && sees(room, seat, b, -0.3));
			if (both.size() !== 1 || !sees(room, both[0], a, 0.3) || !sees(room, both[0], b, 0.3)) return;
			cases.push({ room, between: [a, b], seat: both[0] });
		});
	});
});
export const CASES: ReadonlyArray<SightCase> = cases;

// ── The map on its table ───────────────────────────────────────────────────
/** Lies the same way as the room, so the jukebox is on the jukebox's side. */
export const TABLE: Block = {
	name: "MapTable",
	look: "metal",
	x0: -4,
	x1: 4,
	z0: -47,
	z1: -41,
	y0: 0,
	y1: 2.8,
};
const ROOM_MIDDLE: Spot = { x: 0, z: -54 };
const SCALE = 0.115;
/** Where something in the room is on the map. */
export function onMap({ x, z }: Spot): Spot {
	return {
		x: (TABLE.x0 + TABLE.x1) / 2 + (x - ROOM_MIDDLE.x) * SCALE,
		z: (TABLE.z0 + TABLE.z1) / 2 + (z - ROOM_MIDDLE.z) * SCALE,
	};
}
export function sizeOnMap(studs: number): number {
	return studs * SCALE;
}
/** Stand on a place's own side of the table to put a pin there. */
export const PIN_SPOTS: Record<Landmark, Spot> = {
	jukebox: { x: -7, z: -44 },
	door: { x: 0, z: -38.2 },
	hatch: { x: 0, z: -49.8 },
	phone: { x: 7, z: -44 },
};
export const PIN_REACH = 6.5;

export const REGULARS_START: Spot = { x: 0, z: -53.5 };
export const REGULARS_FACING: Spot = { x: 0, z: 1 };
export const WITNESS_SPOTS = { dot: { x: -7.6, z: -51.5 } as Spot, walt: { x: 7.6, z: -51.5 } as Spot };
export const WITNESS_REACH = 7;
export const SAL_STANDS: Spot = { x: -8, z: -65 };
/** In a corner nobody needs, for giving up. */
export const QUIET_CORNER: Spot = { x: -28, z: -33 };

export function roomBlocks(room: number): ReadonlyArray<Block> {
	return [...DINER_BLOCKS, TABLE, ...ROOMS[room]];
}

// ── What it looks like ─────────────────────────────────────────────────────
/** By name, as the diner builds it. A taller one takes its place. */
export const CLEARED: ReadonlyArray<string> = ["PieCase"];
/** The front of the new pie cabinet, on the back bar. */
export const GLASS = { x0: -28, x1: -13, y0: 4, y1: 9.2, z: -75.4 };

const s = new Sketch();
s.put("PieCabinet", "woodDark", [GLASS.x0 - 0.6, GLASS.x1 + 0.6], [-77.8, GLASS.z - 0.2], [3.8, 9.3]);
s.put("PieGlass", "glassDark", [GLASS.x0, GLASS.x1], [GLASS.z - 0.2, GLASS.z], [GLASS.y0, GLASS.y1]);
for (const y of [5.6, 7.4]) s.put("PieShelf", "gold", [GLASS.x0, GLASS.x1], [GLASS.z, GLASS.z + 0.12], [y, y + 0.14]);
s.put("PhoneBox", "neonBlue", [33.2, 34], [-65.4, -62.6], [4, 7.4]);
s.put("PhoneSet", "black", [32.8, 33.3], [-64.8, -63.2], [4.6, 6.6]);
s.put("DoorMat", "toolRed", [-4, 4], [-33.6, -30.6], [0, 0.14]);
for (const seat of SEAT_NUMBERS) {
	const { x, z } = SEATS_AT[seat];
	// The booths have seats of their own.
	if (seat < 3) continue;
	s.post("SeatRing", "gold", x, z, 3.6, [0, 0.12]);
	s.post("Stool", "toolRed", x, z, 1.9, [0, 1.4]);
}
export const REGULARS_TRIM: ReadonlyArray<Piece> = s.pieces;
