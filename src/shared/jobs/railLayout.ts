/**
 * The Night Whistle: the old goods station, as plain data in studs. High walls
 * all round, and inside them a different set of tracks for each version. The
 * clerk has the freight book, and wants to be under a lamp before he shows it.
 */

import { Blocks } from "shared/jobs/freightLayout";
import { pointAt, rounded, Way } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";
import { Block, Rect, Spot } from "shared/world/districtLayout";

export const RAIL_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };
/** The ground inside the walls. */
export const STATION: Rect = { x0: -86, x1: 86, z0: -216, z1: -2 };
const WALL = 22;

const at = (x: number, z: number, y = 0) => new Vector3(x, y, z);

function station(): Blocks {
	const b = new Blocks();
	b.add("Ground", "concrete", [-90, 90], [-220, 0], [-2, 0]);
	b.add("Gravel", "concrete", [STATION.x0, STATION.x1], [STATION.z0, STATION.z1], [0, 0.1]);
	b.add("WestWall", "brick", [-90, -86], [-220, 0], [0, WALL]);
	b.add("EastWall", "brick", [86, 90], [-220, 0], [0, WALL]);
	b.add("SouthWall", "brick", [-86, 86], [-2, 0], [0, WALL]);
	b.add("NorthWall", "brick", [-86, 86], [-220, -216], [0, WALL]);
	return b;
}

/** The Boss's own car, drawn by hand, tail against the wall. */
export const RAIL_CAR: Block = { name: "OwnCar", look: "car", x0: -86, x1: -78, z0: -20, z1: -2, y0: 0, y1: 5.6 };
export const RAIL_GIVE_UP: Spot = { x: -80, z: -26 };

// ── The platform in the far half ───────────────────────────────────────────
export const PLATFORM: Rect = { x0: -56, x1: 16, z0: -183.5, z1: -168.5 };
/** Low enough to step onto. */
export const PLATFORM_TOP = 1.4;
/** Where trains stop along it. */
export const DOCK_X = -20;
export const PLATFORM_EXIT: Spot = { x: -18, z: -176 };
/** Where recruits wait who went ahead on foot. */
export const PLATFORM_CREW: ReadonlyArray<Spot> = [
	{ x: -12, z: -179 },
	{ x: -12, z: -173 },
];

function platform(b: Blocks): void {
	b.add("Platform", "concrete", [PLATFORM.x0, PLATFORM.x1], [PLATFORM.z0, PLATFORM.z1], [0, PLATFORM_TOP]);
	b.add("WaitingRoom", "brick", [-50, -34], [-180.5, -171.5], [PLATFORM_TOP, 12]);
}

// ── Change the line ────────────────────────────────────────────────────────
export const LINE_ONE_Z = -162;
export const LINE_TWO_Z = -190;
const BEND = 12;
const TURN = 14;
/** Where the first switch parts the lines, and where the second one does. */
export const FIRST_SWITCH: Spot = { x: -14, z: -24 };
export const JOIN_Z = -96;
export const LAST_SWITCH: Spot = { x: 52, z: -146 };

export const APPROACH: Way = [at(-56, -24), at(FIRST_SWITCH.x, FIRST_SWITCH.z)];
export const FAST: Way = rounded([at(-14, -24), at(-2, -24), at(-2, -82), at(52, -82), at(52, JOIN_Z)], BEND);
export const BRANCH: Way = rounded([at(-14, -24), at(52, -24), at(52, JOIN_Z)], BEND);
export const RUN: Way = [at(52, JOIN_Z), at(52, LAST_SWITCH.z)];
export const TO_ONE: Way = rounded([at(52, -146), at(52, LINE_ONE_Z), at(DOCK_X, LINE_ONE_Z)], TURN);
export const TO_TWO: Way = rounded([at(52, -146), at(52, LINE_TWO_Z), at(DOCK_X, LINE_TWO_Z)], TURN);
/** Past the platform on line one, round the end and back in on line two. */
export const ROUND: Way = rounded(
	[at(DOCK_X, LINE_ONE_Z), at(-79, LINE_ONE_Z), at(-79, LINE_TWO_Z), at(DOCK_X, LINE_TWO_Z)],
	TURN,
);

/** The patrol stands east of the line with a lamp, and lights up this much of it. */
export const PATROL: Spot = { x: 80, z: -106 };
export const LOOKED_AT: Rect = { x0: 45, x1: 59, z0: -112, z1: -100 };
/** The empty wagon runs along here, between the patrol and the line. */
export const WAGON_FROM: Spot = { x: 67, z: -44 };
export const WAGON_TO: Spot = { x: 67, z: -106 };

export const LINE_START: Spot = { x: -44, z: -12 };
export const LINE_FACING: Spot = { x: -0.35, z: -1 };
/** Beside the clerk's car, on the side of its running board. */
export const BOARDING: Spot = { x: -56, z: -16 };
export const BOARDING_REACH = 9;

const l = station();
platform(l);
l.all.push(RAIL_CAR);
l.add("GoodsShed", "brick", [10, 38], [-70, -38], [0, 9]);
l.add("CoalStage", "brick", [-74, -24], [-140, -60], [0, 13]);
l.add("PatrolHut", "brick", [76, 86], [-96, -84], [0, 10]);
l.add("PlanFoot", "concrete", [-57, -36], [-41, -39], [0, 5]);
export const LINE_BLOCKS: ReadonlyArray<Block> = l.all;

