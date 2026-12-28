/**
 * Last Fare: a market block at dusk, as plain data in studs. You start on the
 * corner at the south. The market lane runs north between two rows of low
 * roofs to a square, and from there a yard on either side leads to one of the
 * two cab stops. The cab goes round the outside, behind railings all the way,
 * so nobody can follow it on foot.
 */

import { Block, Look, Post, Rect, Spot } from "shared/world/districtLayout";

type Span = readonly [number, number];
/** West is on the left for someone who has just arrived. */
export type StopId = "clock" | "fish";
export const STOP_IDS: ReadonlyArray<StopId> = ["clock", "fish"];
/** Which half of the block a stop is in. The halves mirror each other. */
export const SIDES: Record<StopId, 1 | -1> = { clock: -1, fish: 1 };

export const FARE_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
/** The same thing in both halves, given by its distance from the middle. */
function addBoth(name: string, look: Look, x: Span, z: Span, y: Span): void {
	add(`West${name}`, look, [-x[1], -x[0]], z, y);
	add(`East${name}`, look, x, z, y);
}

export const ROOF_HEIGHT = 12;
export const LEDGE_HEIGHT = 10;
/** Too high to jump onto from any roof. */
const HOUSE_HEIGHT = 26;
/** Unseen, and higher than anyone can jump from a roof. */
const GUARD_HEIGHT = 32;

// ── Ground ─────────────────────────────────────────────────────────────────
add("Ground", "concrete", [-90, 90], [-220, 0], [-2, 0]);
add("Road", "asphalt", [14, 71], [-48, -30], [0, 0.1]);
add("Road", "asphalt", [71, 88], [-218, -30], [0, 0.1]);
add("Road", "asphalt", [-70, 71], [-218, -191], [0, 0.1]);
add("Lane", "asphalt", [-10, 10], [-96, -48], [0, 0.1]);
add("Square", "asphalt", [-70, 70], [-118, -96], [0, 0.1]);

// ── Houses all round, so there is no way out ───────────────────────────────
add("HouseWest", "brick", [-90, -70], [-218, -48], [0, HOUSE_HEIGHT]);
add("HouseCorner", "brick", [-90, -36], [-48, 0], [0, HOUSE_HEIGHT]);
add("HouseSouth", "brick", [-36, 44], [-2, 0], [0, HOUSE_HEIGHT]);
add("HouseEast", "brick", [44, 88], [-29, 0], [0, HOUSE_HEIGHT]);
add("WallEast", "brick", [88, 90], [-220, 0], [0, 20]);
add("WallNorth", "brick", [-90, 88], [-220, -218], [0, 20]);

// ── The way up, in plain sight from the corner ─────────────────────────────
export const STAIR_STEPS = 12;
const STAIR_DEPTH = 2;
const STAIR_FOOT = -24;
for (let i = 0; i < STAIR_STEPS; i++) {
	const from = STAIR_FOOT - i * STAIR_DEPTH;
	add("Stair", "metal", [-36, -24], [from - STAIR_DEPTH, from], [0, ((i + 1) * ROOF_HEIGHT) / STAIR_STEPS]);
}

// ── Low roofs either side of the lane, with alleys between them ────────────
export const ROOF_ROWS: ReadonlyArray<Span> = [
	[-60, -48],
	[-78, -66],
	[-96, -84],
];
for (const z of ROOF_ROWS) {
	addBoth("Shops", "brick", [10, 70], z, [0, ROOF_HEIGHT - 1]);
	addBoth("Roof", "roof", [10, 70], z, [ROOF_HEIGHT - 1, ROOF_HEIGHT]);
}
/** Over the lane, so the roofs lead to either stop. */
add("Bridge", "metal", [-10, 10], [-59, -49], [ROOF_HEIGHT - 1, ROOF_HEIGHT]);

// ── Things to vault. There is always a way round each. ─────────────────────
export const COUNTER_HEIGHT = 3;
add("Counter", "metal", [-10, 3], [-72, -69], [0, COUNTER_HEIGHT]);
add("Counter", "metal", [-3, 10], [-92, -89], [0, COUNTER_HEIGHT]);
addBoth("Counter", "metal", [26, 42], [-131, -128], [0, COUNTER_HEIGHT]);

