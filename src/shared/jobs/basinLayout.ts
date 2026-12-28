/**
 * The freight basin where two families meet, as plain data in studs. A dock on
 * either side, water between them, and dry land only far in the north, where
 * both cars wait. "west" is one family's side and "east" the other's.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Piece, Sketch, Span } from "shared/world/dressingLayout";

export const BASIN_BOUNDS: Rect = { x0: -90, x1: 90, z0: -210, z1: 0 };
export type Dock = "west" | "east";
export const DOCKS: ReadonlyArray<Dock> = ["west", "east"];
export const SIGN: Record<Dock, -1 | 1> = { west: -1, east: 1 };
export function across(dock: Dock): Dock {
	return dock === "west" ? "east" : "west";
}

const blocks = new Array<Block>();
function solid(name: string, look: Look, x: Span, z: Span, y: Span): Block {
	return { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
}
/** The same thing on both sides of the water. */
function both(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push(solid(name, look, [-x[1], -x[0]], z, y), solid(name, look, x, z, y));
}
export const WATER = 11;
/** How far north the water reaches. */
export const SHORE = -150;
both("Quay", "concrete", [WATER, 90], [SHORE, 0], [-8, 0]);
blocks.push(solid("Quay", "concrete", [-90, 90], [-210, SHORE], [-8, 0]));
blocks.push(solid("Bed", "concrete", [-WATER, WATER], [SHORE, 0], [-10, -6]));
/** Nobody ends up in the water. It is far too cold. */
both("Edge", "metal", [WATER - 0.5, WATER], [SHORE, 0], [0, 14]);
blocks.push(solid("Edge", "metal", [-WATER, WATER], [SHORE - 0.5, SHORE], [0, 14]));
both("YardWall", "brick", [88, 90], [-210, 0], [0, 16]);
for (const z of [-210, -2]) blocks.push(solid("YardWall", "brick", [-88, 88], [z, z + 2], [0, 16]));
both("Shed", "brick", [34, 88], [-14, -2], [0, 14]);
both("Stack", "metal", [66, 88], [-64, -40], [0, 10]);
both("Stack", "metal", [62, 80], [-124, -104], [0, 10]);
both("Stack", "metal", [24, 40], [-134, -118], [0, 9]);
export const BASIN_BLOCKS: ReadonlyArray<Block> = blocks;

function side(dock: Dock, x: number, z: number): Spot {
	return { x: SIGN[dock] * x, z };
}
export function startOf(dock: Dock): Spot {
	return side(dock, 34, -24);
}
export function giveUpOf(dock: Dock): Spot {
	return side(dock, 78, -24);
}
export function caseHome(dock: Dock): Spot {
	return side(dock, 50, -34);
}
/** Beside the water, where the cart stands and where it arrives. */
export const BRIDGE_Z = -62;
export function cartSpot(dock: Dock): Spot {
	return side(dock, 17, BRIDGE_Z);
}
export function wheelSpot(dock: Dock): Spot {
	return side(dock, 17, BRIDGE_Z - 16);
}
/** Where a cart that nobody stops ends up. */
export function catchBay(dock: Dock): Spot {
	return side(dock, 46, BRIDGE_Z);
}
/** The far family's hatch, a few steps from the bridge. */
export function hatchOf(dock: Dock): Spot {
	return side(dock, 50, -86);
}
export function bellSpot(dock: Dock): Spot {
	return side(dock, 17, BRIDGE_Z + 16);
}
/** Dry land and both cars. */
export const EXIT: Spot = { x: 0, z: -178 };
export const EXIT_REACH = 17;

// ── The relay ──────────────────────────────────────────────────────────────
const RELAY_FENCE_Z = -142;
const GATE_X: Span = [46, 60];
export function relayFence(dock: Dock): ReadonlyArray<Block> {
	const s = SIGN[dock];
	const run = (x: Span): Block =>
		solid("Fence", "metal", s === 1 ? x : [-x[1], -x[0]], [RELAY_FENCE_Z - 1, RELAY_FENCE_Z + 1], [0, 10]);
	return [run([WATER, GATE_X[0]]), run([GATE_X[1], 88])];
}
export function relayGate(dock: Dock): Block {
	const x: Span = dock === "east" ? GATE_X : [-GATE_X[1], -GATE_X[0]];
	return solid("RelayGate", "metal", x, [RELAY_FENCE_Z - 1, RELAY_FENCE_Z + 1], [0, 10]);
}
/** Outside, where only the other family can get to it. */
export function relayLever(dock: Dock): Spot {
	return side(dock, 53, RELAY_FENCE_Z - 8);
}
/** The one-way hatch over the water. */
export const HATCH_Z = -100;
export function slideSpot(dock: Dock): Spot {
	return side(dock, 17, HATCH_Z);
}

