/**
 * The yard behind Market Square on benefit night, as plain data in studs. You
 * come in from the south (z near 0) and look over the ring. The cashier is on
 * the right, and Bell Street's car waits in the far left corner.
 */

import { VAN_REACH } from "shared/config/balance";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

export const HALL_BOUNDS: Rect = { x0: -90, x1: 90, z0: -130, z1: 0 };
export const WALL_HEIGHT = 20;

const blocks = new Array<Block>();
function solid(name: string, look: Look, x: Span, z: Span, y: Span): Block {
	return { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
}
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push(solid(name, look, x, z, y));
}
const FULL: Span = [0, WALL_HEIGHT];
export type Way = "west" | "east";
export const WAYS: ReadonlyArray<Way> = ["west", "east"];
export const TOWARDS: Record<Way, -1 | 1> = { west: -1, east: 1 };
export function otherWay(way: Way): Way {
	return way === "west" ? "east" : "west";
}

add("Ground", "concrete", [-90, 90], [-130, 0], [-2, 0]);
add("YardWall", "brick", [-60, 60], [-8, -6], FULL);
add("YardWall", "brick", [-60, 60], [-114, -112], FULL);
add("YardWall", "brick", [-60, -58], [-112, -8], FULL);
add("YardWall", "brick", [58, 60], [-112, -8], FULL);

// ── The ring ───────────────────────────────────────────────────────────────
export const RING: Rect = { x0: -20, x1: 20, z0: -82, z1: -42 };
/** The middle of the opening on the east and west side. */
export const GATE_Z = -62;
const GATE_HALF = 5;
export const ROPE_TOP = 4.2;
/** Anyone can see over the ropes, but nobody can jump them. The way in is under them, or by a gate. */
function rope(x: Span, z: Span): void {
	add("Rope", "metal", x, z, [0, ROPE_TOP]);
	add("RopeTop", "metal", x, z, [ROPE_TOP, 13]);
}
for (const z of [RING.z0, RING.z1]) rope([RING.x0, RING.x1], [z - 0.5, z + 0.5]);
for (const x of [RING.x0, RING.x1]) {
	rope([x - 0.5, x + 0.5], [RING.z0, GATE_Z - GATE_HALF]);
	rope([x - 0.5, x + 0.5], [GATE_Z + GATE_HALF, RING.z1]);
}
export const PEDESTAL: Spot = { x: 0, z: GATE_Z };
export const PEDESTAL_TOP = 2.6;

// ── Round the ring ─────────────────────────────────────────────────────────
/** Taller than anyone jumps: the crowd is not something to climb about on. */
add("Stand", "metal", [-58, -40], [-86, -38], FULL);
add("Stand", "metal", [40, 58], [-92, -50], FULL);
add("Barrier", "metal", [-26, 58], [-112, -98], FULL);
add("SoupStall", "concrete", [-58, -44], [-38, -8], [0, 12]);
add("Booth", "concrete", [32, 58], [-50, -22], [0, 12]);
add("CoatStall", "concrete", [42, 58], [-22, -8], [0, 12]);
/** Bell Street's car, nose towards the gate behind it. */
export const CAR_AT: Spot = { x: -50, z: -101 };
add("RivalCar", "car", [-58, -46], [-112, -92], [0, 5.6]);

export const HALL_BLOCKS: ReadonlyArray<Block> = blocks;
export const HALL_PAINTS: Partial<Record<string, Paint>> = { Ground: "pavement", YardWall: "brickSoot" };
export const HALL_UNSEEN: ReadonlyArray<string> = [
	"Rope",
	"RopeTop",
	"Stand",
	"Barrier",
	"SoupStall",
	"Booth",
	"CoatStall",
	"RivalCar",
	"CrowdRow",
	"CrowdWall",
];
export const HALL_SEE_THROUGH: ReadonlyArray<string> = ["RopeTop"];

// ── Where things happen ────────────────────────────────────────────────────
export const HALL_START: Spot = { x: 0, z: -24 };
export const HALL_FACING: Spot = { x: 0, z: -1 };
/** In front of the cashier's hatch. */
export const CASHIER: Spot = { x: 27, z: -33 };
export const CASHIER_STANDS: Spot = { x: 34.6, z: -33 };
/** Beside the open boot of their car. */
export const RIVAL_LOAD: Spot = { x: -40, z: -100 };

