/**
 * Paper Row, as plain data in studs: the print hall in the south, where z is
 * near 0, the street in front of it, and Sal's diner across the street with
 * its hatch open. A catwalk leaves the hall over the street, beside the belt
 * from the big press. Read it standing in the hall and looking at Sal's.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Lettering, Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

export const PAPER_BOUNDS: Rect = { x0: -90, x1: 90, z0: -160, z1: 0 };
export const HALL_HEIGHT = 24;
/** Higher than anyone can jump from the catwalk. */
const HOUSE_HEIGHT = 28;

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
const BOTH: ReadonlyArray<-1 | 1> = [-1, 1];
function across(side: -1 | 1, from: number, to: number): Span {
	return side === 1 ? [from, to] : [-to, -from];
}
/** The same thing on both sides, given by its distance from the middle. */
function addBoth(name: string, look: Look, x: Span, z: Span, y: Span): void {
	for (const side of BOTH) add(name, look, across(side, x[0], x[1]), z, y);
}

add("Ground", "concrete", [-90, 90], [-160, 0], [-2, 0]);

// ── The print hall ─────────────────────────────────────────────────────────
/** The hall's north face, which is one side of the street. */
export const HALL_Z = -84;
const NORTH: Span = [HALL_Z, -82];
add("HallSouth", "brick", [-42, 42], [-8, -6], [0, HALL_HEIGHT]);
addBoth("HallSide", "brick", [40, 42], [-82, -8], [0, HALL_HEIGHT]);
/** A door to the street on either side of the big press. */
export const DOOR_X: Span = [24, 36];
const DOOR_HEIGHT = 12;
addBoth("HallNorth", "brick", [36, 42], NORTH, [0, HALL_HEIGHT]);
addBoth("HallNorth", "brick", DOOR_X, NORTH, [DOOR_HEIGHT, HALL_HEIGHT]);
add("HallNorth", "brick", [-24, -4], NORTH, [0, HALL_HEIGHT]);
add("HallNorth", "brick", [20, 24], NORTH, [0, HALL_HEIGHT]);
export const CATWALK_HEIGHT = 10;
const GAP_TOP = 21;
add("HallNorth", "brick", [-4, 20], NORTH, [0, CATWALK_HEIGHT - 1]);
add("HallNorth", "brick", [-4, 20], NORTH, [GAP_TOP, HALL_HEIGHT]);
add("HallRoof", "roof", [-42, 42], [HALL_Z, -6], [HALL_HEIGHT, HALL_HEIGHT + 1]);

export const BIG_PRESS: Rect = { x0: -10, x1: 10, z0: -60, z1: -44 };
export const PRESS_HEIGHT = 9;
add("BigPress", "metal", [BIG_PRESS.x0, BIG_PRESS.x1], [BIG_PRESS.z0, BIG_PRESS.z1], [0, PRESS_HEIGHT]);
export const SIDE_PRESS_HEIGHT = 6;
addBoth("SidePress", "metal", [32, 40], [-56, -40], [0, SIDE_PRESS_HEIGHT]);

// ── The way up, right behind the big press ─────────────────────────────────
export const STAIR_STEPS = 12;
const STAIR_DEPTH = 2;
export const STAIR_FOOT = -42;
for (let i = 0; i < STAIR_STEPS; i++) {
	const from = STAIR_FOOT - i * STAIR_DEPTH;
	add("Stair", "metal", [10, 20], [from - STAIR_DEPTH, from], [0, ((i + 1) * CATWALK_HEIGHT) / STAIR_STEPS]);
}
const CATWALK_FROM = STAIR_FOOT - STAIR_STEPS * STAIR_DEPTH;
/** Open at the far end, where anyone can jump down to the street. */
export const CATWALK: Rect = { x0: 5, x1: 20, z0: -98, z1: CATWALK_FROM };
add("Catwalk", "metal", [CATWALK.x0, CATWALK.x1], [CATWALK.z0, CATWALK.z1], [CATWALK_HEIGHT - 1, CATWALK_HEIGHT]);
const RAIL: Span = [CATWALK_HEIGHT, CATWALK_HEIGHT + 9];
add("Rail", "metal", [4, 5], [CATWALK.z0, CATWALK.z1], RAIL);
add("Rail", "metal", [20, 21], [CATWALK.z0, CATWALK.z1], RAIL);

