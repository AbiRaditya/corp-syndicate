/**
 * Sal's diner, as plain data in studs. Read it from behind the counter: the
 * street is ahead at z = 0, the booths are on both sides, and the kitchen and
 * the alley are behind you, where z shrinks.
 */

import { Ruse, Seat } from "shared/jobs/sting";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Lettering, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

export const DINER_BOUNDS: Rect = { x0: -90, x1: 90, z0: -130, z1: 0 };
/** High enough that the camera never meets the ceiling. */
export const DINER_HEIGHT = 18;
const DOOR = 13;

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
const FULL: Span = [0, DINER_HEIGHT];
/** East and west are the same, so neither booth is easier to reach. */
const BOTH: ReadonlyArray<-1 | 1> = [-1, 1];
function across(side: -1 | 1, from: number, to: number): Span {
	return side === 1 ? [from, to] : [-to, -from];
}

add("Ground", "concrete", [-90, 90], [-130, 0], [-2, 0]);

// ── Front: windows on the street, and a door that sticks ───────────────────
const FRONT: Span = [-30, -28];
for (const side of BOTH) {
	add("DinerFront", "concrete", across(side, 30, 36), FRONT, FULL);
	add("DinerFront", "concrete", across(side, 5, 8), FRONT, FULL);
	add("DinerFront", "concrete", across(side, 8, 30), FRONT, [0, 3]);
	add("DinerFront", "concrete", across(side, 8, 30), FRONT, [12, DINER_HEIGHT]);
	add("DinerGlass", "metal", across(side, 8, 30), [-29.2, -28.8], [3, 12]);
}
add("DinerDoor", "car", [-5, 5], [-29.6, -28.4], [0, 12]);
add("DinerFront", "concrete", [-5, 5], FRONT, [12, DINER_HEIGHT]);

// ── The rest of the shell ──────────────────────────────────────────────────
add("DinerWest", "concrete", [-36, -34], [-80, -30], FULL);
add("DinerEast", "concrete", [34, 36], [-100, -30], FULL);
/** Between the counter and the kitchen: the hatch, then the way in. */
const BACK: Span = [-80, -78];
export const HATCH_X: Span = [6, 18];
const HATCH_Y: Span = [3.6, 8.6];
const DOOR_X: Span = [22, 32];
add("DinerBack", "concrete", [-34, HATCH_X[0]], BACK, FULL);
add("DinerBack", "concrete", HATCH_X, BACK, [0, HATCH_Y[0]]);
add("DinerBack", "concrete", HATCH_X, BACK, [HATCH_Y[1], DINER_HEIGHT]);
/** Nobody climbs through, or gets stuck halfway. */
add("HatchGuard", "metal", HATCH_X, BACK, HATCH_Y);
add("DinerBack", "concrete", [HATCH_X[1], DOOR_X[0]], BACK, FULL);
add("DinerBack", "concrete", DOOR_X, BACK, [DOOR, DINER_HEIGHT]);
add("DinerBack", "concrete", [DOOR_X[1], 34], BACK, FULL);
add("KitchenWest", "brick", [-6, -4], [-100, -80], FULL);
const REAR: Span = [-100, -98];
add("KitchenRear", "brick", [-4, DOOR_X[0]], REAR, FULL);
add("KitchenRear", "brick", DOOR_X, REAR, [DOOR, DINER_HEIGHT]);
add("KitchenRear", "brick", [DOOR_X[1], 34], REAR, FULL);
add("DinerRoof", "roof", [-36, 36], [-80, -28], [DINER_HEIGHT, DINER_HEIGHT + 1]);
add("DinerRoof", "roof", [-6, 36], [-100, -80], [DINER_HEIGHT, DINER_HEIGHT + 1]);

// ── Alley: a dead end for everyone who can't climb like a guilty man ───────
export const FENCE_HEIGHT = 14;
add("AlleyWest", "brick", [-6, -4], [-114, -100], [0, FENCE_HEIGHT]);
add("AlleyNorth", "brick", [-6, 46], [-116, -114], [0, 24]);
add("AlleySouth", "brick", [36, 46], REAR, FULL);
/** Bars are drawn in its place. */
add("AlleyFence", "metal", [44, 46], [-114, -100], [0, FENCE_HEIGHT]);
add("Dumpster", "garage", [4, 12], [-114, -109], [0, 5]);
add("AlleyCrates", "metal", [18, 23], [-114, -111], [0, 4]);