/** Inside the south-east corner. The box goes over the ropes and straight into the cashier's hopper. */
export const CHUTE: Spot = { x: 16.5, z: -45.5 };
/** The same as at any other place to load. */
export const CHUTE_REACH = VAN_REACH;
export const CHUTE_MOUTH = new Vector3(19, 8.6, -43);
export const CHUTE_END = new Vector3(33, 7.4, -36);
/** Where a bad shot comes down: beside the ring, on the cashier's side of the ropes. */
export const MISSED: Spot = { x: 25.5, z: -50 };

export const RUNNER_POSTS: Record<Way, Spot> = { west: { x: -33, z: -82 }, east: { x: 33, z: -82 } };
export const CHAMP_POST: Spot = { x: 0, z: -78.5 };
/** Beside the box, within arm's reach of it. */
export function besideBox(box: Spot, from: Spot): Spot {
	const [dx, dz] = [from.x - box.x, from.z - box.z];
	const gap = math.sqrt(dx * dx + dz * dz);
	if (gap < 0.5) return { x: box.x - 2.6, z: box.z };
	return { x: box.x + (dx / gap) * 2.6, z: box.z + (dz / gap) * 2.6 };
}

/** The ways a runner takes to the car, once through this gate. */
export function wayToCar(way: Way): ReadonlyArray<Spot> {
	const side = TOWARDS[way];
	const out: Array<Spot> = [
		{ x: side * 15, z: GATE_Z },
		{ x: side * 30, z: GATE_Z },
		{ x: side * 30, z: -90 },
	];
	if (way === "east") out.push({ x: -30, z: -90 });
	out.push(RIVAL_LOAD);
	return out;
}

// ── Under the ropes ────────────────────────────────────────────────────────
export const SLIDE_REACH = 6.5;
/** Clear of the ropes on the other side. */
const LANDS = 3.4;
export const SLIDE_SECONDS = 0.32;

/** Where someone standing here would come up on the other side. Nothing near the corners, or where there is a gate. */
export function slideFrom(here: Spot): Spot | undefined {
	const { x0, x1, z0, z1 } = RING;
	let best: Spot | undefined;
	let gap = SLIDE_REACH;
	const consider = (away: number, to: Spot) => {
		if (math.abs(away) >= gap) return;
		gap = math.abs(away);
		best = to;
	};
	const [cx, cz] = [math.clamp(here.x, x0 + 4, x1 - 4), math.clamp(here.z, z0 + 4, z1 - 4)];
	if (math.abs(here.x - cx) < 2) {
		for (const z of [z0, z1]) consider(here.z - z, { x: cx, z: here.z > z ? z - LANDS : z + LANDS });
	}
	if (math.abs(here.z - cz) < 2 && math.abs(here.z - GATE_Z) > GATE_HALF + 1) {
		for (const x of [x0, x1]) consider(here.x - x, { x: here.x > x ? x - LANDS : x + LANDS, z: cz });
	}
	return best;
}

export function insideRing({ x, z }: Spot): boolean {
	return x > RING.x0 && x < RING.x1 && z > RING.z0 && z < RING.z1;
}

// ── The fake purse: two tables and a row of people to hide behind ──────────
export type Table = "left" | "right";
export const TABLES: Record<Table, Spot> = { left: { x: -20, z: -31 }, right: { x: 6, z: -31 } };
export const TABLE_REACH = 7;
/** Behind the row of people, out of sight from the ring. */
export const HIDDEN_SPOT: Spot = { x: 6, z: -13 };
export const PURSE_START: Spot = { x: -7, z: -27 };
const ROW: Rect = { x0: -6, x1: 18, z0: -22, z1: -19 };
/** In the ring, facing the tables, until everyone sits down after the bell. */
export const PURSE_POSTS: Record<Way, Spot> = { west: { x: -9, z: -74 }, east: { x: 9, z: -74 } };
/** The trolleys pass each other instead of driving through each other. */
export function trolleyRoute(from: Spot, to: Spot, bend: number): ReadonlyArray<Vector3> {
	const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 + bend };
	return [from, middle, to].map(({ x, z }) => new Vector3(x, 0, z));
}
/** Round the open end of the row. */
export function hidingRoute(from: Table): ReadonlyArray<Vector3> {
	const { x, z } = TABLES[from];
	return [{ x, z }, { x: -10, z: -25 }, { x: -10, z: -13 }, HIDDEN_SPOT].map(
		(spot) => new Vector3(spot.x, 0, spot.z),
	);
}
export const PURSE_BLOCKS: ReadonlyArray<Block> = [
	solid("CrowdRow", "metal", [ROW.x0, ROW.x1], [ROW.z0, ROW.z1], [0, 13]),
];

