/**
 * The private dining room Sal rented for the evening, as plain data in studs.
 * You come in at the south end (z near 0). The kitchen hatch is in the far
 * wall, and the way out is beside it on the right.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

export const ROOM_BOUNDS: Rect = { x0: -90, x1: 90, z0: -130, z1: 0 };
/** High enough that the camera never meets the ceiling. */
export const ROOM_HEIGHT = 18;

function solid(name: string, look: Look, x: Span, z: Span, y: Span): Block {
	return { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
}
const FULL: Span = [0, ROOM_HEIGHT];
const HATCH_X: Span = [4, 28];
const HATCH_Y: Span = [3.4, 9.6];
const BACK: Span = [-78, -76];

/** The walls and what always stands along them. */
export const ROOM_BLOCKS: ReadonlyArray<Block> = [
	solid("Ground", "concrete", [-90, 90], [-130, 0], [-2, 0]),
	solid("RoomWall", "concrete", [-36, 36], [-20, -18], FULL),
	solid("RoomWall", "concrete", [-36, -34], [-76, -20], FULL),
	solid("RoomWall", "concrete", [34, 36], [-76, -20], FULL),
	solid("RoomWall", "concrete", [-36, HATCH_X[0]], BACK, FULL),
	solid("RoomWall", "concrete", [HATCH_X[1], 36], BACK, FULL),
	solid("RoomWall", "concrete", HATCH_X, BACK, [0, HATCH_Y[0]]),
	solid("RoomWall", "concrete", HATCH_X, BACK, [HATCH_Y[1], ROOM_HEIGHT]),
	/** Nobody climbs through, or gets stuck halfway. */
	solid("HatchGuard", "metal", HATCH_X, BACK, HATCH_Y),
	solid("KitchenWall", "brick", [2, 4], [-94, -78], FULL),
	solid("KitchenWall", "brick", [28, 30], [-94, -78], FULL),
	solid("KitchenWall", "brick", [2, 30], [-96, -94], FULL),
	solid("RoomRoof", "roof", [-36, 36], [-96, -18], [ROOM_HEIGHT, ROOM_HEIGHT + 1]),
	solid("Sideboard", "car", [-34, -13], [-76, -72.6], [0, 3.6]),
	solid("Plant", "metal", [-34, -30], [-24, -20], [0, 4]),
	solid("Plant", "metal", [30, 34], [-24, -20], [0, 4]),
];

// ── One big table ──────────────────────────────────────────────────────────
const TABLE_TOP = 2.8;
/** For the first run and the toast: a table for four, a bench at the far side, and a folding screen on the right. */
export const PARTY_BLOCKS: ReadonlyArray<Block> = [
	solid("BigTable", "metal", [-6, 6], [-56, -44], [0, TABLE_TOP]),
	solid("Chair", "car", [-9.6, -6], [-52, -48], [0, 1.6]),
	solid("Chair", "car", [6, 9.6], [-52, -48], [0, 1.6]),
	solid("Chair", "car", [-5.6, 5.6], [-59.6, -56], [0, 1.6]),
	solid("Partition", "metal", [20, 21], [-48, -32], [0, 8]),
];
/** The two chairs the Boss can pick from. */
export const CHOICE_BLOCKS: ReadonlyArray<Block> = [
	solid("BossChair", "car", [-13.4, -10], [-44, -40.6], [0, 1.6]),
	solid("BossChair", "car", [10, 13.4], [-44, -40.6], [0, 1.6]),
];

export type Guest = "blue" | "cream" | "red";
export const GUESTS: ReadonlyArray<Guest> = ["blue", "cream", "red"];
export interface Place {
	readonly at: Spot;
	readonly facing: Spot;
}
export const GUEST_PLACES: Record<Guest, Place> = {
	blue: { at: { x: -8, z: -50 }, facing: { x: 1, z: 0 } },
	cream: { at: { x: 3.2, z: -58 }, facing: { x: 0, z: 1 } },
	red: { at: { x: 8, z: -50 }, facing: { x: -1, z: 0 } },
};
export const SAL_PLACE: Place = { at: { x: -3.2, z: -58 }, facing: { x: 0, z: 1 } };
/** Where the board with a guest's words hangs. Never one in front of another. */
export const BOARD_AT: Record<Guest, Vector3> = {
	blue: new Vector3(-13.5, 8.6, -50),
	cream: new Vector3(3.2, 12.2, -58),
	red: new Vector3(13.5, 8.6, -50),
};
export const WAITER_PLACE: Place = { at: { x: 24.6, z: -42 }, facing: { x: -1, z: 0 } };
export const NAME_REACH = 8;

export const ROOM_START: Spot = { x: 0, z: -29 };
export const ROOM_FACING: Spot = { x: 0, z: -1 };
/** Inside the door you leave by, a few steps from the hatch. */
export const ROOM_DOOR: Spot = { x: 29, z: -63 };

export type Seat = "mirror" | "partition";
export const SEATS: ReadonlyArray<Seat> = ["mirror", "partition"];
export const SEAT_SPOTS: Record<Seat, Spot> = { mirror: { x: -11.7, z: -37.6 }, partition: { x: 11.7, z: -37.6 } };
export const SEAT_REACH = 7;
export type Paper = "receipt" | "address";
export const PAPERS: ReadonlyArray<Paper> = ["receipt", "address"];
export const PAPER_SPOTS: Record<Paper, Spot> = { receipt: { x: -4.5, z: -41 }, address: { x: 4.5, z: -41 } };
export const PAPER_REACH = 8;
/** What was put on the table stands here, turned towards the Boss. */
export const PAPER_STANDS: Record<Paper, Vector3> = {
	receipt: new Vector3(-3.1, 4.7, -45.5),
	address: new Vector3(3.1, 4.7, -45.5),
};

// ── The kitchen hatch, where every wrong guess ends up ─────────────────────
export const HATCH_SLOTS: ReadonlyArray<Spot> = [
	{ x: 8, z: -80 },
	{ x: 16, z: -80 },
	{ x: 24, z: -80 },
];
/** In front of the hatch. Each answer is nearest to its own place. */
export const HATCH_REACH = 8;
export function hatchSpot(slot: number): Spot {
	return { x: HATCH_SLOTS[slot].x, z: -73.5 };
}
export function hatchBoard(slot: number): Vector3 {
	return new Vector3(HATCH_SLOTS[slot].x, 11.6, -75.6);
}
/** Through the swing door for staff, left of the hatch. */
export const STAFF_DOOR: Spot = { x: -2, z: -74 };

/** Round the table to the staff door. */
export function leaveTable(guest: Guest): ReadonlyArray<Spot> {
	const { at } = GUEST_PLACES[guest];
	const side = guest === "blue" ? -1 : 1;
	return [at, { x: side * 13, z: guest === "cream" ? -62 : at.z }, { x: side * 13, z: -66 }, STAFF_DOOR];
}

// ── The toast ──────────────────────────────────────────────────────────────
export const GLASS: Spot = { x: 0, z: -40.5 };
export const GLASS_REACH = 6.5;
/** Hung over the mirror, which nobody needs on this evening. */
export const NEWS_AT = new Vector3(-22.5, 11, -74.9);

// ── Table for two: five small tables ───────────────────────────────────────
export type TableId = "door" | "far left" | "far right" | "near left" | "near right";
export const TABLE_IDS: ReadonlyArray<TableId> = ["door", "far left", "far right", "near left", "near right"];
/** The middle of each table. */
export const TABLE_SPOTS: Record<TableId, Spot> = {
	door: { x: 25, z: -52 },
	"far left": { x: -20, z: -60 },
	"far right": { x: 2, z: -60 },
	"near left": { x: -20, z: -40 },
	"near right": { x: 2, z: -40 },
};
export const CARD_REACH = 8;
const HALF = 2.4;
/** Someone at a small table sits on its far side and looks into the room. */
export function tablePlace(id: TableId): Place {
	const { x, z } = TABLE_SPOTS[id];
	return { at: { x, z: z - HALF - 2 }, facing: { x: 0, z: 1 } };
}
export function tableBoard(id: TableId): Vector3 {
	const { x, z } = TABLE_SPOTS[id];
	return new Vector3(x, 9.4, z - HALF - 2);
}
export const SMALL_BLOCKS: ReadonlyArray<Block> = TABLE_IDS.reduce((all, id) => {
	const { x, z } = TABLE_SPOTS[id];
	all.push(solid("SmallTable", "metal", [x - HALF, x + HALF], [z - HALF, z + HALF], [0, TABLE_TOP]));
	all.push(solid("Chair", "car", [x - HALF, x + HALF], [z - HALF - 3.6, z - HALF], [0, 1.6]));
	return all;
}, new Array<Block>());

/** Next to each other, so one can hear the other. Across the corner is too far, and so is the table by the door. */
export function inEarshot(a: TableId, b: TableId): boolean {
	if (a === b || a === "door" || b === "door") return false;
	const [one, two] = [TABLE_SPOTS[a], TABLE_SPOTS[b]];
	return one.x === two.x || one.z === two.z;
}

export const TWO_START: Spot = { x: 12, z: -29 };
/** A brass bell on a stand that lets everyone in. */
export const OPEN_UP: Spot = { x: 14, z: -40 };
export const OPEN_REACH = 7;
/** From the door to a chair, round the tables. */
export function walkIn(id: TableId): ReadonlyArray<Spot> {
	const { at } = tablePlace(id);
	const from = { x: 32, z: -63 };
	if (id === "door") return [from, { x: 25, z: -62 }, at];
	const lane = id.sub(1, 3) === "far" ? -69 : -49.5;
	return [from, { x: 14, z: -63 }, { x: 14, z: lane }, { x: at.x, z: lane }, at];
}
/** From a chair to the staff door. */
export function walkOff(id: TableId): ReadonlyArray<Spot> {
	const { at } = tablePlace(id);
	if (id === "door") return [at, { x: 18, z: -62 }, { x: 14, z: -69 }, STAFF_DOOR];
	const lane = id.sub(1, 3) === "far" ? -69 : -49.5;
	return [at, { x: at.x, z: lane }, { x: -9, z: lane }, { x: -9, z: -69 }, STAFF_DOOR];
}

export const ROOM_PAINTS: Partial<Record<string, Paint>> = {
	Ground: "concreteDark",
	RoomWall: "plaster",
	KitchenWall: "brickTan",
	Sideboard: "woodDark",
	Plant: "wood",
	BigTable: "woodDark",
	SmallTable: "woodDark",
	Chair: "glowRed",
	BossChair: "gold",
	Partition: "tealDark",
};
export const ROOM_UNSEEN: ReadonlyArray<string> = ["HatchGuard"];

// ── What it looks like. None of this is solid ──────────────────────────────
const lit = (range: number, brightness: number) => ({ light: { range, brightness } });
const words = (text: string, side: Side, color: Paint = "ivory") => ({ lettering: { text, side, color } });

const s = new Sketch();
s.put("Outskirts", "asphalt", [-260, 260], [-320, 200], [-3, -2.2]);
s.put("Floor", "wood", [-34, 34], [-76, -20], [0, 0.06]);
s.put("Carpet", "glowRed", [-29, 27], [-70, -26], [0, 0.12]);
s.put("CarpetEdge", "gold", [-27.6, 25.6], [-68.6, -27.4], [0, 0.15]);
s.put("Carpet", "glowRed", [-27, 25], [-68, -28], [0, 0.18]);
s.put("KitchenFloor", "ivory", [4, 28], [-94, -78], [0, 0.07]);

// Dark panels low, plaster above, and a gold rail between.
s.panel("Panel", "woodDark", "S", -76, [-34, 4], [0, 4.4], 0.2);
s.panel("Panel", "woodDark", "S", -76, [28, 34], [0, 4.4], 0.2);
s.panel("Panel", "woodDark", "S", -76, HATCH_X, [0, 3.2], 0.2);
s.panel("Panel", "woodDark", "E", -34, [-76, -20], [0, 4.4], 0.2);
s.panel("Panel", "woodDark", "W", 34, [-76, -20], [0, 4.4], 0.2);
s.panel("Panel", "woodDark", "N", -20, [-34, 34], [0, 4.4], 0.2);
s.panel("PanelRail", "gold", "E", -34, [-76, -20], [4.4, 4.8], 0.35);
s.panel("PanelRail", "gold", "W", 34, [-76, -20], [4.4, 4.8], 0.35);
s.panel("PanelRail", "gold", "N", -20, [-34, 34], [4.4, 4.8], 0.35);
s.panel("Cornice", "woodDark", "S", -76, [-34, 34], [16.6, 18], 0.6);
s.panel("Cornice", "woodDark", "E", -34, [-76, -20], [16.6, 18], 0.6);
s.panel("Cornice", "woodDark", "W", 34, [-76, -20], [16.6, 18], 0.6);

// Windows on the left, with the last of the evening behind the curtains.
for (const z of [-64, -48, -32]) {
	s.panel("WindowFrame", "gold", "E", -34, [z - 4.4, z + 4.4], [5.4, 14.6], 0.3);
	s.panel("Window", "litDim", "E", -34, [z - 3.8, z + 3.8], [6, 14], 0.4);
	s.panel("WindowBar", "woodDark", "E", -34, [z - 0.2, z + 0.2], [6, 14], 0.5);
	for (const side of [-1, 1]) {
		const middle = z + side * 4.6;
		s.panel("Curtain", "toolRed", "E", -34, [middle - 1.1, middle + 1.1], [4.8, 15.4], 0.8);
	}
}
s.panel("Picture", "gold", "W", 34, [-46, -34], [6.4, 13.4], 0.3);
s.panel("PictureSea", "signBlue", "W", 34, [-45.4, -34.6], [7, 10], 0.45);
s.panel("PictureSky", "neonAmber", "W", 34, [-45.4, -34.6], [10, 12.8], 0.45);
s.panel("PictureBoat", "black", "W", 34, [-42, -38], [9.6, 10.8], 0.6);

// The way out, lit so it can be found again.
s.panel("DoorFrame", "gold", "W", 34, [-68, -58], [0, 13], 0.3);
s.panel("ExitDoor", "tealDark", "W", 34, [-67.2, -58.8], [0, 12.2], 0.5);
s.panel("DoorKnob", "gold", "W", 34, [-60.4, -59.8], [5, 5.8], 0.9);
s.panel("ExitSign", "black", "W", 34, [-67, -59], [13.4, 15.6], 0.5, words("WAY OUT", "W", "roadYellow"));
s.post("ExitMat", "gold", ROOM_DOOR.x, ROOM_DOOR.z, 6, [0, 0.24]);

// Sideboard with a mirror over it.
s.put("SideboardTop", "ivory", [-34, -12.6], [-76, -72.2], [3.6, 3.9]);
for (const x of [-29, -16]) {
	s.post("Candle", "ivory", x, -74, 0.6, [3.9, 5.6]);
	s.ball("Flame", "litWarm", x, 6, -74, 0.7);
}
export const MIRROR = { x: [-31, -14] as Span, y: [6.6, 15] as Span, z: -75.6 };
s.panel("MirrorFrame", "gold", "S", -76, [MIRROR.x[0] - 0.7, MIRROR.x[1] + 0.7], [5.9, 15.7], 0.3);
s.panel("Mirror", "litCool", "S", -76, MIRROR.x, MIRROR.y, 0.4);

// The hatch, and a bright kitchen behind it.
s.put("HatchShelf", "steel", HATCH_X, [-78.4, -75], [3.2, 3.6]);
s.panel("HatchFrame", "toolRed", "S", -76, [3.2, 28.8], [9.6, 10.2], 0.4);
for (const x of HATCH_X) s.panel("HatchFrame", "toolRed", "S", -76, [x - 0.4, x + 0.4], [3.2, 9.8], 0.4);
s.panel("KitchenTiles", "ivory", "S", -94, [4, 28], [0, 12], 0.2);
s.put("KitchenShelf", "steel", [5, 27], [-94, -91.6], [7.6, 8]);
for (let i = 0; i < 5; i++) s.post("Pot", i % 2 === 0 ? "steel" : "gold", 7.5 + i * 4.2, -92.8, 2.2, [8, 9.6]);
s.put("KitchenLamp", "litCool", [10, 22], [-87, -86], [16.6, 17.2], lit(30, 0.7));
s.panel("StaffDoor", "steel", "S", -76, [-5, 1], [0, 5.9], 0.4);
s.panel("StaffKick", "gold", "S", -75.6, [-4.6, 0.6], [0.3, 1.2], 0.1);

// Two chandeliers and warm lamps along the walls.
for (const [x, z] of [
	[-9, -50],
	[9, -50],
]) {
	s.put("ChandelierStem", "gold", [x - 0.15, x + 0.15], [z - 0.15, z + 0.15], [15.6, ROOM_HEIGHT]);
	s.post("ChandelierRing", "gold", x, z, 6, [15.2, 15.6]);
	s.post("ChandelierGlow", "litWarm", x, z, 4.6, [14.8, 15.3], lit(40, 0.8));
}
for (const [x, z] of [
	[-18, -28],
	[18, -28],
	[-18, -70],
]) {
	s.post("CeilingLamp", "litWarm", x, z, 3, [17.2, 17.8], lit(26, 0.5));
}
s.ball("Leaves", "leaf", -32, 6.6, -22, 5);
s.ball("Leaves", "leaf", 32, 6.6, -22, 5);
export const ROOM_TRIM: ReadonlyArray<Piece> = s.pieces;

const party = new Sketch();
party.post("Cloth", "ivory", 0, -50, 13.6, [TABLE_TOP, TABLE_TOP + 0.2]);
party.post("ClothDrop", "ivory", 0, -50, 13.2, [1.4, TABLE_TOP]);
for (const [x, z] of [
	[-4.2, -50],
	[4.2, -50],
	[-3.2, -54],
	[3.2, -54],
]) {
	party.post("Plate", "teal", x, z, 2, [3, 3.12]);
	party.post("Glass", "puddle", x + 1.3, z - 0.6, 0.6, [3, 4.1]);
}
party.post("Vase", "gold", 0, -51, 0.9, [3, 4.2]);
party.ball("Flowers", "flower", 0, 4.7, -51, 1.8);
for (const x of [-9.4, 9.4]) {
	party.put("ChairBack", "woodDark", [x - 0.3, x + 0.3], [-52, -48], [1.6, 5]);
}
party.put("ChairBack", "woodDark", [-5.6, 5.6], [-59.7, -59.2], [1.6, 5]);
for (const z of [-46.6, -42, -37.4, -33.4])
	party.put("PartitionPost", "gold", [19.8, 21.2], [z - 0.2, z + 0.2], [0, 8.4]);
party.panel("PartitionPattern", "teal", "W", 20, [-47.4, -32.6], [4, 7.4], 0.12);
export const PARTY_TRIM: ReadonlyArray<Piece> = party.pieces;

const choice = new Sketch();
for (const x of [-11.7, 11.7]) choice.put("BossChairBack", "gold", [x - 1.7, x + 1.7], [-41.1, -40.6], [1.6, 5.4]);
export const CHOICE_TRIM: ReadonlyArray<Piece> = choice.pieces;

const small = new Sketch();
for (const id of TABLE_IDS) {
	const { x, z } = TABLE_SPOTS[id];
	small.post("Cloth", "ivory", x, z, 6, [TABLE_TOP, TABLE_TOP + 0.2]);
	small.post("Plate", "teal", x, z - 1, 1.8, [3, 3.12]);
	small.ball("Candle", "litWarm", x + 1.7, 3.6, z + 0.6, 0.6);
	small.put("ChairBack", "woodDark", [x - HALF, x + HALF], [z - HALF - 3.8, z - HALF - 3.3], [1.6, 5]);
}
export const SMALL_TRIM: ReadonlyArray<Piece> = small.pieces;