// ── Things to walk round ───────────────────────────────────────────────────
export const COUNTER: Rect = { x0: -19, x1: 19, z0: -62, z1: -59 };
export const COUNTER_TOP = 3.6;
add("Counter", "metal", [COUNTER.x0, COUNTER.x1], [COUNTER.z0, COUNTER.z1], [0, COUNTER_TOP]);
const BOOTH: Span = [10, 18];
for (const side of BOTH) {
	add("BoothTable", "concrete", across(side, ...BOOTH), [-53, -49.6], [0, 2.6]);
	add("BoothSeat", "car", across(side, ...BOOTH), [-49.6, -46], [0, 1.6]);
	add("BoothBack", "car", across(side, ...BOOTH), [-46, -45], [0, 4.8]);
}
add("WallTable", "concrete", [27, 34], [-42.5, -39.5], [0, 2.6]);
for (const z of [
	[-45.5, -42.5],
	[-39.5, -36.5],
] as ReadonlyArray<Span>)
	add("WallSeat", "car", [27, 34], z, [0, 1.6]);
add("Jukebox", "car", [-34, -30], [-45, -38], [0, 7]);
add("BackBar", "metal", [-34, -12], [-78, -75], [0, 3.6]);
add("Range", "metal", [-4, 0], [-98, -80], [0, 3.6]);
add("Island", "metal", [6, 16], [-92, -89], [0, 3.4]);

export const DINER_BLOCKS: ReadonlyArray<Block> = blocks;
/** Solid, but never drawn. */
export const UNSEEN: ReadonlyArray<string> = ["HatchGuard", "AlleyFence"];

// ── Where things happen ────────────────────────────────────────────────────
/** Behind the counter beside Sal, looking over it at both booths. */
export const DINER_START: Spot = { x: 0, z: -67 };
export const DINER_FACING: Spot = { x: 0, z: 1 };

export const RUSE_SPOTS: Record<Ruse, Spot> = { till: { x: -9, z: -64.5 }, boss: { x: 9, z: -64.5 } };
export const RUSE_REACH = 6;

/** Where each man sits, facing the counter. */
export const SEAT_SPOTS: Record<Seat, Spot> = { west: { x: -14, z: -47.6 }, east: { x: 14, z: -47.6 } };
/** Where they end up when nobody stops them: at a door that won't open. */
export const DOOR_SPOTS: Record<Seat, Spot> = { west: { x: -5, z: -35 }, east: { x: 5, z: -35 } };
export const CALL_REACH = 8;

/** On the shelf of the hatch, in reach from both sides of it. */
export const HATCH: Spot = { x: 12, z: -78 };
export const HATCH_REACH = 8;
export const DROP: Spot = { x: 35, z: -106 };
export const DROP_REACH = 7;

/** Sal takes the receipt in front of the counter, or at its end when everyone ran to the back. */
export const COUNTER_FRONT: Spot = { x: 0, z: -57 };
export const COUNTER_END: Spot = { x: 18, z: -69 };
export const SAL_SPOTS = {
	start: { x: -15, z: -65 } as Spot,
	front: { x: 0, z: -64 } as Spot,
	end: { x: 18, z: -64.5 } as Spot,
};

/** The one way into the kitchen. A recruit who stands here closes it. */
export const KITCHEN_DOOR: Spot = { x: 27, z: -76 };
export const DOORWAY: Rect = { x0: DOOR_X[0], x1: DOOR_X[1], z0: BACK[0], z1: BACK[1] };
export const BACK_DOOR: Rect = { x0: DOOR_X[0], x1: DOOR_X[1], z0: REAR[0], z1: REAR[1] };
export const GUARD_REACH = 6;

// ── How the collector runs. He goes round what is solid, like anyone else ──
const AISLE_Z = -56;
/** Clear of both booths. */
const AISLE_X = 7.5;