// ── Corner team: the crowd can fill one aisle, right outside the gate ──────
export const CORNER_START: Spot = { x: 0, z: -24 };
export const CROWD_CALLS: Record<Way, Spot> = { west: { x: -9, z: -31 }, east: { x: 9, z: -31 } };
export const CALL_REACH = 6.5;
/** What the crowd fills, and what is painted on the ground beforehand. */
export function crush(way: Way): Rect {
	return way === "west" ? { x0: -40, x1: -20.5, z0: -71, z1: -50 } : { x0: 20.5, x1: 40, z0: -71, z1: -50 };
}
export function crowdWall(way: Way): Block {
	const { x0, x1, z0, z1 } = crush(way);
	return solid("CrowdWall", "metal", [x0, x1], [z0, z1], [0, 13]);
}
export function inCrush(way: Way, { x, z }: Spot): boolean {
	const { x0, x1, z0, z1 } = crush(way);
	return x > x0 - 1 && x < x1 + 1 && z > z0 && z < z1;
}
/** Someone the crowd closes on is squeezed out of it, on the near side. */
export function squeezedOut(way: Way): Spot {
	return { x: TOWARDS[way] * 27, z: -46 };
}
export const CORNER_CHAMP: Record<Way, Spot> = { west: { x: -30, z: -78 }, east: { x: 30, z: -78 } };
/** The second man waits by their car. */
export const CUTMAN_POST: Spot = { x: -30, z: -92 };

// ── People who only watch ──────────────────────────────────────────────────
export interface Fan {
	readonly x: number;
	/** Where their feet are. */
	readonly y: number;
	readonly z: number;
	readonly facing: Side;
}
export type Section = "west" | "east" | "north" | "row" | "aisle";

function stand(way: Way, z0: number, z1: number, count: number): Array<Fan> {
	const out = new Array<Fan>();
	const step = (z1 - z0) / count;
	for (let tier = 0; tier < 3; tier++) {
		for (let i = 0; i < count; i++) {
			out.push({
				x: TOWARDS[way] * (43 + tier * 6),
				y: 2 + tier * 2,
				z: z0 + step * (i + (tier % 2 === 0 ? 0.35 : 0.7)),
				facing: way === "west" ? "E" : "W",
			});
		}
	}
	return out;
}
const northRow = new Array<Fan>();
for (let i = 0; i < 9; i++) northRow.push({ x: -22 + i * 7, y: 0, z: -101 - (i % 2) * 3, facing: "S" });
const hidingRow = new Array<Fan>();
for (let i = 0; i < 9; i++) hidingRow.push({ x: -5 + i * 2.7, y: 0, z: -20.9 + (i % 2) * 1, facing: "N" });
export const FANS: Record<Section, ReadonlyArray<Fan>> = {
	west: stand("west", -85, -39, 6),
	east: stand("east", -91, -51, 5),
	north: northRow,
	row: hidingRow,
	/** Offsets from the middle of an aisle. */
	aisle: [-7, -2.4, 2.4, 7].reduce((all, x) => {
		for (const z of [-6, 0, 6]) all.push({ x, y: 0, z: z + (math.abs(x) > 5 ? 1.5 : -1.5), facing: "S" });
		return all;
	}, new Array<Fan>()),
};

// ── What it looks like. None of this is solid ──────────────────────────────
const s = new Sketch();
const lit = (range: number, brightness: number) => ({ light: { range, brightness } });
const words = (text: string, side: Side, color: Paint = "ivory") => ({ lettering: { text, side, color } });

s.put("Outskirts", "asphalt", [-260, 260], [-320, 200], [-3, -2.2]);
// Houses round the yard, so the sky meets roofs and not the end of the world.
const HOUSES: ReadonlyArray<readonly [Span, Span, number, Paint]> = [
	[[-70, -20], [-140, -116], 36, "brickWine"],
	[[-20, 28], [-144, -116], 28, "brickTan"],
	[[28, 74], [-140, -116], 40, "brickRed"],
	[[-88, -62], [-110, -58], 30, "brickRed"],
	[[-88, -62], [-58, -6], 38, "brickWine"],
	[[62, 88], [-110, -54], 32, "brickTan"],
	[[62, 88], [-54, -6], 26, "brickWine"],
];
for (const [x, z, height, paint] of HOUSES) s.put("House", paint, x, z, [-2, height]);
for (const [x, y] of [
	[-58, 24],
	[-40, 24],
	[-8, 22],
	[12, 22],
	[42, 25],
	[60, 25],
])
	s.panel("HouseWindow", (x + y) % 3 === 0 ? "glassDark" : "litDim", "S", -116, [x, x + 5], [y, y + 6], 0.3);
