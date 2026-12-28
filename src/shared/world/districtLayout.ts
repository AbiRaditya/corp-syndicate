/**
 * One family's district, as plain data in studs.
 *
 * Seen from the getaway van: x grows to the right and z shrinks going in, so
 * the entrance is z = 0 and the warehouse is at the far end (z = -238).
 * Floors are at y = 0. Everything here can be tested without Studio.
 */

import { LootKind } from "shared/carry/carryRules";

export type Look = "brick" | "concrete" | "asphalt" | "garage" | "metal" | "stripe" | "roof" | "grass" | "car" | "van";

export interface Block {
	readonly name: string;
	readonly x0: number;
	readonly x1: number;
	readonly y0: number;
	readonly y1: number;
	readonly z0: number;
	readonly z1: number;
	readonly look: Look;
}

export interface Rect {
	readonly x0: number;
	readonly x1: number;
	readonly z0: number;
	readonly z1: number;
}

/** A doorway or gap that a loot carrier has to fit through. */
export interface Passage extends Rect {
	readonly name: string;
	readonly width: number;
	readonly height: number;
}

export interface Spot {
	readonly x: number;
	readonly z: number;
}

export interface LootSpot extends Spot {
	readonly name: string;
	readonly kind: LootKind;
}

export interface Sign {
	readonly text: string;
	readonly x: number;
	readonly y: number;
	readonly z: number;
	/** Which way the sign faces: the entrance, or the main road to its left. */
	readonly facing: "entrance" | "road";
}

interface Opening {
	readonly from: number;
	readonly to: number;
	readonly height: number;
}

export const DISTRICT_BOUNDS: Rect = { x0: -100, x1: 135, z0: -240, z1: 0 };

const WALL = 2;
const blocks = new Array<Block>();

function add(
	name: string,
	look: Look,
	x: readonly [number, number],
	z: readonly [number, number],
	y: readonly [number, number],
): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}

/** A straight wall with doorways cut out and a lintel over each one. */
function wall(
	name: string,
	look: Look,
	axis: "x" | "z",
	at: number,
	from: number,
	to: number,
	height: number,
	openings: ReadonlyArray<Opening> = [],
): void {
	const put = (suffix: string, a: number, b: number, y0: number) => {
		if (b <= a || height <= y0) return;
		if (axis === "x") add(`${name}${suffix}`, look, [a, b], [at, at + WALL], [y0, height]);
		else add(`${name}${suffix}`, look, [at, at + WALL], [a, b], [y0, height]);
	};
	let cursor = from;
	openings.forEach((opening, index) => {
		put(`_${index}`, cursor, opening.from, 0);
		put(`_lintel${index}`, opening.from, opening.to, opening.height);
		cursor = opening.to;
	});
	put("_end", cursor, to, 0);
}

// ── Ground ─────────────────────────────────────────────────────────────────
add("Ground", "concrete", [-100, 135], [-240, 0], [-2, 0]);
add("MainRoad", "asphalt", [-20, 20], [-195, 0], [0, 0.1]);
add("LaneEntry", "asphalt", [-98, -20], [-74, -52], [0, 0.1]);
add("LaneSide", "asphalt", [-96, -78], [-148, -74], [0, 0.1]);
add("LaneBack", "asphalt", [-78, -26], [-148, -127], [0, 0.1]);
add("GardenLawn", "grass", [96, 133], [-130, -70], [0, 0.1]);

// ── Outer walls ────────────────────────────────────────────────────────────
wall("WestWall", "brick", "z", -100, -240, 0, 14);
wall("EastWall", "brick", "z", 133, -240, 0, 14);
wall("BackWall", "brick", "x", -240, -100, 135, 14);
wall("FrontLeft", "brick", "x", -16, -98, -70, 14);
wall("FrontRight", "brick", "x", -16, 78, 133, 14);

// ── Clinic and gym: solid for now, they only shape the street ──────────────
add("Clinic", "concrete", [-70, -30], [-50, -14], [0, 16]);
add("Gym", "brick", [30, 78], [-55, -14], [0, 16]);

// ── Garage: an opening at each end lets a crew skip the bend ───────────────
wall("GarageFront", "garage", "x", -78, -76, -24, 18, [{ from: -58, to: -42, height: 14 }]);
wall("GarageRear", "garage", "x", -127, -76, -24, 18, [{ from: -58, to: -42, height: 14 }]);
wall("GarageWest", "garage", "z", -76, -125, -78, 18);
wall("GarageEast", "garage", "z", -26, -125, -78, 18);
add("GarageRoof", "roof", [-76, -24], [-127, -76], [18, 19]);
add("GaragePillarL", "stripe", [-60, -58], [-76, -75], [0, 14]);
add("GaragePillarR", "stripe", [-42, -40], [-76, -75], [0, 14]);
add("GarageRearPillarL", "stripe", [-60, -58], [-128, -127], [0, 14]);
add("GarageRearPillarR", "stripe", [-42, -40], [-128, -127], [0, 14]);

// ── Service lane: round the garage, then into the yard from the side ───────
wall("LaneDivider", "brick", "z", -26, -150, -127, 12);
wall("LaneYardWall", "brick", "x", -152, -98, -50, 12);

