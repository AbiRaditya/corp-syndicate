/**
 * Last Fare, "Backseat Boss": a few narrow streets on the way to where the
 * collectors got out. North is where z shrinks. The cab starts in the south
 * west, turns off at a fork, crosses the bus street and ends in one of two
 * yards that are joined behind the last block of houses.
 */

import { rounded } from "shared/jobs/roads";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Piece, Sketch, Span } from "shared/world/dressingLayout";

export type Turn = "left" | "right";
export const TURNS: ReadonlyArray<Turn> = ["left", "right"];
export function otherTurn(turn: Turn): Turn {
	return turn === "left" ? "right" : "left";
}

export const BACKSEAT_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
add("Ground", "asphalt", [-90, 90], [-220, 0], [-2, 0]);
add("WallWest", "brick", [-90, -87], [-220, 0], [0, 24]);
add("WallEast", "brick", [87, 90], [-220, 0], [0, 24]);
add("WallNorth", "brick", [-87, 87], [-220, -218], [0, 24]);
add("WallSouth", "brick", [-87, 87], [-2, 0], [0, 24]);
add("HouseGarage", "brick", [-87, -61], [-39, -2], [0, 24]);
add("HouseSouth", "brick", [-39, 87], [-39, -2], [0, 28]);
/** Stands in the middle of the first fork. */
add("HouseFork", "brick", [-65, -35], [-101, -61], [0, 26]);
add("HouseEast", "brick", [-13, 87], [-101, -39], [0, 30]);
add("HouseBus", "brick", [-87, 19], [-149, -123], [0, 26]);
add("HouseCorner", "brick", [41, 87], [-149, -123], [0, 28]);
add("HouseWest", "brick", [-87, -27], [-218, -149], [0, 26]);
/** Between the two yards. The cab can drive round behind it. */
add("HouseYards", "brick", [8, 52], [-195, -171], [0, 24]);
export const BACKSEAT_BLOCKS: ReadonlyArray<Block> = blocks;

// ── The streets ────────────────────────────────────────────────────────────
/** The cab turns about its back seat, where the Boss sits. */
export const CAB_NOSE = 12;
export const CAB_TAIL = 5;
const START_X = -50;
const FORK_X: Record<Turn, number> = { left: -76, right: -24 };
/** On the right-hand side of the bus street, going east. The bus comes the other way. */
const [EAST_LANE, BUS_LANE] = [-108, -117.5];
const NORTH_X = 30;
export const RIDE_START: Spot = { x: START_X, z: -15 };
export const FIRST_FORK: Spot = { x: START_X, z: -30 };
export const BUS_CORNER: Spot = { x: 10, z: EAST_LANE };
export const LAST_FORK: Spot = { x: NORTH_X, z: -139 };

export const BUS_LENGTH = 30;
/** Out of one tunnel and into the other. Both ends are behind the walls, where nobody can see. */
export const BUS_ROUTE: readonly [Spot, Spot] = [
	{ x: 108, z: BUS_LANE },
	{ x: -108, z: BUS_LANE },
];

/** From wherever the cab has rolled to, round the first fork to the corner of the bus street. */
export function toBusStreet(from: Spot, turn: Turn): ReadonlyArray<Spot> {
	const x = FORK_X[turn];
	return rounded([from, { x: START_X, z: -50 }, { x, z: -50 }, { x, z: EAST_LANE }, BUS_CORNER]);
}
export function acrossBusStreet(): ReadonlyArray<Spot> {
	return rounded([BUS_CORNER, { x: NORTH_X, z: EAST_LANE }, LAST_FORK]);
}

/** The yards mirror each other about the street between them. */
export function inYard(yard: Turn, x: number, z: number): Spot {
	return { x: yard === "left" ? x : NORTH_X * 2 - x, z };
}
export const YARD_X = -4;
export function toYard(from: Spot, yard: Turn): ReadonlyArray<Spot> {
	return rounded([from, { x: NORTH_X, z: -160 }, inYard(yard, YARD_X, -160), inYard(yard, YARD_X, -185)]);
}
/** In by the other yard, round behind the houses and out into this one. */
export function roundToYard(from: Spot, yard: Turn): ReadonlyArray<Spot> {
	const other = otherTurn(yard);
	return rounded([
		from,
		{ x: NORTH_X, z: -160 },
		inYard(other, YARD_X, -160),
		inYard(other, YARD_X, -203),
		inYard(yard, YARD_X, -203),
		inYard(yard, YARD_X, -190),
	]);
}
export function cabStops(yard: Turn, round: boolean): Spot {
	return inYard(yard, YARD_X, round ? -190 : -185);
}