for (const z of [-96, -76, -40, -22]) {
	s.panel("HouseWindow", "litDim", "E", -62, [z, z + 5], [23, 28], 0.3);
	if (z !== -40) s.panel("HouseWindow", "litDim", "W", 62, [z, z + 5], [22, 25], 0.3);
}
s.put("WallCap", "trim", [-60.4, 60.4], [-114.4, -111.6], [WALL_HEIGHT, WALL_HEIGHT + 0.8]);
for (const x of [-59, 59]) s.put("WallCap", "trim", [x - 1.4, x + 1.4], [-112, -6], [WALL_HEIGHT, WALL_HEIGHT + 0.8]);

// The way in, behind you.
s.panel("Entrance", "tealDark", "N", -8, [-7, 7], [0, 13], 0.3);
s.panel("EntranceSign", "black", "N", -8, [-10, 10], [13.6, 17], 0.4, words("BENEFIT TONIGHT", "N", "roadYellow"));

// The ring: pale canvas, red skirt, one red and one blue corner.
s.put("RingSkirt", "toolRed", [-22, 22], [-84, -40], [0, 0.12]);
s.put("RingCanvas", "canvas", [-20, 20], [-82, -42], [0, 0.24]);
s.put("RingMark", "toolRed", [-5, 5], [-67, -57], [0, 0.27]);
s.put("RingMark", "canvas", [-4.4, 4.4], [-66.4, -57.6], [0, 0.3]);
for (const x of [RING.x0, RING.x1]) {
	for (const z of [RING.z0, RING.z1]) {
		const paint: Paint = x < 0 === z < -60 ? "signBlue" : "glowRed";
		s.post("CornerPost", "steel", x, z, 1.5, [0, 6.4]);
		const [px, pz] = [x - math.sign(x) * 0.9, z - math.sign(z + 62) * 0.9];
		s.put("CornerPad", paint, [px - 0.8, px + 0.8], [pz - 0.8, pz + 0.8], [1.2, 5.6]);
	}
}
for (const [y, paint] of [
	[2, "toolRed"],
	[3.1, "ivory"],
	[4.2, "signBlue"],
] as ReadonlyArray<readonly [number, Paint]>) {
	const high: Span = [y - 0.12, y + 0.12];
	for (const z of [RING.z0, RING.z1]) s.put("RopeLine", paint, [RING.x0, RING.x1], [z - 0.12, z + 0.12], high);
	for (const x of [RING.x0, RING.x1]) {
		s.put("RopeLine", paint, [x - 0.12, x + 0.12], [RING.z0, GATE_Z - GATE_HALF], high);
		s.put("RopeLine", paint, [x - 0.12, x + 0.12], [GATE_Z + GATE_HALF, RING.z1], high);
	}
}
for (const x of [RING.x0, RING.x1]) {
	for (const z of [GATE_Z - GATE_HALF, GATE_Z + GATE_HALF]) s.post("GatePost", "hazard", x, z, 0.8, [0, 5]);
	s.put("GateMat", "roadYellow", [x - 2.4, x + 2.4], [GATE_Z - 4.4, GATE_Z + 4.4], [0, 0.32]);
}

// Lamps over the ring, on wires from wall to wall.
for (const z of [-74, -50]) {
	s.put("Wire", "iron", [-59, 59], [z - 0.08, z + 0.08], [18.9, 19.06]);
	s.put("RingLamp", "litWarm", [-9, 9], [z - 0.8, z + 0.8], [17.6, 18.3], lit(46, 1));
	s.put("LampHood", "iron", [-9.6, 9.6], [z - 1.3, z + 1.3], [18.3, 18.8]);
}
for (let i = 0; i < 9; i++) {
	const x = -48 + i * 12;
	// The wires hang lowest in the middle of the yard.
	const y = 13.2 + (math.abs(x) / 48) ** 2 * 5;
	for (const z of [-28, -95]) s.ball("Bulb", i % 2 === 0 ? "litWarm" : "neonAmber", x, y, z, 1);
}