export const BASIN_PAINTS: Partial<Record<string, Paint>> = {
	Quay: "concrete",
	Bed: "concreteDark",
	YardWall: "brickSoot",
	Shed: "brickWine",
	Fence: "steel",
	RelayGate: "hazard",
};
export const BASIN_UNSEEN: ReadonlyArray<string> = ["Edge", "Stack"];
export const BASIN_SEE_THROUGH: ReadonlyArray<string> = ["Edge"];

// ── Scenery ────────────────────────────────────────────────────────────────
const s = new Sketch();
s.put("Water", "signBlue", [-WATER, WATER], [SHORE, 0], [-3.4, -3]);
for (let z = -146; z < 0; z += 9)
	s.put("Ripple", "puddle", [-7 + ((z * 7) % 5), 4 + ((z * 3) % 6)], [z, z + 1.4], [-3, -2.9]);
const BOXES: ReadonlyArray<Paint> = ["toolRed", "teal", "signBlue", "rust", "canvas"];
for (const block of blocks) {
	if (block.name !== "Stack") continue;
	let i = math.floor(math.abs(block.x0) + math.abs(block.z0)) + (block.x0 < 0 ? 2 : 0);
	for (let z = block.z0; z < block.z1 - 1; z += (block.z1 - block.z0) / 2) {
		for (const y of [0, 5]) {
			i += 1;
			s.put(
				"Container",
				BOXES[i % BOXES.size()],
				[block.x0 + 0.3, block.x1 - 0.3],
				[z + 0.3, z + (block.z1 - block.z0) / 2 - 0.3],
				[y, y + 4.8],
			);
		}
	}
}
for (const dock of DOCKS) {
	const k = SIGN[dock];
	const wide = (from: number, to: number): Span => (k === 1 ? [from, to] : [-to, -from]);
	s.put("QuayEdge", "hazard", wide(WATER, WATER + 1), [SHORE, -2], [0, 0.4]);
	s.put("RailMark", "roadPaint", wide(WATER + 1, 46), [BRIDGE_Z - 3, BRIDGE_Z - 2.6], [0, 0.12]);
	s.put("RailMark", "roadPaint", wide(WATER + 1, 46), [BRIDGE_Z + 2.6, BRIDGE_Z + 3], [0, 0.12]);
	s.put("CatchBay", "crate", wide(49, 51), [BRIDGE_Z - 5, BRIDGE_Z + 5], [0, 3]);
	s.put("HatchBox", dock === "west" ? "toolRed" : "teal", wide(53, 58), [-91, -81], [0, 7]);
	s.put("HatchHole", "black", wide(52.7, 53), [-89, -83], [1.4, 5.4]);
	for (const [x, z] of [
		[26, -40],
		[58, -96],
		[30, -110],
	] as ReadonlyArray<Span>) {
		s.post("LampPost", "iron", k * x, z, 0.6, [0, 14]);
		s.put("LampHead", "litWarm", [k * x - 1.4, k * x + 1.4], [z - 0.7, z + 0.7], [13.6, 14.2], {
			light: z === -110 ? undefined : { range: 44, brightness: 1.6, toward: "down" },
		});
	}
	for (let i = 0; i < 4; i++) {
		const x = 40 + i * 13;
		s.panel("ShedWindow", i % 2 === 0 ? "litWarm" : "glassDark", "N", -14, wide(x - 3, x + 3), [5, 10], 0.3);
	}
}
s.put("StopLine", "neonAmber", [-EXIT_REACH, EXIT_REACH], [EXIT.z + 14, EXIT.z + 14.5], [0, 0.16]);
s.post("LampPost", "iron", 0, EXIT.z - 12, 0.6, [0, 15]);
s.put("LampHead", "litCool", [-2, 2], [EXIT.z - 13, EXIT.z - 11], [14.6, 15.2], {
	light: { range: 52, brightness: 2, toward: "down" },
});
export const BASIN_TRIM: ReadonlyArray<Piece> = s.pieces;
/** Both families' cars, noses north. */
export const CARS: Record<Dock, Spot> = { west: { x: -24, z: -190 }, east: { x: 24, z: -190 } };