// ── The tail. Its middle is the middle of the car. ─────────────────────────
/** Behind a garage door beside the cab stand. */
export const TAIL_START: Spot = { x: -76, z: -12 };
export function tailToBusStreet(turn: Turn, gap: number): ReadonlyArray<Spot> {
	const x = FORK_X[turn];
	return rounded([
		TAIL_START,
		{ x: START_X, z: -12 },
		{ x: START_X, z: -50 },
		{ x, z: -50 },
		{ x, z: EAST_LANE },
		{ x: BUS_CORNER.x - gap, z: EAST_LANE },
	]);
}
export function tailDrivesOn(gap: number): ReadonlyArray<Spot> {
	return [
		{ x: BUS_CORNER.x - gap, z: EAST_LANE },
		{ x: 108, z: EAST_LANE },
	];
}
export function tailToLastFork(gap: number): ReadonlyArray<Spot> {
	// A wide corner, because it swings its back out.
	return rounded(
		[
			{ x: BUS_CORNER.x - gap, z: EAST_LANE },
			{ x: NORTH_X, z: EAST_LANE },
			{ x: NORTH_X, z: -118 },
		],
		20,
	);
}
/** After the cab into a yard, but not out of it again. */
export function tailIntoYard(yard: Turn, deep: boolean): ReadonlyArray<Spot> {
	return rounded([
		{ x: NORTH_X, z: -118 },
		{ x: NORTH_X, z: -160 },
		inYard(yard, YARD_X, -160),
		inYard(yard, YARD_X, deep ? -186 : -168),
	]);
}

// ── The yards ──────────────────────────────────────────────────────────────
export type DoorPaint = "red" | "teal" | "amber";
export interface YardDoor {
	readonly name: string;
	readonly paint: DoorPaint;
	readonly wall: Spot;
	readonly beside: Spot;
}
const NAMES: Record<Turn, ReadonlyArray<string>> = {
	left: ["HATS", "COAL", "SOUP"],
	right: ["TOYS", "RUGS", "SALT"],
};
const PAINTS: ReadonlyArray<DoorPaint> = ["red", "teal", "amber"];
const DOORS_AT: ReadonlyArray<number> = [-177, -188, -199];
export function doorsIn(yard: Turn): ReadonlyArray<YardDoor> {
	return DOORS_AT.map((z, i) => ({
		name: NAMES[yard][i],
		paint: PAINTS[i],
		wall: inYard(yard, -27, z),
		beside: inYard(yard, -23, z),
	}));
}
export const MARK_REACH = 6;
/** The collectors' own car, at the far end of their yard. */
export function theirCar(yard: Turn): Spot {
	return inYard(yard, -15, -212.5);
}
export function walkIn(yard: Turn, door: number): ReadonlyArray<Spot> {
	const { beside } = doorsIn(yard)[door];
	return [inYard(yard, -15, -206), { x: beside.x + (yard === "left" ? -1.5 : 1.5), z: beside.z }];
}
/** On the side of the doors, clear of the cab. */
export function getOut(yard: Turn, round: boolean): Spot {
	const { z } = cabStops(yard, round);
	return inYard(yard, YARD_X - 7, z);
}
/** Where a recruit waits, out of the way of every car. */
export function lookout(yard: Turn): Spot {
	return inYard(yard, -21, -182.5);
}
/** For giving up: behind the cab stand at first, and back up the street once you are on foot. */
export const STAND: Spot = { x: -56, z: -4.5 };
export const BACK_STREET: Spot = { x: 30, z: -130 };

// ── What it looks like ─────────────────────────────────────────────────────
const s = new Sketch();
s.put("Outskirts", "asphalt", [-330, 330], [-440, 220], [-3, -2.2]);
const dash = (name: string, x: Span, z: Span) => s.put(name, "roadYellow", x, z, [0, 0.12]);
for (const z of [-24, -36]) dash("LaneDash", [-50.3, -49.7], [z - 3, z + 3]);
for (const x of [-76, -24]) for (const z of [-66, -80, -94]) dash("LaneDash", [x - 0.3, x + 0.3], [z - 3, z + 3]);
for (let i = 0; i < 8; i++) dash("LaneDash", [-70 + i * 19, -62 + i * 19], [-112.3, -111.7]);
for (const z of [-130, -142]) dash("LaneDash", [29.7, 30.3], [z - 3, z + 3]);
for (const x of [-14, 6, 48, 68]) dash("LaneDash", [x - 3, x + 3], [-160.3, -159.7]);
/** Pavement along the houses, flat enough to walk over. */
const kerb = (x: Span, z: Span) => s.put("Kerb", "concrete", x, z, [0, 0.3]);
kerb([-65, -35], [-61, -59.4]);
kerb([-61, -59.4], [-39, -2]);
kerb([-40.6, -39], [-39, -2]);
kerb([-87, 19], [-123, -121.4]);
kerb([41, 87], [-123, -121.4]);
kerb([8, 52], [-171, -169.4]);
kerb([-27, -25.4], [-218, -171]);
kerb([85.4, 87], [-218, -171]);