// Stands: three steps up on each side.
for (let tier = 0; tier < 3; tier++) {
	const from = 40 + tier * 6;
	const paint: Paint = tier % 2 === 0 ? "wood" : "woodDark";
	s.put("StandStep", paint, [-from - 6, -from], [-86, -38], [0, 2 + tier * 2]);
	s.put("StandStep", paint, [from, from + 6], [-92, -50], [0, 2 + tier * 2]);
}
s.put("StandRail", "steel", [-40.4, -40], [-86, -38], [3.2, 3.6]);
s.put("StandRail", "steel", [40, 40.4], [-92, -50], [3.2, 3.6]);
s.panel("Bunting", "glowRed", "E", -58, [-86, -40], [14, 17], 0.3, words("HOME", "E"));
s.panel("Bunting", "signBlue", "W", 58, [-92, -52], [14, 17], 0.3, words("VISITORS", "W"));
s.put("StandLamp", "litWarm", [-57, -55], [-64, -60], [18, 18.6], lit(34, 0.6));
s.put("StandLamp", "litWarm", [55, 57], [-74, -70], [18, 18.6], lit(34, 0.6));
s.put("NorthRail", "steel", [-26, 40], [-98.4, -98], [3, 3.4]);
for (let i = 0; i < 6; i++) s.post("RailPost", "steel", -25.6 + i * 13, -98.2, 0.4, [0, 3.2]);
s.panel("Banner", "black", "S", -112, [-22, 34], [11, 17], 0.4, words("MARKET SQUARE BENEFIT", "S", "roadYellow"));

// The cashier: the brightest thing on the right.
s.put("BoothBase", "felt", [32, 58], [-50, -22], [0, 3.4]);
s.put("BoothCounter", "ivory", [31.4, 33.4], [-40, -26], [3.4, 3.8]);
s.put("BoothBack", "felt", [37, 58], [-50, -22], [3.4, 12]);
for (const z of [
	[-50, -39.4],
	[-26.6, -22],
] as ReadonlyArray<Span>)
	s.put("BoothSide", "felt", [32, 37], z, [3.4, 12]);
s.put("BoothRoof", "gold", [31, 58], [-51, -21], [11.6, 12.4]);
s.panel("CashierSign", "black", "W", 32, [-40, -26], [9.4, 11.6], 0.5, words("CASHIER", "W", "roadYellow"));
s.put("BoothLamp", "litWarm", [33, 36], [-36, -30], [11, 11.5], lit(26, 1.2));
s.put("Hopper", "steel", [31.6, 35], [-38, -34], [6, 7.4]);
s.post("CashierMat", "litWarm", CASHIER.x, CASHIER.z, 7, [0, 0.16]);

// Soup for everyone who bought a ticket.
s.put("StallBase", "toolRed", [-58, -44], [-38, -8], [0, 3.6]);
s.put("StallTop", "ivory", [-58, -43.4], [-38, -8], [3.6, 4]);
s.put("StallRoof", "toolRed", [-58, -42.6], [-38, -8], [11.4, 12]);
for (const z of [-37, -9]) s.post("StallPost", "wood", -44.6, z, 0.7, [4, 11.4]);
s.panel("StallSign", "black", "E", -44, [-32, -14], [8.8, 11.4], 0.4, words("SOUP FOR ALL", "E", "roadYellow"));
for (const z of [-30, -23, -16]) s.post("SoupPot", "steel", -47, z, 3.2, [4, 6.6]);
s.put("StallLamp", "neonAmber", [-50, -48], [-24, -22], [10.8, 11.4], lit(26, 0.8));
s.put("CoatStall", "tealDark", [42, 58], [-22, -8], [0, 12]);
s.panel("CoatSign", "black", "W", 42, [-20, -10], [7, 10], 0.4, words("COATS", "W"));

// Bell Street's corner: cold light, so nobody mistakes it for the cashier.
s.panel("CarGate", "steel", "S", -112, [-57, -40], [0, 14], 0.4);
s.panel("CarGateSign", "signBlue", "S", -111.6, [-56, -41], [14.4, 17.6], 0.4, words("BELL STREET", "S"));
s.post("LoadMat", "neonTeal", RIVAL_LOAD.x, RIVAL_LOAD.z, 7, [0, 0.16]);
s.put("CarLamp", "litCool", [-57.6, -56], [-103, -99], [12, 12.8], lit(30, 0.9));

export const HALL_TRIM: ReadonlyArray<Piece> = s.pieces;
/** Looks solid, but the runners have to get right up to it. */
export const WALK_THROUGH: ReadonlyArray<string> = ["CornerPad"];

// ── Sizes the props share with the tests ───────────────────────────────────
export const PEDESTAL_WIDTH = 1.8;