// ── The square, the market hall and the ledges over the yards ──────────────
add("Hall", "brick", [-26, 26], [-190, -118], [0, 18]);
add("FlowerStall", "garage", [-10, 10], [-118, -113], [0, 4]);
addBoth("Ledge", "concrete", [50, 70], [-190, -118], [0, LEDGE_HEIGHT]);

// ── Railings. The bars are drawn; these are what stops people. ─────────────
add("Rail", "metal", [13, 14], [-48, -29], [0, GUARD_HEIGHT]);
add("Rail", "metal", [14, 44], [-30, -29], [0, GUARD_HEIGHT]);
add("Rail", "metal", [10, 70], [-48, -47], [ROOF_HEIGHT, GUARD_HEIGHT]);
add("Rail", "metal", [70, 71], [-191, -47], [0, GUARD_HEIGHT]);
add("Rail", "metal", [-70, 70], [-191, -190], [0, GUARD_HEIGHT]);

/** The Boss's own car, drawn by hand. */
export const OWN_CAR: Block = { name: "OwnCar", look: "van", x0: 36, x1: 44, z0: -20, z1: -2, y0: 0, y1: 5.6 };
add(OWN_CAR.name, OWN_CAR.look, [OWN_CAR.x0, OWN_CAR.x1], [OWN_CAR.z0, OWN_CAR.z1], [OWN_CAR.y0, OWN_CAR.y1]);

export const FARE_BLOCKS: ReadonlyArray<Block> = blocks;
/** Solid but not drawn. */
export const UNSEEN: ReadonlyArray<string> = ["Rail", "OwnCar"];

// ── Where people stand ─────────────────────────────────────────────────────
export const FARE_START: Spot = { x: 0, z: -18 };
export const FARE_ARRIVAL: Spot = { x: 0, z: -1 };
/** Beside your own car, for giving up. Well away from every route. */
export const FARE_GIVE_UP: Spot = { x: 31, z: -12 };

function on(stop: StopId, x: number, z: number): Spot {
	return { x: SIDES[stop] * x, z };
}

/** The curb where the cab stops, which is also the way out. */
export function curbOf(stop: StopId): Spot {
	return on(stop, 38, -185);
}
/** Where a recruit waits and watches. */
export function scoutSpot(stop: StopId): Spot {
	return on(stop, 45, -176);
}
/** Close enough to see who gets out: the end of the yard, or the ledge above it. */
export function watchAreas(stop: StopId): { readonly yard: Rect; readonly ledge: Rect } {
	const mirror = (x0: number, x1: number, z0: number, z1: number): Rect =>
		SIDES[stop] === 1 ? { x0, x1, z0, z1 } : { x0: -x1, x1: -x0, z0, z1 };
	return { yard: mirror(26, 50, -190, -165), ledge: mirror(50, 70, -190, -152) };
}

export function within(rect: Rect, at: Spot): boolean {
	return at.x >= rect.x0 && at.x <= rect.x1 && at.z >= rect.z0 && at.z <= rect.z1;
}

/** Which stop someone can see, if any. */
export function stopSeenFrom(at: Spot): StopId | undefined {
	return STOP_IDS.find((stop) => {
		const { yard, ledge } = watchAreas(stop);
		return within(yard, at) || within(ledge, at);
	});
}

/** Pictures of both landmarks, on the walls beside the lane where everyone arrives. */
export const BOARDS: Record<StopId, Spot> = { clock: { x: -17, z: -48 }, fish: { x: 21, z: -48 } };
const BOARD_REACH = 7;

/** Which stop somebody means who points at a yard, or at its board from the start. */
export function stopPointedAt(at: Spot): StopId | undefined {
	const board = STOP_IDS.find((stop) => {
		const { x, z } = BOARDS[stop];
		return math.abs(at.x - x) <= BOARD_REACH && math.abs(at.z - z) <= 2;
	});
	if (board !== undefined) return board;
	if (at.z > -117.5 || math.abs(at.x) < 20) return undefined;
	return at.x < 0 ? "clock" : "fish";
}