// ── The street, closed at both ends ────────────────────────────────────────
/** Sal's side of the street. */
export const SHOP_Z = -132;
export const STREET: Rect = { x0: -84, x1: 84, z0: SHOP_Z, z1: HALL_Z };
addBoth("House", "brick", [42, 84], [HALL_Z, 0], [0, HOUSE_HEIGHT]);
addBoth("StreetEnd", "brick", [84, 90], [SHOP_Z, HALL_Z], [0, HOUSE_HEIGHT]);
addBoth("Shops", "brick", [24, 90], [-150, SHOP_Z], [0, HOUSE_HEIGHT]);
/** Where the belts come down to a man's height on their way to Sal, between crates of fruit. */
export const TABLE_X = 34;
export const TABLE_Z = -112;
addBoth("Table", "metal", [TABLE_X - 4, TABLE_X + 4], [TABLE_Z - 4, TABLE_Z + 4], [0, 3]);

// ── Sal's diner ────────────────────────────────────────────────────────────
export const HATCH_X: Span = [-7, 7];
const HATCH_Y: Span = [3.6, 9];
const FRONT: Span = [-134, SHOP_Z];
const DINER_HEIGHT = 18;
addBoth("DinerFront", "concrete", [HATCH_X[1], 24], FRONT, [0, DINER_HEIGHT]);
add("DinerFront", "concrete", HATCH_X, FRONT, [0, HATCH_Y[0]]);
add("DinerFront", "concrete", HATCH_X, FRONT, [HATCH_Y[1], DINER_HEIGHT]);
/** Nobody climbs in to Sal. */
add("HatchGuard", "metal", HATCH_X, FRONT, HATCH_Y);
add("DinerBack", "concrete", [-24, 24], [-150, -144], [0, HOUSE_HEIGHT]);
addBoth("DinerSide", "concrete", [12, 24], [-144, -134], [0, DINER_HEIGHT]);
add("DinerRoof", "roof", [-24, 24], [-144, SHOP_Z], [DINER_HEIGHT, DINER_HEIGHT + 1]);

export const PAPER_BLOCKS: ReadonlyArray<Block> = blocks;
export const PAPER_UNSEEN: ReadonlyArray<string> = ["Rail", "HatchGuard"];
export const PAPER_PAINTS: Partial<Record<string, Paint>> = {
	Ground: "concreteDark",
	HallSouth: "brickSoot",
	HallSide: "brickSoot",
	HallNorth: "brickWine",
	BigPress: "toolRed",
	SidePress: "tealDark",
	Stair: "steel",
	Catwalk: "steel",
	House: "brickSoot",
	StreetEnd: "brickTan",
	Shops: "brickRed",
	Table: "woodDark",
	DinerFront: "plaster",
	DinerBack: "teal",
	DinerSide: "teal",
};

// ── Where people stand ─────────────────────────────────────────────────────
/** At a back door of the hall, for giving up. Away from the presses. */
export const PAPER_GIVE_UP: Spot = { x: -34, z: -13 };
/** In front of Sal's hatch, which is where every version ends. */
export const HATCH: Spot = { x: 0, z: -127 };
export const SAL_SPOT: Spot = { x: 0, z: -137 };
export const INWARD: Spot = { x: 0, z: -1 };

// ── What it looks like. None of this is solid ──────────────────────────────
const s = new Sketch();
const lit = (range: number, brightness: number) => ({ light: { range, brightness } });
function sign(text: string, side: Side, color: Paint = "ivory"): { lettering: Lettering } {
	return { lettering: { text, side, color } };
}