/** From wherever he was to the kitchen door. */
export function runToKitchen(from: Spot): ReadonlyArray<Spot> {
	const x = math.clamp(from.x, -AISLE_X, AISLE_X);
	return [from, { x, z: from.z }, { x, z: AISLE_Z }, { x: 23, z: AISLE_Z }, { x: 27, z: -63 }, KITCHEN_DOOR];
}
export const RUN_TO_HATCH: ReadonlyArray<Spot> = [KITCHEN_DOOR, { x: 27, z: -83 }, { x: 12, z: -83.5 }];
export const RUN_TO_ALLEY: ReadonlyArray<Spot> = [{ x: 12, z: -83.5 }, { x: 27, z: -84 }, { x: 27, z: -104 }, DROP];
/** Over the fence and away, as x, height of his feet, and z. */
export const OVER_THE_FENCE: ReadonlyArray<Vector3> = [
	new Vector3(DROP.x, 0, DROP.z),
	new Vector3(41, 0, -106),
	new Vector3(45, FENCE_HEIGHT + 0.6, -106),
	new Vector3(49, 0, -106),
	new Vector3(78, 0, -106),
];
export function walkToDoor(seat: Seat): ReadonlyArray<Spot> {
	const from = SEAT_SPOTS[seat];
	return [from, { x: math.clamp(from.x, -AISLE_X, AISLE_X), z: from.z }, DOOR_SPOTS[seat]];
}

export const RUN_SPEED = 15;
export const DRIFT_SPEED = 4;
/** How long the collector needs to get to the hatch, wherever he started. */
export const HATCH_SECONDS = 7;
export const EASY_HATCH_SECONDS = 9;
/** After the second scare, before they start for the door. */
export const SIT_SECONDS = 10;

/** The fan takes the receipt over the counter, clear of the signs above it. */
export const FLIGHT_SPEED = 25;
export function flightToHatch(from: Spot): ReadonlyArray<Vector3> {
	return [
		new Vector3(from.x, 4.5, from.z),
		new Vector3(from.x, 14.5, from.z - 7),
		new Vector3(HATCH.x, 14.5, -67),
		new Vector3(HATCH.x, HATCH_Y[0] + 1.3, HATCH.z + 0.2),
	];
}
/** Or he puts it down like a good boy. */
export function flightToCounter(from: Spot): ReadonlyArray<Vector3> {
	return [
		new Vector3(from.x, 4.5, from.z),
		new Vector3(from.x / 2, 7.5, (from.z + COUNTER.z1) / 2),
		new Vector3(0, COUNTER_TOP + 1.3, -60),
	];
}

/** Sal's car park is the street: the Boss's own car pulls up in the window. */
export const CAR_ROUTE: readonly [Spot, Spot] = [
	{ x: -72, z: -13 },
	{ x: 19, z: -13 },
];
export const CAR_ROUTE_SPEED = 42;

// ── What it looks like. None of this is solid ──────────────────────────────
const s = new Sketch();
const lit = (range: number, brightness: number) => ({ light: { range, brightness } });
function sign(text: string, side: Side, color: Lettering["color"] = "ivory"): { lettering: Lettering } {
	return { lettering: { text, side, color } };
}

s.put("Outskirts", "asphalt", [-260, 260], [-320, 200], [-3, -2.2]);
// Street
s.put("Street", "asphalt", [-90, 90], [-22, 0], [0, 0.1]);
s.put("Kerb", "concrete", [-90, 90], [-22.6, -22], [0, 0.35]);
for (let i = 0; i < 6; i++) s.put("LaneDash", "roadYellow", [-80 + i * 28, -68 + i * 28], [-7.3, -6.7], [0, 0.18]);
const HOUSES: ReadonlyArray<readonly [Span, number]> = [
	[[-90, -48], 30],
	[[-48, -10], 24],
	[[-10, 38], 34],
	[[38, 90], 27],
];
HOUSES.forEach(([x, height], i) => {
	s.put("House", i % 2 === 0 ? "brickWine" : "brickSoot", x, [4, 24], [-2, height]);
	const step = (x[1] - x[0]) / 3;
	for (let column = 0; column < 3; column++) {
		const from = x[0] + step * column + step / 2 - 3;
		s.panel("HouseWindow", (i + column) % 3 === 0 ? "glassDark" : "litDim", "N", 4, [from, from + 6], [3, 10], 0.3);
		s.panel(
			"HouseWindow",
			(i + column) % 2 === 0 ? "litDim" : "glassDark",
			"N",
			4,
			[from, from + 6],
			[15, 20],
			0.3,
		);
	}
});
s.panel("ShopSign", "black", "N", 4, [-4, 32], [11, 14], 0.5, sign("PIER NINE NOODLES", "N", "neonAmber"));
s.put("StreetLampPost", "iron", [-1, -0.4], [-3, -2.4], [0, 15]);
s.put("StreetLamp", "neonAmber", [-2.4, 1], [-4.4, -1], [15, 15.6], lit(44, 0.8));