// ── The convoy: a yard of its own ──────────────────────────────────────────
const road = new Array<Block>();
road.push(solid("Quay", "asphalt", [-90, 90], [-210, 0], [-2, 0]));
for (const x of [-90, 88]) road.push(solid("YardWall", "brick", [x, x + 2], [-210, 0], [0, 16]));
for (const z of [-210, -2]) road.push(solid("YardWall", "brick", [-88, 88], [z, z + 2], [0, 16]));
/** Three walls, each with a way through on the left and on the right, and a footpath at the end. */
export const ROWS: ReadonlyArray<number> = [-62, -106, -150];
const LEFT: Span = [-50, -30];
const RIGHT: Span = [30, 50];
const PATH: Span = [78, 88];
for (const z of ROWS) {
	road.push(solid("Barrier", "concrete", [-88, LEFT[0]], [z - 1.5, z + 1.5], [0, 7]));
	road.push(solid("Barrier", "concrete", [LEFT[1], RIGHT[0]], [z - 1.5, z + 1.5], [0, 7]));
	road.push(solid("Barrier", "concrete", [RIGHT[1], PATH[0]], [z - 1.5, z + 1.5], [0, 7]));
}
export const ROAD_BLOCKS: ReadonlyArray<Block> = road;
export type Lane = "left" | "right";
export const LANES: ReadonlyArray<Lane> = ["left", "right"];
export function openingOf(row: number, lane: Lane): Rect {
	const [x0, x1] = lane === "left" ? LEFT : RIGHT;
	return { x0, x1, z0: ROWS[row] - 1.5, z1: ROWS[row] + 1.5 };
}
/** Junk a tug can push aside, or a block of concrete that nothing moves. */
export function plugOf(row: number, lane: Lane, stuck: boolean): Block {
	const { x0, x1, z0, z1 } = openingOf(row, lane);
	return solid(stuck ? "Concrete" : "Junk", "metal", [x0, x1], [z0 - 1, z1 + 1], [0, stuck ? 6 : 5]);
}
export const FLATBED_AT: Spot = { x: -12, z: -26 };
export const TUG_AT: Spot = { x: 12, z: -26 };
export const CONVOY_START: Record<Dock, Spot> = { west: { x: -18.5, z: -25 }, east: { x: 18.5, z: -25 } };
export const CONVOY_GIVE_UP: Record<Dock, Spot> = { west: { x: -76, z: -12 }, east: { x: 66, z: -12 } };
const t = new Sketch();
for (const z of ROWS) {
	for (const [x0, x1] of [
		[LEFT[0], LEFT[1]],
		[RIGHT[0], RIGHT[1]],
	]) {
		for (const x of [x0, x1]) t.put("GatePost", "hazard", [x - 0.7, x + 0.7], [z - 2, z + 2], [0, 10]);
	}
	t.put("PathSign", "signBlue", [PATH[0] - 1, PATH[0]], [z - 1.4, z + 1.4], [7, 9.4]);
}
for (const [x, z] of [
	[0, -40],
	[-62, -84],
	[62, -84],
	[-62, -128],
	[62, -128],
	[0, -166],
] as ReadonlyArray<Span>) {
	t.post("LampPost", "iron", x, z, 0.6, [0, 15]);
	t.put("LampHead", "litWarm", [x - 1.4, x + 1.4], [z - 0.7, z + 0.7], [14.6, 15.2], {
		light: { range: 50, brightness: 1.7, toward: "down" },
	});
}
for (let i = 0; i < 9; i++) {
	const z = -20 - i * 20;
	t.put("RoadDash", "roadYellow", [-40.3, -39.7], [z, z + 7], [0, 0.14]);
	t.put("RoadDash", "roadYellow", [39.7, 40.3], [z, z + 7], [0, 0.14]);
}
t.put("StopLine", "neonAmber", [-EXIT_REACH, EXIT_REACH], [EXIT.z + 14, EXIT.z + 14.5], [0, 0.16]);
export const ROAD_TRIM: ReadonlyArray<Piece> = t.pieces;
export const ROAD_PAINTS: Partial<Record<string, Paint>> = {
	Quay: "asphalt",
	YardWall: "brickSoot",
	Barrier: "concrete",
	Concrete: "concrete",
	Junk: "rust",
};
