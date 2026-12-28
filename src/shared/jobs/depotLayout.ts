/**
 * Mrs. Vega's cab depot, as plain data in studs. You come in from the south,
 * where z is near 0. The dispatch bench and its big board fill the north wall,
 * a cab stands on either side, and the town is painted on the floor between
 * them, with its houses knee high.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Lettering, Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

export const DEPOT_BOUNDS: Rect = { x0: -60, x1: 60, z0: -104, z1: 0 };
/** Room for the camera over everyone's head. */
export const DEPOT_HEIGHT = 22;

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
/** The same thing on both sides, given by its distance from the middle. */
function addBoth(name: string, look: Look, x: Span, z: Span, y: Span): void {
	add(name, look, [-x[1], -x[0]], z, y);
	add(name, look, x, z, y);
}
const FULL: Span = [0, DEPOT_HEIGHT];

// ── The hall ───────────────────────────────────────────────────────────────
add("Ground", "concrete", [-60, 60], [-104, 0], [-2, 0]);
export const WALL_Z = -98;
/** Inner faces of the side walls. */
export const SIDE_X = 44;
add("HallNorth", "brick", [-46, 46], [-100, WALL_Z], FULL);
addBoth("HallSide", "brick", [SIDE_X, 46], [WALL_Z, -22], FULL);
export const DOOR_X: Span = [-14, 14];
addBoth("HallSouth", "brick", [DOOR_X[1], SIDE_X], [-24, -22], FULL);
add("HallSouth", "brick", DOOR_X, [-24, -22], [16, DEPOT_HEIGHT]);
add("HallRoof", "roof", [-46, 46], [-100, -22], [DEPOT_HEIGHT, DEPOT_HEIGHT + 1]);

// ── The yard outside, walled off from the street ───────────────────────────
addBoth("YardWall", "brick", [30, 32], [-22, -2], [0, 18]);
add("YardGate", "metal", [-32, 32], [-2, 0], [0, 18]);
/** The Boss's own car. It fills its corner, so nobody gets stuck behind it. */
export const OWN_CAR: Rect = { x0: 22, x1: 30, z0: -22, z1: -2 };
add("OwnCar", "van", [OWN_CAR.x0, OWN_CAR.x1], [OWN_CAR.z0, OWN_CAR.z1], [0, 5]);

// ── Things to walk round ───────────────────────────────────────────────────
export const BENCH: Rect = { x0: -34, x1: 34, z0: WALL_Z, z1: -91 };
export const BENCH_TOP = 3.2;
add("Bench", "metal", [BENCH.x0, BENCH.x1], [BENCH.z0, BENCH.z1], [0, BENCH_TOP]);
/** One on each side, nose to the south. */
export const CAB_X = 36;
export const CAB_Z = -61;
addBoth("ParkedCab", "car", [32, 40], [-70, -52], [0, 5]);
addBoth("TireRack", "metal", [40, SIDE_X], [-70, -52], [0, 6]);
/** The painted town. Its houses are what stops a radio signal. */
export const TOWN: Rect = { x0: -26, x1: 26, z0: -80, z1: -44 };
addBoth("TownNorth", "brick", [14, 22], [-80, -69], [0, 5]);
addBoth("TownSouth", "brick", [14, 22], [-69, -58], [0, 3.4]);
add("TownHall", "brick", [-3, 3], [-68, -57], [0, 4.4]);
add("TownSquare", "brick", [-3, 3], [-57, -46], [0, 2.8]);

export const DEPOT_BLOCKS: ReadonlyArray<Block> = blocks;
export const DEPOT_UNSEEN: ReadonlyArray<string> = ["ParkedCab", "OwnCar"];
export const DEPOT_PAINTS: Partial<Record<string, Paint>> = {
	Ground: "concreteDark",
	HallNorth: "brickSoot",
	HallSide: "brickRed",
	HallSouth: "brickSoot",
	YardWall: "brickWine",
	YardGate: "steel",
	Bench: "tealDark",
	TireRack: "iron",
	TownNorth: "brickWine",
	TownSouth: "brickTan",
	TownHall: "teal",
	TownSquare: "brickRed",
};

/** Beside your own car, for giving up. Far from the bench and both cabs. */
export const DEPOT_GIVE_UP: Spot = { x: 15, z: -11 };
/** In front of the painted town, looking at the whole hall. */
export const DEPOT_START: Spot = { x: 0, z: -37 };
export const DEPOT_FACING: Spot = { x: 0, z: -1 };

// ── What it looks like. None of this is solid ──────────────────────────────
const s = new Sketch();
const lit = (range: number, brightness: number) => ({ light: { range, brightness } });
function sign(text: string, side: Side, color: Paint = "ivory"): { lettering: Lettering } {
	return { lettering: { text, side, color } };
}
const BOTH: ReadonlyArray<-1 | 1> = [-1, 1];
function across(side: -1 | 1, from: number, to: number): Span {
	return side === 1 ? [from, to] : [-to, -from];
}

s.put("Outskirts", "asphalt", [-260, 260], [-320, 200], [-3, -2.2]);
s.put("YardFloor", "asphalt", [-30, 30], [-22, -2], [0, 0.08]);
s.put("DoorStep", "hazard", DOOR_X, [-24, -22], [0, 0.1]);