// ── Loose caboose ──────────────────────────────────────────────────────────
/**
 * Down off the high line, along the wall, past the platform and up the lower
 * siding. It falls everywhere on the way to the platform and climbs everywhere
 * after it, so a caboose never comes to rest anywhere else.
 */
export const GRADE: Way = rounded(
	[
		at(-64, -18, 24),
		at(56, -18, 15.4),
		at(74, -18, 15),
		at(74, -36, 14.6),
		at(74, -146, 3.6),
		at(74, LINE_ONE_Z, 3.2),
		at(58, LINE_ONE_Z, 2.8),
		at(DOCK_X, LINE_ONE_Z, 0),
		at(-58, LINE_ONE_Z, 2.8),
		at(-74, LINE_ONE_Z, 3.2),
		at(-74, -196, 3.9),
		at(-56, -196, 4.3),
		at(-20, -196, 11),
	],
	16,
);
export const CABOOSE_START: Spot = { x: -8, z: -176 };
/** Trestles hold up the high part, and a bank of stone the low one. */
export const TRESTLES = new Array<Vector3>();
const banks = new Array<Vector3>();
const BANK_FROM = 1.6;
const BANK_TO = 8;
const BANK_STEP = 7;
for (let along = 2; along < lengthOf(GRADE); along += BANK_STEP) {
	const point = pointAt(GRADE, along);
	if (point.Y > BANK_FROM && point.Y < BANK_TO) banks.push(point);
}
for (let along = 2; along < lengthOf(GRADE); along += 20) {
	const point = pointAt(GRADE, along);
	if (point.Y >= BANK_TO) TRESTLES.push(point);
}

const g = station();
platform(g);
g.add("OwnCar", "car", [-86, -78], [-60, -42], [0, 5.6]);
export const GRADE_CAR = g.all[g.all.size() - 1];
export const GRADE_GIVE_UP: Spot = { x: -70, z: -51 };
for (const { X: x, Y: y, Z: z } of TRESTLES)
	g.add("Trestle", "metal", [x - 1.4, x + 1.4], [z - 1.4, z + 1.4], [0, y - 1]);
for (const { X: x, Y: y, Z: z } of banks)
	g.add("Bank", "concrete", [x - 3.6, x + 3.6], [z - 3.6, z + 3.6], [0, y - 0.6]);
g.add("GoodsShed", "brick", [-40, 40], [-120, -60], [0, 11]);
export const GRADE_BLOCKS: ReadonlyArray<Block> = g.all;

// ── Signal box ─────────────────────────────────────────────────────────────
export const CLERK_LINE: Way = rounded([at(-56, -136), at(-10, -136), at(-10, -28), at(12, -28)], BEND);
export const EXPRESS_LINE: Way = [at(-80, -62), at(82, -62)];
export const FREIGHT_LINE: Way = rounded([at(-80, -100), at(54, -100), at(54, -40), at(82, -40)], BEND);

export const CABIN: Rect = { x0: -20, x1: 24, z0: -16, z1: -2 };
export const CABIN_FLOOR = 9;
/** Where everyone stands to begin with, up in the cabin. */
export const CABIN_SPOT: Spot = { x: 2, z: -8 };
export const CABIN_CREW: ReadonlyArray<Spot> = [
	{ x: -9, z: -6.5 },
	{ x: 14, z: -6.5 },
];
/** The foot of the stairs. */
export const SIGNAL_START: Spot = { x: 50, z: -10 };
export const SIGNAL_LEVERS: Record<"clerk" | "express" | "freight", Spot> = {
	clerk: { x: -12, z: -12.5 },
	express: { x: 2, z: -12.5 },
	freight: { x: 16, z: -12.5 },
};
export const SIGNAL_REACH = 6.8;
/** At the window over the lit platform, in the middle of the cabin. */
export const SIGNAL_EXIT: Spot = { x: 2, z: -11 };

const c = station();
c.all.push(RAIL_CAR);
c.add("Cabin", "brick", [CABIN.x0, CABIN.x1], [CABIN.z0, CABIN.z1], [0, CABIN_FLOOR]);
c.add("CabinRail", "metal", [CABIN.x0, CABIN.x1], [CABIN.z0, CABIN.z0 + 0.6], [CABIN_FLOOR, 20]);
c.add("CabinRail", "metal", [CABIN.x0, CABIN.x0 + 0.6], [CABIN.z0, CABIN.z1], [CABIN_FLOOR, 20]);
for (let i = 0; i < CABIN_FLOOR; i++) {
	c.add("CabinStep", "metal", [CABIN.x1 + i * 2, CABIN.x1 + (i + 1) * 2], [-14, -2], [0, CABIN_FLOOR - i]);
}
c.add("LitPlatform", "concrete", [-4, 30], [-21.5, -16], [0, PLATFORM_TOP]);
c.add("WaterTower", "brick", [18, 32], [-92, -76], [0, 12]);
c.add("GoodsShed", "brick", [-70, -26], [-92, -72], [0, 9]);
export const SIGNAL_BLOCKS: ReadonlyArray<Block> = c.all;

/** Solid, but not drawn. */
export const RAIL_UNSEEN: ReadonlyArray<string> = ["OwnCar", "CabinRail"];
