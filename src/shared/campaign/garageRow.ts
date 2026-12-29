/** Garage Row while Bruno runs it, on the district's own streets. */

import { Block, Spot } from "shared/world/districtLayout";

export interface Post extends Spot {
	readonly y: number;
}

// ── The forecourt ──────────────────────────────────────────────────────────

/** Three booths that look alike. The keys go to the last one. */
export const BOOTHS: ReadonlyArray<Block> = [
	{ name: "Booth", look: "metal", x0: -36, x1: -30, y0: 0, y1: 8, z0: -57, z1: -51 },
	{ name: "Booth", look: "metal", x0: -62, x1: -56, y0: 0, y1: 8, z0: -56, z1: -50 },
	{ name: "Booth", look: "metal", x0: -97, x1: -91, y0: 0, y1: 8, z0: -61, z1: -55 },
];
export const KEY_BOOTH = 2;
export const KEYS_SPOT: Spot = { x: -88, z: -58 };
export const GARAGE_LOCK: Spot = { x: -50, z: -73 };

/** Tool cages that hide a narrow aisle along the garage from the open forecourt. */
export const CAGES: ReadonlyArray<Block> = [
	{ name: "ToolCage", look: "metal", x0: -80, x1: -71, y0: 0, y1: 8, z0: -68, z1: -66 },
	{ name: "ToolCage", look: "metal", x0: -71, x1: -62, y0: 0, y1: 8, z0: -68, z1: -66 },
];
/** The car on the lift. Down, it shuts the aisle. Up, there is room to walk under it. */
export const LIFT_CAR = { x: -82, z: -71.8, width: 5, length: 7.6, height: 5, raised: 9 } as const;
export const LIFT_BLOCK: Block = {
	name: "LiftCar",
	look: "car",
	x0: LIFT_CAR.x - LIFT_CAR.width / 2,
	x1: LIFT_CAR.x + LIFT_CAR.width / 2,
	y0: 0,
	y1: LIFT_CAR.height,
	z0: LIFT_CAR.z - LIFT_CAR.length / 2,
	z1: LIFT_CAR.z + LIFT_CAR.length / 2,
};
export const LIFT_SWITCH: Spot = { x: -88, z: -68 };
/** Something to lead Bruno round. */
export const FORECOURT_CAR: Block = {
	name: "ParkedCarC",
	look: "car",
	x0: -76,
	x1: -66,
	y0: 0,
	y1: 5,
	z0: -60,
	z1: -55,
};

export const FORECOURT: ReadonlyArray<Block> = [...BOOTHS, ...CAGES];

// ── Looking around ─────────────────────────────────────────────────────────

export const SCOUT_START: Spot = { x: -8, z: -72 };
export const LOOKOUTS: ReadonlyArray<{ readonly at: Spot; readonly title: string }> = [
	{ at: { x: -20, z: -70 }, title: "BUS STOP" },
	{ at: { x: -50, z: -70 }, title: "PIT" },
];
/** Along the open side of the cages, then away up the service lane. */
export const TRUCK_ROUTE: ReadonlyArray<Spot> = [
	{ x: 24, z: -61.5 },
	{ x: -33, z: -61.5 },
	{ x: -59, z: -61.5 },
	{ x: -85, z: -62 },
	{ x: -87, z: -120 },
];
export const TRUCK_SPEED = 13;
export const STOP_SECONDS = 4.5;

// ── The shift bell ─────────────────────────────────────────────────────────

/** Behind the clinic, out of sight of the booth and the shutter. */
export const CLOCK: Spot = { x: -84, z: -28 };
export type Wire = "red" | "amber" | "blue";
export const BELL_WIRE: Wire = "amber";
export interface Junction {
	readonly wire: Wire;
	readonly box: Spot;
	/** The way its wire runs over the ground, from the clock. */
	readonly path: ReadonlyArray<Spot>;
}
export const JUNCTIONS: ReadonlyArray<Junction> = [
	{
		wire: "red",
		box: { x: -74, z: -44 },
		path: [CLOCK, { x: -90, z: -34 }, { x: -90, z: -41 }, { x: -74, z: -41 }, { x: -74, z: -44 }],
	},
	{
		wire: "amber",
		box: { x: -95, z: -48 },
		path: [CLOCK, { x: -78, z: -34 }, { x: -78, z: -38 }, { x: -95, z: -38 }, { x: -95, z: -48 }],
	},
	{
		wire: "blue",
		box: { x: -84, z: -50 },
		path: [CLOCK, { x: -84, z: -50 }],
	},
];

// ── The fight ──────────────────────────────────────────────────────────────

export const SHOWDOWN_START: Spot = { x: 9, z: -33 };
export const BRUNO_POST: Post = { x: -84, y: 0, z: -56 };
export const SENTRY_POST: Post = { x: -46, y: 0, z: -66 };
/** Where he stands to look at the clock. */
export const AT_THE_CLOCK: Spot = { x: -84, z: -33 };
/** The short way from the booth back to the shutter. */
export const DIRECT_WAY: Spot = { x: -60, z: -61 };
export const BELL_AT = 1.5;
/** He checks every hand on it, twice. */
export const CLOCK_SECONDS = 22;