// Floor and walls
s.put("DinerFloor", "ivory", [-34, 34], [-78, -30], [0, 0.05]);
for (let row = 0; row < 4; row++) {
	for (let column = 0; column < 4; column++) {
		const x = -34 + column * 17 + (row % 2) * 8.5;
		const z = -78 + row * 12;
		s.put("FloorTile", "tealDark", [x, x + 8.5], [z, z + 12], [0, 0.09]);
	}
}
s.put("KitchenFloor", "concreteDark", [-4, 34], [-98, -80], [0, 0.07]);
s.put("AlleyFloor", "asphalt", [-4, 44], [-114, -100], [0, 0.07]);
s.panel("WallBand", "toolRed", "E", -34, [-78, -30], [4.6, 5.6], 0.15);
s.panel("WallBand", "toolRed", "W", 34, [-78, -30], [4.6, 5.6], 0.15);
s.panel("WallBand", "toolRed", "S", -78, [-34, 6], [4.6, 5.6], 0.15);
for (const [x0, x1] of [
	[-30, -8],
	[8, 30],
] as ReadonlyArray<Span>) {
	s.put("WindowBar", "trim", [(x0 + x1) / 2 - 0.2, (x0 + x1) / 2 + 0.2], [-29.4, -28.6], [3, 12]);
	s.put("WindowSill", "trim", [x0, x1], [-30.6, -30], [2.7, 3.1]);
}
s.panel("DoorGlass", "litDim", "N", -29.6, [-3.6, 3.6], [5, 10], 0.15);
s.panel("DoorHandle", "gold", "N", -29.6, [3.8, 4.4], [4, 6.4], 0.4);
s.panel("ClosedSign", "black", "N", -29.6, [-2, 2], [6.6, 8.4], 0.3, sign("STICKS. PUSH", "N"));

// Counter and what hangs over it
s.put("CounterTop", "ivory", [-19.4, 19.4], [-62.4, -58.6], [COUNTER_TOP, COUNTER_TOP + 0.2]);
s.panel("CounterBand", "toolRed", "S", COUNTER.z1, [-19, 19], [1.2, 2.2], 0.15);
s.put("OrderRail", "steel", [-15, 15], [-60.7, -60.3], [10.5, 10.9]);
for (const x of [-15, 15]) s.put("RailPost", "steel", [x - 0.2, x + 0.2], [-60.7, -60.3], [3.8, DINER_HEIGHT]);
s.put("CounterLamp", "litWarm", [-12, 12], [-63, -62], [17.2, 17.6], lit(34, 0.55));
for (const x of [-17, 17]) s.post("SugarJar", "ivory", x, -60, 0.8, [3.8, 5]);

// Booths
for (const { x } of [SEAT_SPOTS.west, SEAT_SPOTS.east]) {
	s.put("TableTop", "ivory", [x - 4.2, x + 4.2], [-53.2, -49.8], [2.6, 2.8]);
	s.put("SeatTrim", "ivory", [x - 4.1, x + 4.1], [-46.1, -44.9], [4.8, 5]);
	s.post("Coffee", "ivory", x + 2.6, -51.8, 0.8, [2.8, 3.5]);
	s.put("Plate", "teal", [x - 3.4, x - 1.8], [-52.4, -50.8], [2.8, 2.95]);
	s.put("BoothCord", "iron", [x - 0.1, x + 0.1], [-50.1, -49.9], [12, DINER_HEIGHT]);
	s.post("BoothLamp", "neonAmber", x, -50, 3, [11, 12], lit(22, 0.8));
}
s.put("WallTableTop", "ivory", [26.8, 34], [-42.7, -39.3], [2.6, 2.8]);
s.put("RoomLamp", "litWarm", [-4, 4], [-38, -37], [17.2, 17.6], lit(34, 0.5));
s.put("JukeboxGlow", "neonTeal", [-30, -29.7], [-44, -39], [3.6, 6.4]);
s.put("JukeboxBase", "gold", [-30, -29.7], [-44, -39], [0.8, 2.6]);
s.put("FanStem", "iron", [-0.2, 0.2], [-54.2, -53.8], [15.6, DINER_HEIGHT]);
s.put("FanBlade", "woodDark", [-6, 6], [-54.6, -53.4], [15.4, 15.6]);
s.put("FanBlade", "woodDark", [-0.6, 0.6], [-60, -48], [15.4, 15.6]);

