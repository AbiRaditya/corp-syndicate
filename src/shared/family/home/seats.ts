/** Everything around the hall that looks like a seat, and is one. */

import { Point } from "shared/carry/carryRules";
import { GestureId } from "shared/family/home/gestures";

export interface SeatPlace extends Point {
	readonly id: string;
	/** Which way whoever sits there looks, in degrees: 0 is going in, 90 is to the right. */
	readonly facing: number;
	/** How high the seat is over the floor. */
	readonly height: number;
}

const BENCH_TOP = 1.55;
const STOOL_TOP = 1.95;
const GARDEN_TOP = 1.9;
const CHAIR_TOP = 1.55;

/** Two chairs beside the piano, for whoever wants to listen. They are brought along. */
export const CHAIRS: ReadonlyArray<SeatPlace> = [
	{ id: "chair one", x: 43.6, z: -79.7, facing: 0, height: CHAIR_TOP },
	{ id: "chair two", x: 46.8, z: -79.7, facing: 0, height: CHAIR_TOP },
];

export const SEATS: ReadonlyArray<SeatPlace> = [
	...CHAIRS,
	// Along the wall behind the tables.
	{ id: "bench one", x: 68.2, z: -79.4, facing: 0, height: BENCH_TOP },
	{ id: "bench two", x: 71.6, z: -79.4, facing: 0, height: BENCH_TOP },
	{ id: "bench three", x: 76.5, z: -79.4, facing: 0, height: BENCH_TOP },
	{ id: "bench four", x: 80, z: -79.4, facing: 0, height: BENCH_TOP },
	// Round the game table.
	{ id: "stool west", x: 61, z: -111.3, facing: 120, height: STOOL_TOP },
	{ id: "stool east", x: 67, z: -111.3, facing: -120, height: STOOL_TOP },
	{ id: "stool south", x: 64, z: -110, facing: 0, height: STOOL_TOP },
	{ id: "stool north", x: 65.9, z: -116, facing: 212, height: STOOL_TOP },
	// Out on the pavement, with the whole street to look at.
	{ id: "street one", x: 28, z: -90.7, facing: -90, height: BENCH_TOP },
	{ id: "street two", x: 28, z: -87.3, facing: -90, height: BENCH_TOP },
	{ id: "gym one", x: 27.8, z: -36.2, facing: -90, height: BENCH_TOP },
	{ id: "gym two", x: 27.8, z: -32.8, facing: -90, height: BENCH_TOP },
	// Among the trees.
	{ id: "garden one", x: 105.6, z: -71.6, facing: 0, height: GARDEN_TOP },
	{ id: "garden two", x: 109.2, z: -71.6, facing: 0, height: GARDEN_TOP },
	{ id: "garden three", x: 121.6, z: -71.6, facing: 0, height: GARDEN_TOP },
	{ id: "garden four", x: 125.2, z: -71.6, facing: 0, height: GARDEN_TOP },
];

/** From the top of a seat to the middle of whoever sits on it. */
export const SITS_OVER = 1.2;
/** Nobody sits on somebody else's lap. */
export const LAP = 2.1;

/** A few ways to sit. Everybody takes another one each time. */
export const SITTING: ReadonlyArray<GestureId> = ["sit back", "sit forward", "sit tall", "sit easy"];
/** With a table in front of them. */
export const AT_TABLE: ReadonlyArray<GestureId> = ["sit forward", "sit tall"];

export function waysToSit({ id }: SeatPlace): ReadonlyArray<GestureId> {
	return id.sub(1, 5) === "stool" ? AT_TABLE : SITTING;
}

/** One step in front of it, for getting up. */
export function inFrontOf({ x, z, facing }: SeatPlace, far = 1.9): Point {
	const angle = math.rad(facing);
	return { x: x + math.sin(angle) * far, z: z - math.cos(angle) * far };
}