// ── Pool hall: front door on the road, back door towards the yard ──────────
wall("PoolWest", "brick", "z", 30, -135, -78, 18, [{ from: -114, to: -98, height: 12 }]);
wall("PoolEast", "brick", "z", 84, -135, -78, 18);
wall("PoolSouth", "brick", "x", -78, 30, 86, 18);
wall("PoolNorth", "brick", "x", -137, 30, 86, 18, [{ from: 58, to: 74, height: 12 }]);
add("PoolRoof", "roof", [30, 86], [-137, -76], [18, 19]);
add("PoolTableA", "garage", [44, 50], [-94, -84], [0, 3]);
add("PoolTableB", "garage", [58, 64], [-94, -84], [0, 3]);

// ── Memorial garden: entered from the pool hall side, off both raid routes ─
wall("GardenFenceWest", "metal", "z", 94, -135, -70, 5, [{ from: -106, to: -92, height: 5 }]);
wall("GardenFenceNorth", "metal", "x", -135, 94, 133, 5);
wall("GardenFenceSouth", "metal", "x", -70, 94, 133, 5);
wall("PoolSideWall", "brick", "x", -137, 86, 133, 12);

// ── Loading yard and warehouse ─────────────────────────────────────────────
wall("YardWallEast", "brick", "z", 86, -195, -137, 12);
wall("YardBackLeft", "brick", "x", -197, -98, -60, 14);
wall("YardBackRight", "brick", "x", -197, 60, 86, 14);
wall("WarehouseFront", "brick", "x", -197, -60, 60, 24, [
	{ from: -35, to: -19, height: 14 },
	{ from: 19, to: 35, height: 14 },
]);
wall("WarehouseWest", "brick", "z", -60, -238, -197, 24);
wall("WarehouseEast", "brick", "z", 58, -238, -197, 24);
add("WarehouseRoof", "roof", [-60, 60], [-238, -195], [24, 25]);
add("BayPillarAL", "stripe", [-37, -35], [-195, -194], [0, 14]);
add("BayPillarAR", "stripe", [-19, -17], [-195, -194], [0, 14]);
add("BayPillarBL", "stripe", [17, 19], [-195, -194], [0, 14]);
add("BayPillarBR", "stripe", [35, 37], [-195, -194], [0, 14]);

// ── Cover, always leaving a full-width way past ────────────────────────────
add("ParkedCarA", "car", [12, 20], [-66, -48], [0, 5]);
add("ParkedCarB", "car", [-24, -16], [-118, -100], [0, 5]);
add("YardBarrier", "concrete", [-8, 8], [-172, -168], [0, 4]);
add("LaneCrates", "metal", [-98, -92], [-112, -104], [0, 5]);

// ── Getaway van ────────────────────────────────────────────────────────────
add("Van", "van", [4, 14], [-26, -8], [0, 9]);

export const DISTRICT_BLOCKS: ReadonlyArray<Block> = blocks;

/** Behind the van's rear doors, on the side facing the district. */
export const VAN_DROP: Spot = { x: 9, z: -31 };
export const SPAWN: Spot = { x: -8, z: -12 };

export const LOOT_SPOTS: ReadonlyArray<LootSpot> = [
	{ name: "Safe", kind: "cash", x: 78, z: -112 },
	{ name: "Safe", kind: "cash", x: 78, z: -102 },
	{ name: "Garage till", kind: "cash", x: -32, z: -100 },
	{ name: "Warehouse", kind: "crate", x: -27, z: -214 },
];

/** Where the practice rivals stand guard. */
export const RIVAL_POSTS: ReadonlyArray<Spot> = [
	{ x: -27, z: -186 },
	{ x: -64, z: -112 },
];

export const PASSAGES: ReadonlyArray<Passage> = [
	{ name: "garage front", x0: -58, x1: -42, z0: -78, z1: -76, width: 16, height: 14 },
	{ name: "garage rear", x0: -58, x1: -42, z0: -127, z1: -125, width: 16, height: 14 },
	{ name: "lane into yard", x0: -50, x1: -26, z0: -152, z1: -150, width: 24, height: 12 },
	{ name: "pool hall front door", x0: 30, x1: 32, z0: -114, z1: -98, width: 16, height: 12 },
	{ name: "pool hall back door", x0: 58, x1: 74, z0: -137, z1: -135, width: 16, height: 12 },
	{ name: "loading bay left", x0: -35, x1: -19, z0: -197, z1: -195, width: 16, height: 14 },
	{ name: "loading bay right", x0: 19, x1: 35, z0: -197, z1: -195, width: 16, height: 14 },
];

/** Areas tests can close off to prove that another way in still works. */
export const ROUTE_AREAS = {
	mainRoad: { x0: -24, x1: 30, z0: -150, z1: -120 } as Rect,
	garageInside: { x0: -74, x1: -26, z0: -125, z1: -78 } as Rect,
	laneBend: { x0: -98, x1: -76, z0: -150, z1: -78 } as Rect,
	garden: { x0: 96, x1: 133, z0: -130, z1: -70 } as Rect,
};

export const SIGNS: ReadonlyArray<Sign> = [
	{ text: "GARAGE", x: -50, y: 16, z: -75.8, facing: "entrance" },
	{ text: "BILLIARDS", x: 29.8, y: 15, z: -106, facing: "road" },
	{ text: "WAREHOUSE", x: 0, y: 19, z: -194.8, facing: "entrance" },
	{ text: "CLINIC", x: -50, y: 12, z: -13.8, facing: "entrance" },
	{ text: "GYM", x: 54, y: 12, z: -13.8, facing: "entrance" },
];