// Behind the counter
s.put("BarTop", "ivory", [-34, -11.8], [-78, -74.8], [3.6, 3.8]);
s.put("CoffeeMachine", "steel", [-31, -26], [-77.6, -75.6], [3.8, 7]);
s.put("PieCase", "glassDark", [-23, -16], [-77.4, -75.6], [3.8, 6]);
s.panel("MenuBoard", "black", "S", -78, [-30, -14], [9.4, 13.4], 0.3, sign("PIE  COFFEE  EGGS", "S"));
s.put("HatchShelf", "steel", HATCH_X, [-78.2, -77], [3.4, 3.7]);
s.panel("HatchFrame", "toolRed", "S", -78, HATCH_X, [8.6, 9.2], 0.3);
for (const x of HATCH_X) s.panel("HatchFrame", "toolRed", "S", -78, [x - 0.3, x + 0.3], [3.4, 9.2], 0.3);
s.put("HatchLamp", "neonAmber", [8, 16], [-79.4, -78.6], [8.2, 8.6], lit(18, 0.7));
s.panel("KitchenSign", "black", "S", -78, [22.5, 31.5], [13.4, 15.8], 0.3, sign("KITCHEN", "S", "neonAmber"));

// Kitchen
s.put("RangeTop", "iron", [-4, 0.2], [-98, -80], [3.6, 3.8]);
s.put("RangeHood", "steel", [-4, 0], [-96, -82], [9, 12]);
for (const z of [-94, -89, -84]) s.post("Pot", "steel", -2, z, 2.4, [3.8, 5.2]);
s.put("IslandTop", "steel", [5.8, 16.2], [-92.2, -88.8], [3.4, 3.6]);
s.put("Loaf", "crate", [8, 11], [-91.4, -89.8], [3.6, 4.6]);
s.put("KitchenLamp", "litCool", [8, 18], [-90, -89], [17.2, 17.6], lit(34, 0.55));
s.panel("BackDoorSign", "black", "S", -98, [22.5, 31.5], [13.4, 15.8], 0.3, sign("BACK DOOR", "S", "neonAmber"));

// Alley, and the world beyond its fence
s.put("AlleyLamp", "neonAmber", [25, 29], [-100.8, -100], [14, 14.6], lit(34, 0.8));
s.put("DumpsterLid", "iron", [3.8, 12.2], [-114, -108.8], [5, 5.3]);
s.put("CrateLid", "wood", [17.9, 23.1], [-114, -110.9], [4, 4.2]);
for (let i = 0; i < 8; i++) {
	const z = -113.8 + i * 1.95;
	s.put("FenceBar", "iron", [44.8, 45.2], [z, z + 0.25], [0, FENCE_HEIGHT]);
}
for (const y of [0.6, 7, 13.6]) s.put("FenceRail", "iron", [44.7, 45.3], [-114, -100], [y, y + 0.4]);
s.put("House", "brickWine", [82, 102], [-150, -60], [-2, 32]);
for (const z of [-124, -106]) s.panel("HouseWindow", "litDim", "W", 82, [z, z + 6], [6, 12], 0.3);
s.put("House", "brickSoot", [-6, 82], [-150, -122], [-2, 38]);

export const DINER_TRIM: ReadonlyArray<Piece> = s.pieces;

/** Sal's half of the receipt, hung up where the Boss can't miss it. */
export const STUB_AT = new Vector3(0, 8.4, -60.9);