/** Two rows of windows on a wall. Some rooms are dark. */
let lit = 0;
function windows(side: "N" | "S" | "E" | "W", at: number, along: Span, count: number, y = 11): void {
	const step = (along[1] - along[0]) / count;
	for (let i = 0; i < count; i++) {
		const from = along[0] + step * i + step / 2 - 1.8;
		for (const up of [0, 8]) {
			lit += 1;
			const pane = lit % 3 === 0 ? "litWarm" : lit % 3 === 1 ? "litDim" : "glassDark";
			s.panel("Window", pane, side, at, [from, from + 3.6], [y + up, y + up + 4.4], 0.3);
		}
	}
}
windows("E", -61, [-36, -4], 2);
windows("W", -39, [-36, -4], 2);
windows("S", -61, [-64, -36], 3, 14);
windows("W", -65, [-99, -63], 3);
windows("E", -35, [-99, -63], 3);
windows("S", -123, [-80, 16], 7);
windows("S", -123, [44, 86], 3);
windows("E", 19, [-147, -125], 2);
windows("W", 41, [-147, -125], 2);
windows("S", -171, [10, 50], 4, 14.5);
windows("W", 8, [-193, -173], 2);
windows("E", 52, [-193, -173], 2);
// The garage the tail comes out of, and the tunnels the bus uses.
s.panel("GarageDoor", "steel", "E", -61, [-19, -5], [0, 9.5], 0.3);
s.panel("GarageSign", "black", "E", -61, [-17, -7], [9.8, 11.6], 0.4, { lettering: { text: "PARKING", side: "E" } });
s.panel("Tunnel", "black", "W", 87, [-123, -101], [0, 13], 0.2);
s.panel("Tunnel", "black", "E", -87, [-123, -101], [0, 13], 0.2);
s.panel("TunnelArch", "hazard", "W", 87, [-123, -101], [13, 14], 0.8);
s.panel("TunnelArch", "hazard", "E", -87, [-123, -101], [13, 14], 0.8);
for (const [x, z] of [
	[-59, -36],
	[-13.6, -70],
	[-60, -121.8],
	[16.5, -121.8],
	[42.5, -148],
] as ReadonlyArray<readonly [number, number]>) {
	s.post("LampPost", "iron", x, z, 0.5, [0, 13]);
	s.put("StreetLamp", "neonAmber", [x - 1.4, x + 1.4], [z - 0.6, z + 0.6], [13, 13.5], {
		light: { range: 44, brightness: 1.5 },
	});
}
for (const yard of TURNS) {
	const facing = yard === "left" ? "E" : "W";
	for (const { wall, paint } of doorsIn(yard)) {
		const neon = paint === "red" ? "neonRed" : paint === "teal" ? "neonTeal" : "neonAmber";
		const plain = paint === "red" ? "toolRed" : paint === "teal" ? "teal" : "hazard";
		s.panel("YardDoor", plain, facing, wall.x, [wall.z - 2.6, wall.z + 2.6], [0, 8], 0.4);
		s.panel("YardGlass", "litDim", facing, wall.x, [wall.z - 1.3, wall.z + 1.3], [4.6, 7], 0.55);
		s.panel("YardLight", neon, facing, wall.x, [wall.z - 3.4, wall.z + 3.4], [8.2, 8.8], 0.9);
	}
	const { x } = inYard(yard, -26.4, 0);
	s.put("YardLamp", "neonAmber", [x - 0.5, x + 0.5], [-190.5, -185.5], [16, 16.6], {
		light: { range: 46, brightness: 1.8 },
	});
}
s.put("BackLamp", "neonAmber", [27, 33], [-195.6, -195], [13, 13.6], { light: { range: 34, brightness: 1.2 } });
for (const [x, z, width] of [
	[-44, -20, 6],
	[-72, -88, 7],
	[-20, -74, 6],
	[-6, -112, 8],
	[34, -134, 6],
	[0, -176, 7],
	[72, -196, 8],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.post("Puddle", "puddle", x, z, width, [0.02, 0.14]);
}
for (const [x, z, height] of [
	[-120, -250, 60],
	[-60, -262, 48],
	[0, -256, 74],
	[60, -264, 54],
	[120, -240, 66],
	[132, -130, 52],
	[-134, -120, 56],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.put("Skyline", "tower", [x - 21, x + 21], [z - 14, z + 14], [-2, height]);
}
export const BACKSEAT_TRIM: ReadonlyArray<Piece> = s.pieces;