s.put("Outskirts", "asphalt", [-300, 300], [-400, 200], [-3, -2.2]);
s.put("Street", "asphalt", [-84, 84], [-128, -88], [0, 0.08]);
for (const z of [-128.4, -88]) s.put("Kerb", "concrete", [-84, 84], [z, z + 0.4], [0, 0.3]);
for (let i = 0; i < 6; i++) s.put("LaneDash", "roadYellow", [-78 + i * 28, -68 + i * 28], [-100.3, -99.7], [0, 0.14]);
for (const [x, z, width] of [
	[-54, -96, 9],
	[16, -118, 7],
	[62, -120, 10],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.post("Puddle", "puddle", x, z, width, [0, 0.13]);
}

// The hall: rolls of paper, the big red press, and a stripe that leads to it
s.put("HallFloor", "concrete", [-40, 40], [-82, -8], [0, 0.05]);
s.put("PressStripe", "hazard", [-11, 11], [-43.4, -42.8], [0, 0.1]);
s.put("PressCap", "iron", [-10.4, 10.4], [-60.4, -43.6], [PRESS_HEIGHT, PRESS_HEIGHT + 0.6]);
for (const y of [2.2, 5.4]) {
	s.put("PressRoller", "steel", [-8, 8], [-44.6, -42.8], [y, y + 1.8], { shape: "tubeX" });
	s.put("PressPaper", "ivory", [-6.4, 6.4], [-44.8, -42.6], [y - 0.1, y + 1.9], { shape: "tubeX" });
}
s.panel("PressName", "black", "S", -44, [-7, 7], [7.6, 9], 0.6, sign("THE LOUD ONE", "S", "neonRed"));
for (const x of [-9, 9]) s.post("PressHorn", "hazard", x, -46, 1.6, [9.6, 11]);
for (const side of BOTH) {
	const inner = side === 1 ? "W" : "E";
	s.put("SidePressTop", "steel", across(side, 31.8, 40), [-56.2, -39.8], [6, 6.4]);
	s.panel("SidePressName", "black", inner, 32 * side, [-52, -44], [4.4, 5.8], 0.3, sign("QUIET", inner, "neonTeal"));
	for (const z of [-54, -42]) s.panel("SidePressDial", "ivory", inner, 32 * side, [z - 0.8, z + 0.8], [2, 3.6], 0.3);
	for (const z of [-18, -24]) {
		s.put("PaperRoll", "ivory", across(side, 35.6, 39.8), [z - 2.4, z + 2.4], [0, 4.8], { shape: "tubeX" });
		s.put("PaperCore", "crate", across(side, 35.4, 40), [z - 0.6, z + 0.6], [1.8, 3], { shape: "tubeX" });
	}
	s.put("HallLamp", "litWarm", across(side, 20, 28), [-34, -33], [20, 20.5], lit(42, 0.7));
	const facing = side === 1 ? "W" : "E";
	for (const z of [-34, -74]) s.window(facing, 40 * side, [z, z + 10], [9, 17], "litDim", true);
	s.panel("DoorFrame", "hazard", "S", -82, across(side, DOOR_X[0], DOOR_X[1]), [12, 12.6], 0.3);
	s.panel("StreetSign", "black", "S", -82, across(side, 25, 35), [13.4, 16], 0.3, sign("STREET", "S", "neonAmber"));
	s.panel("DoorLamp", "neonAmber", "N", HALL_Z, across(side, 26, 34), [12.8, 13.3], 0.6);
}
s.put("HallLamp", "litWarm", [-5, 5], [-30, -29], [20, 20.5], lit(42, 0.7));
for (const z of [-68, -44, -20]) s.put("Rafter", "iron", [-40, 40], [z - 0.6, z + 0.6], [22.4, 23.8]);
s.panel("BackDoor", "toolRed", "N", -8, [-38, -30], [0, 9], 0.2);
s.panel("BackDoorSign", "black", "N", -8, [-39, -29], [9.6, 11.8], 0.3, sign("BACK DOOR", "N"));

// The catwalk: yellow edges, bars, and a stripe where people jump off
s.put("CatwalkEdge", "hazard", [CATWALK.x0, CATWALK.x1], [CATWALK.z0, CATWALK.z0 + 0.8], [10, 10.12]);
for (const x of [4.6, 20.2]) {
	for (const y of [12, 13.8]) s.put("CatwalkBar", "iron", [x, x + 0.25], [CATWALK.z0, CATWALK.z1], [y, y + 0.25]);
	for (const z of [-98, -90, -82, -74, -66.4]) s.put("CatwalkPost", "iron", [x, x + 0.3], [z, z + 0.3], [10, 14]);
}
s.panel("CatwalkSign", "black", "S", STAIR_FOOT - 2, [11, 19], [13, 15.6], 0.3, sign("CATWALK", "S", "neonAmber"));

// Sal's: a lit hatch, an awning, and two empty frames for what he hangs up
s.panel("DinerSign", "black", "S", SHOP_Z, [-13, 13], [13.6, 17], 0.6, sign("SAL'S DINER", "S", "neonTeal"));
s.panel("DinerNeon", "neonTeal", "S", SHOP_Z, [-13, 13], [13.1, 13.4], 0.8);
s.panel("HatchFrame", "toolRed", "S", SHOP_Z, [-7.6, 7.6], [9, 9.7], 0.5);
for (const x of HATCH_X) s.panel("HatchFrame", "toolRed", "S", SHOP_Z, [x - 0.4, x + 0.4], [3.2, 9.4], 0.5);
s.put("HatchShelf", "steel", HATCH_X, [-134, -131], [3.3, 3.7]);
s.put("HatchLamp", "litWarm", [-5, 5], [-138.4, -137.6], [12, 12.5], lit(24, 1));
s.panel("DinerBand", "toolRed", "S", SHOP_Z, [-24, 24], [1.4, 2.2], 0.15);
s.put("DinerFloor", "ivory", [-12, 12], [-144, -134], [0, 0.06]);
s.put("HatchGlow", "neonAmber", [-9, 9], [-131.2, -130.4], [10.4, 10.8], lit(34, 1));

// Shops and houses along the street
for (const side of BOTH) {
	const windows: ReadonlyArray<Span> = [
		[27, 35],
		[72, 80],
	];
	for (const span of windows) s.window("S", SHOP_Z, across(side, ...span), [3, 9], "litDim", true);
	for (const from of [30, 46, 62, 76]) {
		s.window("S", SHOP_Z, across(side, from, from + 5), [16, 22], from % 4 === 2 ? "litWarm" : "glassDark");
	}
	for (const from of [47, 72]) s.window("N", HALL_Z, across(side, from, from + 6), [16, 22], "litDim");
	s.put("ShopCap", "concrete", across(side, 23.6, 90), [-150, -131.4], [28, 29]);
	s.put("HouseCap", "concrete", across(side, 42, 90), [-84.6, 0], [28, 29]);
	s.put("StreetLamp", "neonAmber", across(side, 52, 58), [-87.4, -86.6], [14.6, 15.1], lit(46, 1.1));
	s.put("StreetLampArm", "iron", across(side, 54.8, 55.2), [-87, HALL_Z], [15.1, 15.5]);
	for (const [dx, paint] of [
		[-2, side === 1 ? "toolRed" : "hazard"],
		[2, side === 1 ? "ivory" : "teal"],
	] as ReadonlyArray<readonly [number, Paint]>) {
		const x = TABLE_X * side + dx;
		s.put("Fruit", paint, [x - 1.7, x + 1.7], [TABLE_Z - 3.6, TABLE_Z - 1.2], [3, 3.8]);
	}
	const towards = side === 1 ? "W" : "E";
	s.panel("Advert", side === 1 ? "tealDark" : "toolRed", towards, 84 * side, [-118, -98], [6, 14], 0.3, {
		...sign(side === 1 ? "RIVET CITY RADIO 98.4" : "PIER NINE NOODLES", towards),
	});
}
s.panel("RowSign", "black", "N", HALL_Z, [-23, -5], [13.6, 17], 0.4, sign("THE EVENING ROW", "N", "neonAmber"));

// Rooftops beyond
for (const [x0, x1, height] of [
	[-120, -70, 52],
	[-60, -20, 44],
	[-10, 36, 62],
	[46, 110, 48],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.put("Skyline", "tower", [x0, x1], [-220, -180], [-2, height]);
}

export const PAPER_TRIM: ReadonlyArray<Piece> = s.pieces;