/** The big board over the bench. Every version hangs something else on it. */
export const BOARD_X: Span = [-28, 28];
export const BOARD_Y: Span = [5.6, 16.4];
s.panel("BoardFrame", "gold", "S", WALL_Z, [BOARD_X[0] - 0.6, BOARD_X[1] + 0.6], [BOARD_Y[0] - 0.6, BOARD_Y[1] + 0.6]);
s.panel("Board", "black", "S", WALL_Z, BOARD_X, BOARD_Y, 0.4);
s.panel("DepotSign", "tealDark", "S", WALL_Z, [-13, 13], [17.6, 20.8], 0.5, sign("VEGA CABS", "S", "neonAmber"));
s.panel("DepotNeon", "neonAmber", "S", WALL_Z, [-13, 13], [17.2, 17.5], 0.7);
s.put("BenchTop", "wood", [-34.3, 34.3], [WALL_Z, -90.6], [BENCH_TOP, BENCH_TOP + 0.25]);
s.panel("BenchFoot", "iron", "S", BENCH.z1, [-34, 34], [0, 0.5], 0.15);

// The town on the floor: streets, a frame, and lit windows
s.put("TownFloor", "tealDark", [TOWN.x0, TOWN.x1], [TOWN.z0, TOWN.z1], [0, 0.06]);
for (const z of [TOWN.z0, TOWN.z1]) s.put("TownEdge", "gold", [TOWN.x0, TOWN.x1], [z - 0.25, z + 0.25], [0, 0.12]);
for (const x of [TOWN.x0, TOWN.x1]) s.put("TownEdge", "gold", [x - 0.25, x + 0.25], [TOWN.z0, TOWN.z1], [0, 0.12]);
const STREETS: ReadonlyArray<readonly [Span, Span]> = [
	[
		[-26, -5],
		[-55, -49],
	],
	[
		[5, 26],
		[-55, -49],
	],
	[
		[-11, -5],
		[-77, -49],
	],
	[
		[5, 11],
		[-77, -49],
	],
	[
		[-11, 11],
		[-77, -71],
	],
];
STREETS.forEach(([x, z], i) => s.put("TownStreet", "shade", x, z, [0, 0.09 + i * 0.01]));
for (const side of BOTH) {
	s.put("TownRoof", "trim", across(side, 13.8, 22.2), [-80.2, -68.8], [5, 5.3]);
	s.put("TownRoof", "trim", across(side, 13.8, 22.2), [-68.8, -57.8], [3.4, 3.7]);
	s.panel("TownWindows", "litWarm", "S", -58, across(side, 15, 21), [1.6, 2.6], 0.1);
	const inner = side === 1 ? "W" : "E";
	s.panel("TownWindows", "litDim", inner, 14 * side, [-78, -71], [3.2, 4.2], 0.1);
	s.panel("TownWindows", "litDim", inner, 14 * side, [-67, -60], [1.6, 2.6], 0.1);
}
s.put("TownRoof", "gold", [-3.2, 3.2], [-68.2, -56.8], [4.4, 4.7]);
s.put("TownTower", "teal", [-1.2, 1.2], [-63.7, -61.3], [4.7, 7]);
s.post("TownSpire", "neonAmber", 0, -62.5, 0.8, [7, 8]);
s.panel("TownWindows", "litWarm", "S", -46, [-2.2, 2.2], [1.2, 2.2], 0.1);

for (const side of BOTH) {
	// Tires, windows and pipes along the side walls
	for (const z of [-67.4, -63.2, -59, -54.8]) {
		s.put("Tire", "rubber", across(side, 40.4, 42), [z - 1.6, z + 1.6], [2.6, 5.8], { shape: "tubeX" });
	}
	s.put("RackTop", "steel", across(side, 39.8, 44), [-70.2, -51.8], [6, 6.3]);
	const face = side === 1 ? "W" : "E";
	for (const z of [-92, -44]) s.window(face, SIDE_X * side, [z, z + 10], [7, 14], "litDim", true);
	s.put("Pipe", "iron", across(side, 43, 43.8), [-98, -24], [18.6, 19.4]);
	s.put("BayLine", "hazard", across(side, 30.6, 31), [-72, -50], [0, 0.1]);
	s.put("BayLine", "hazard", across(side, 30.6, 41), [-50.4, -50], [0, 0.1]);
	s.put("BenchLamp", "litWarm", across(side, 12, 22), [-92, -91.2], [19.6, 20], lit(34, 0.7));
	s.put("CabLampCord", "iron", across(side, 28.9, 29.1), [-61.1, -60.9], [16, DEPOT_HEIGHT]);
	s.post("CabLamp", "litWarm", 29 * side, -61, 4, [15, 16], lit(30, 0.8));
}
for (const z of [-84, -64, -44]) s.put("Rafter", "iron", [-44, 44], [z - 0.6, z + 0.6], [20.6, 21.8]);
s.put("TownLamp", "litWarm", [-5, 5], [-48.8, -48], [20, 20.5], lit(40, 0.6));
s.panel("WayOut", "black", "N", -24, [-7, 7], [16.8, 19.6], 0.3, sign("WAY OUT", "N", "neonAmber"));
s.put("YardLamp", "neonAmber", [-6, 6], [-21.8, -21], [15, 15.5], lit(30, 0.7));
for (const y of [3, 8, 13]) s.panel("GateBand", "hazard", "N", -2, [-30, 30], [y, y + 0.8], 0.15);

// The street beyond the wall
for (const [x0, x1, height, paint] of [
	[-110, -56, 34, "brickWine"],
	[-52, -6, 44, "brickSoot"],
	[-2, 50, 36, "brickTan"],
	[54, 110, 46, "brickWine"],
] as ReadonlyArray<readonly [number, number, number, Paint]>) {
	s.put("House", paint, [x0, x1], [14, 40], [-2, height]);
	for (let i = 0; i < 3; i++) {
		const from = x0 + 6 + i * 15;
		s.panel(
			"HouseWindow",
			i % 2 === 0 ? "litDim" : "litWarm",
			"N",
			14,
			[from, from + 6],
			[height - 12, height - 6],
		);
	}
}

export const DEPOT_TRIM: ReadonlyArray<Piece> = s.pieces;
