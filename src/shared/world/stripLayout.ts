/**
 * The Strip: the one part of Ironvale every Boss shares. Plain data in world
 * studs, x to the east and z to the south. What stops people is here; what it
 * looks like is in cityLayout.
 */

import { FAMILY_SLOTS } from "shared/config/balance";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";

type Span = readonly [number, number];

export const STRIP_BOUNDS: Rect = { x0: -136, x1: 150, z0: -96, z1: 104 };

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}

// ── Ground: the car meet in the middle, a road on every side ───────────────
add("StripGround", "concrete", [-140, 154], [-140, 140], [-2, 0]);
add("StripLot", "asphalt", [-70, 70], [-60, 40], [0, 0.1]);
add("StripRoad", "asphalt", [-136, 66], [-88, -64], [0, 0.1]);
add("StripRoad", "asphalt", [-136, 150], [48, 78], [0, 0.1]);
add("StripRoad", "asphalt", [-128, -98], [-64, 48], [0, 0.1]);

// ── Buildings. They stand wall to wall, so the Strip has no way out ─────────
export interface House {
	readonly x: Span;
	readonly height: number;
}
/** Along the north road, west to east. */
export const NORTH_HOUSES: ReadonlyArray<House> = [
	{ x: [-138, -92], height: 30 },
	{ x: [-92, -44], height: 24 },
	{ x: [-44, 8], height: 34 },
	{ x: [8, 58], height: 26 },
	{ x: [58, 106], height: 32 },
	{ x: [106, 152], height: 25 },
];
for (const { x, height } of NORTH_HOUSES) add("NorthHouse", "brick", x, [-140, -96], [0, height]);

export const POOL_HALL: Rect = { x0: 92, x1: 150, z0: -58, z1: 18 };
export const POOL_HALL_HEIGHT = 24;
add("StripPoolHall", "brick", [92, 150], [-58, 18], [0, POOL_HALL_HEIGHT]);

/** Along the south road. */
export const SOUTH_HOUSE_X: ReadonlyArray<Span> = [
	[-138, -74],
	[40, 72],
	[104, 152],
];
for (const x of SOUTH_HOUSE_X) add("SouthHouse", "brick", x, [88, 140], [0, 28]);
export const GARAGE_X: Span = [-74, -22];
add("StripGarage", "garage", GARAGE_X, [88, 140], [0, 20]);
export const DINER_X: Span = [-22, 40];
add("StripDiner", "concrete", DINER_X, [88, 140], [0, 16]);
/** The street behind this gate is each family's own. */
export const GATE_X: Span = [72, 104];
add("StripGate", "metal", GATE_X, [104, 106], [0, 18]);

// ── Where the roads end ────────────────────────────────────────────────────
add("StripEast", "brick", [150, 152], [-96, 88], [0, 14]);
add("StripWest", "brick", [-138, -136], [-96, 4], [0, 14]);
/** See-through, so the freight yard behind it can be seen. */
add("StripFence", "metal", [-138, -136], [4, 88], [0, 14]);

// ── Things to walk round ───────────────────────────────────────────────────
/** The expressway crosses overhead, from north to south. */
export const DECK: Rect = { x0: -130, x1: -96, z0: -700, z1: 700 };
export const COLUMN_Z: ReadonlyArray<number> = [-56, -22, 12, 44];
/** Players must be able to walk and see under everything that crosses the Strip. */
export const DECK_CLEARANCE = 28;
for (const z of COLUMN_Z) {
	for (const x of [-131, -101]) add("StripColumn", "concrete", [x, x + 6], [z - 3, z + 3], [0, DECK_CLEARANCE]);
}
export const TOWER: Spot = { x: 81, z: -78 };
for (const dx of [-9, 9]) {
	for (const dz of [-9, 9]) {
		const [x, z] = [TOWER.x + dx, TOWER.z + dz];
		add("StripTowerLeg", "metal", [x - 1, x + 1], [z - 1, z + 1], [0, 56]);
	}
}

export const STRIP_BLOCKS: ReadonlyArray<Block> = blocks;

// ── Parking: a bay for every family ────────────────────────────────────────
export interface Bay {
	/** The middle of the car. */
	readonly car: Spot;
	/** 1 when the car's nose points south, -1 north. Towards the aisle either way. */
	readonly nose: 1 | -1;
	/** Where the Boss arrives. */
	readonly boss: Spot;
	/** Where the recruit they are proud of stands. */
	readonly friend: Spot;
}
export const BAY_WIDTH = 16;
export const CAR_SIZE = { width: 8, length: 18 };
export const BAYS: ReadonlyArray<Bay> = (() => {
	const out = new Array<Bay>();
	const perRow = FAMILY_SLOTS / 2;
	for (let i = 0; i < FAMILY_SLOTS; i++) {
		const north = i < perRow;
		const x = ((i % perRow) - (perRow - 1) / 2) * BAY_WIDTH;
		const nose = north ? 1 : -1;
		const z = north ? -45 : 25;
		out.push({
			car: { x, z },
			nose,
			boss: { x, z: z + nose * 18 },
			friend: { x: x + 5.8, z: z + nose * 7 },
		});
	}
	return out;
})();
/** Everyone arrives looking towards the pool hall. */
export const ARRIVAL_FACING: Spot = { x: 1, z: 0 };

/** Where the action button opens something. */
export const STRIP_DOORS = {
	poolHall: { x: 88, z: -10 } as Spot,
	garage: { x: -48, z: 84 } as Spot,
	district: { x: 88, z: 99 } as Spot,
};