// ── Doorways, in the walls of the market hall ──────────────────────────────
export type DoorPaint = "red" | "teal" | "amber";
export interface Door {
	readonly name: string;
	readonly paint: DoorPaint;
	/** Middle of the door, on the wall. */
	readonly wall: Spot;
	/** Where the Boss marks it from. */
	readonly beside: Spot;
}
export const DOOR_Z: ReadonlyArray<number> = [-179, -166, -153];
export const DOOR_WIDTH = 8;
const DOOR_NAMES: Record<StopId, ReadonlyArray<string>> = {
	clock: ["TAILOR", "RADIO", "SHOES"],
	fish: ["BAKER", "KEYS", "PHOTO"],
};
const DOOR_PAINTS: ReadonlyArray<DoorPaint> = ["red", "teal", "amber"];

export function doorsOf(stop: StopId): ReadonlyArray<Door> {
	return DOOR_Z.map((z, i) => ({
		name: DOOR_NAMES[stop][i],
		paint: DOOR_PAINTS[i],
		wall: on(stop, 26, z),
		beside: on(stop, 31, z),
	}));
}

// ── The cab ────────────────────────────────────────────────────────────────
const [EAST_ROAD, NORTH_ROAD, SOUTH_ROAD] = [79.5, -196, -39];
/** The far end of the cab stand, beside the corner. */
export const CAB_START: Spot = { x: 25, z: SOUTH_ROAD };

/** One way round the block, so which way she sets off gives nothing away. */
export function cabRoute(stop: StopId): ReadonlyArray<Spot> {
	const cut = 6;
	return [
		CAB_START,
		{ x: EAST_ROAD - cut, z: SOUTH_ROAD },
		{ x: EAST_ROAD, z: SOUTH_ROAD - cut },
		{ x: EAST_ROAD, z: NORTH_ROAD + cut },
		{ x: EAST_ROAD - cut, z: NORTH_ROAD },
		{ x: curbOf(stop).x, z: NORTH_ROAD },
	];
}
/** Behind the cab, where its rear window can be read. She always arrives heading west. */
export function rearWindow(stop: StopId): Spot {
	return { x: curbOf(stop).x + 7, z: -184 };
}

// ── Shortcuts taken with the action button ─────────────────────────────────
export interface Ride {
	readonly key: string;
	readonly label: string;
	readonly from: Post;
	readonly to: Post;
	/** How far the middle of the way rises above a straight line. */
	readonly arc: number;
	readonly seconds: number;
}
/** How close to the start of a ride counts. Height is checked as well, since a street runs beside each roof. */
export const RIDE_REACH = 8;
export const RIDES: ReadonlyArray<Ride> = STOP_IDS.reduce((all, stop) => {
	const across = SIDES[stop] * 56;
	all.push({
		key: `line ${stop}`,
		label: "Slide down the laundry line",
		from: { x: across, y: ROOF_HEIGHT, z: -92 },
		to: { x: across, y: LEDGE_HEIGHT, z: -126 },
		// Clear of the roof's edge before it drops.
		arc: 1.5,
		seconds: 1.6,
	});
	all.push({
		key: `awning ${stop}`,
		label: "Bounce off the awning",
		from: { x: across, y: 0, z: -108 },
		to: { x: across, y: LEDGE_HEIGHT, z: -127 },
		arc: 7,
		seconds: 0.9,
	});
	return all;
}, new Array<Ride>());

/** Where a rider's feet are, `share` of the way along. */
export function alongRide({ from, to, arc }: Ride, share: number): Post {
	const t = math.clamp(share, 0, 1);
	return {
		x: from.x + (to.x - from.x) * t,
		y: from.y + (to.y - from.y) * t + 4 * arc * t * (1 - t),
		z: from.z + (to.z - from.z) * t,
	};
}

/** The ride someone standing here, with their feet at this height, could take. */
export function rideAt(here: Spot, feet: number): Ride | undefined {
	return RIDES.find(({ from }) => {
		const [dx, dz] = [here.x - from.x, here.z - from.z];
		return math.sqrt(dx * dx + dz * dz) <= RIDE_REACH && math.abs(feet - from.y) < 5;
	});
}
