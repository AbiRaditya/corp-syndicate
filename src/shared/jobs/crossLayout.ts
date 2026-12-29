/**
 * The parking garage of The Double Cross, as plain data in studs. You come in
 * at the south west. Two decks face each other over an open well, and the only
 * way between them on the ground goes round it: south, east, north. A lift, a
 * gallery and a ramp hop over the wall in between, for whoever has no crew to
 * bring. Everyone else stays on the ground, so rivals never need the ramp.
 */

import { distance } from "shared/carry/carryRules";
import { Block, Look, Post, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

export const GARAGE_BOUNDS: Rect = { x0: -90, x1: 90, z0: -150, z1: 0 };
export const UPSTAIRS = 12;
const WALL_HEIGHT = 24;
/** Higher than anyone jumps from up there. */
const GUARD_TOP = 22;

const blocks = new Array<Block>();
function solid(name: string, look: Look, x: Span, z: Span, y: Span): Block {
	return { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
}
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push(solid(name, look, x, z, y));
}

// ── Ground, with a hole in it ──────────────────────────────────────────────
export const WELL: Rect = { x0: -16, x1: 28, z0: -84, z1: -36 };
add("Ground", "concrete", [-90, 90], [WELL.z1, 0], [-2, 0]);
add("Ground", "concrete", [-90, 90], [-150, WELL.z0], [-2, 0]);
add("Ground", "concrete", [-90, WELL.x0], [WELL.z0, WELL.z1], [-2, 0]);
add("Ground", "concrete", [WELL.x1, 90], [WELL.z0, WELL.z1], [-2, 0]);
add("PitFloor", "asphalt", [-17, 29], [-85, -35], [-13, -12]);
/** Anyone lower than this has fallen in, and is put back where they started. */
export const FELL_IN = -4;

add("OuterWall", "concrete", [-66, 78], [-8, -6], [0, WALL_HEIGHT]);
add("OuterWall", "concrete", [-66, 78], [-132, -130], [0, WALL_HEIGHT]);
add("OuterWall", "concrete", [-66, -64], [-130, -8], [0, WALL_HEIGHT]);
add("OuterWall", "concrete", [76, 78], [-130, -8], [0, WALL_HEIGHT]);

/** Low enough to look over, and unseen above that so nobody jumps in. */
export const RAIL_TOP = 3.6;
function rail(x: Span, z: Span): void {
	add("WellRail", "metal", x, z, [0, RAIL_TOP]);
	add("WellGuard", "metal", x, z, [RAIL_TOP, 11]);
}
for (const z of [WELL.z0, WELL.z1]) rail([WELL.x0, WELL.x1], [z - 0.3, z + 0.3]);
for (const x of [WELL.x0, WELL.x1]) rail([x - 0.3, x + 0.3], [WELL.z0, WELL.z1]);

// ── Our deck, west ─────────────────────────────────────────────────────────
/** Nobody walks from here to the north side on the ground. */
add("DeckWall", "concrete", [-64, -40], [-85, -83], [0, 14]);
/** The second car lift stands in the gap. Nobody walks through it either way. */
export const SHAFT: Rect = { x0: -40, x1: -28, z0: -90, z1: -79 };
export const SHAFT_TOP = 32;
add("Shaft", "metal", [SHAFT.x0, SHAFT.x1], [SHAFT.z0, SHAFT.z1], [0, SHAFT_TOP]);
export const OWN_CAR: Block = solid("OwnCar", "car", [-64, -46], [-60, -52], [0, 5.6]);
blocks.push(OWN_CAR);
add("ParkedCar", "car", [-64, -46], [-44, -36], [0, 5.6]);
add("ParkedCar", "car", [-64, -46], [-77, -69], [0, 5.6]);
add("DeskA", "metal", [-46, -40], [-26, -18], [0, 3]);
add("DeckSlab", "concrete", [-64, -46], [-83, -8], [11, UPSTAIRS]);

// ── The gallery and the ramp ───────────────────────────────────────────────
export const GALLERY: Rect = { x0: -28, x1: -16, z0: -84, z1: -36 };
/** Its foot is at the north end. */
export const RAMP: Rect = { x0: -28, x1: -16, z0: -110, z1: -84 };
add("Gallery", "concrete", [GALLERY.x0, GALLERY.x1], [GALLERY.z0, GALLERY.z1], [11, UPSTAIRS]);
add("DeckGuard", "metal", [-28.6, -28], [GALLERY.z0, GALLERY.z1], [11, GUARD_TOP]);
add("DeckGuard", "metal", [-16, -15.4], [GALLERY.z0, GALLERY.z1], [11, GUARD_TOP]);
add("DeckGuard", "metal", [-28, -16], [-36, -35.4], [11, GUARD_TOP]);
for (const x of [
	[-28.6, -28],
	[-16, -15.4],
] as ReadonlyArray<Span>)
	add("RampGuard", "metal", x, [RAMP.z0, RAMP.z1], [0, GUARD_TOP]);
for (const z of [-59, -72]) add("Column", "concrete", [-28, -27], [z, z + 1], [0, 11]);

/** Where the lift stands, and the platform that goes up and down in it. */
export const PAD: Spot = { x: -34, z: -41 };
export const PAD_HALF = 5;
for (const x of [-40, -29]) {
	for (const z of [-47, -36]) add("LiftPost", "metal", [x, x + 1], [z, z + 1], [0, 20]);
}

// ── The other deck, east, and the way out, north ───────────────────────────
add("ParkedCar", "car", [58, 76], [-60, -52], [0, 5.6]);
add("ParkedCar", "car", [58, 76], [-78, -70], [0, 5.6]);
add("DeskB", "metal", [52, 58], [-34, -26], [0, 3]);
add("DeckSlab", "concrete", [58, 76], [-130, -8], [11, UPSTAIRS]);
for (const [x, z] of [
	[-47.4, -52],
	[-47.4, -69],
	[-47.4, -36],
	[58, -52],
	[58, -70],
	[58, -42],
	[58, -96],
] as ReadonlyArray<readonly [number, number]>)
	add("Column", "concrete", [x, x + 1.4], [z, z + 1.4], [0, 11]);

add("Booth", "metal", [-4, 4], [-112, -104], [0, 9]);
export const COUNTER_TOP = 3.2;
add("TollCounter", "metal", [-4, 4], [-104, -102.4], [0, COUNTER_TOP]);
add("PocketWall", "concrete", [-41, -40], [-120, -85], [0, 14]);
add("ArmGuard", "metal", [-41, -40], [-130, -120], [0, GUARD_TOP]);

/** Where their car waits, and where it gets stuck. It drives nose first to the west. */
export const LANE_Z = -126;
export const THEIR_CAR_X = 60;
export const STUCK_X = -31;
export function theirCar(x: number): Block {
	return solid("TheirCar", "car", [x - 9, x + 9], [LANE_Z - 4, LANE_Z + 4], [0, 5.6]);
}

export const GARAGE_BLOCKS: ReadonlyArray<Block> = blocks;
/** Solid for as long as it stands there. */
export const PARKED: Block = theirCar(THEIR_CAR_X);
export const STUCK: Block = theirCar(STUCK_X);
export const GARAGE_PAINTS: Partial<Record<string, Paint>> = {
	Ground: "asphalt",
	PitFloor: "shade",
	OuterWall: "concreteDark",
	DeckWall: "concrete",
	PocketWall: "concrete",
	DeckSlab: "concrete",
	Gallery: "concrete",
	Column: "concrete",
	LiftPost: "hazard",
};
export const GARAGE_UNSEEN: ReadonlyArray<string> = [
	"WellRail",
	"WellGuard",
	"DeckGuard",
	"RampGuard",
	"ArmGuard",
	"Shaft",
	"OwnCar",
	"TheirCar",
	"ParkedCar",
	"DeskA",
	"DeskB",
	"Booth",
	"TollCounter",
];
export const GARAGE_SEE_THROUGH: ReadonlyArray<string> = ["WellGuard", "DeckGuard", "ArmGuard"];

// ── Heights ────────────────────────────────────────────────────────────────
export function within(rect: Rect, { x, z }: Spot): boolean {
	return x >= rect.x0 && x <= rect.x1 && z >= rect.z0 && z <= rect.z1;
}

/** How high the floor is that someone upstairs stands on here. 0 where there is only ground. */
export function upperFloor(at: Spot): number {
	if (within(GALLERY, at)) return UPSTAIRS;
	if (!within(RAMP, at)) return 0;
	return (UPSTAIRS * (at.z - RAMP.z0)) / (RAMP.z1 - RAMP.z0);
}

/** With their feet this high, someone is on the gallery or the ramp and out of a rival's reach. */
export const OFF_THE_GROUND = 3;

// ── Where things happen ────────────────────────────────────────────────────
export const GARAGE_START: Spot = { x: -29, z: -22 };
/** Towards the lift, with their deck in the corner of the eye. */
export const GARAGE_FACING: Spot = { x: 0.35, z: -1 };
/** Behind the boot of your own car. */
export const CAR_LOAD: Spot = { x: -42, z: -56 };
/** Beside its bonnet: near enough to be the car, too far to give up by accident while loading. */
export const GIVE_UP: Spot = { x: -42, z: -67.5 };

/** Where a case lies, and how high. On stands in front of the counters, so a recruit can walk right up to it. */
export const DESK_A: Post = { x: -38.2, y: 1.6, z: -22 };
export const DESK_B: Post = { x: 50.2, y: 1.6, z: -30 };
export const TOLL_CASE: Post = { x: -0.5, y: COUNTER_TOP, z: -101.4 };
export const BROKER_A: Spot = { x: -48.5, z: -22 };
export const BROKER_B: Spot = { x: 60.5, z: -30 };

export const NICO_START: Spot = { x: 46.6, z: -30 };
export const VINCE_START: Spot = { x: 48, z: -112 };
/** Beside the case and not between it and the ramp. */
export const TOLL_STAND: Spot = { x: 2.6, z: -99.6 };
export const THEIR_LOAD: Spot = { x: 58, z: -118 };
/** What falls out of their boot at the toll arm. */
export const SPILLS: ReadonlyArray<Spot> = [
	{ x: -16, z: -126 },
	{ x: -9, z: -126 },
];
/** Where they stand about once their car is stuck. */
export const STUCK_POSTS: ReadonlyArray<Spot> = [
	{ x: -5, z: -119 },
	{ x: 4, z: -122 },
];
export const RAMP_FOOT: Spot = { x: -22, z: -114 };
/** Where they wait for somebody who has to come down with the lift. */
export const BELOW_LIFT: Spot = { x: -42.5, z: -33 };

/** Where to stand to pick something up here, coming from there. The desks and the counter have one good side. */
export function besideCase(at: Spot, from: Spot): Spot {
	const near = (spot: Spot) => math.abs(at.x - spot.x) + math.abs(at.z - spot.z) < 1;
	if (near(DESK_A)) return { x: DESK_A.x + 3, z: DESK_A.z };
	if (near(DESK_B)) return { x: DESK_B.x - 3, z: DESK_B.z };
	if (near(TOLL_CASE)) return TOLL_STAND;
	const [dx, dz] = [from.x - at.x, from.z - at.z];
	const gap = math.sqrt(dx * dx + dz * dz);
	if (gap < 0.5) return { x: at.x + 2.6, z: at.z };
	return { x: at.x + (dx / gap) * 2.6, z: at.z + (dz / gap) * 2.6 };
}

// ── Round the well on foot ─────────────────────────────────────────────────
const SOUTH_EAST: Spot = { x: 34, z: -26 };
const NORTH_EAST: Spot = { x: 34, z: -95 };
/** Between the desk and the lift, for whoever is on the way to our car. */
const WEST_BEND: Spot = { x: -41.5, z: -33.5 };

/** Past the lift, for whoever goes on to the second one. */
const CAR_BEND: Spot = { x: -41.5, z: -58 };

/** 0 on our deck and along the south, 1 on theirs, 2 along the north. */
export function sideOf({ x, z }: Spot): 0 | 1 | 2 {
	if (z < WELL.z0) return 2;
	return x > WELL.x0 && z < WELL.z1 ? 1 : 0;
}
/** The toll booth with its counter, and the ramp, with room for shoulders. */
const IN_THE_WAY: ReadonlyArray<Rect> = [
	{ x0: -5.6, x1: 5.6, z0: -113.6, z1: -100.9 },
	{ x0: -30, x1: -14, z0: -111, z1: -84 },
];
const BESIDE_BOOTH: Spot = { x: -9.6, z: -97 };
const BELOW_BOOTH: Spot = { x: -9.6, z: -116.5 };
const BEHIND_BOOTH: Spot = { x: 10, z: -117 };
/** Round the foot of the ramp, on the way to the back of the second lift. */
const BEHIND_RAMP: Spot = { x: -34.3, z: -115 };
/** Ways round them, from no detour at all to the longest. */
const DETOURS: ReadonlyArray<ReadonlyArray<Spot>> = [
	[],
	[BESIDE_BOOTH],
	[BELOW_BOOTH],
	[BEHIND_BOOTH],
	[BESIDE_BOOTH, BELOW_BOOTH],
	[BELOW_BOOTH, BESIDE_BOOTH],
	[BEHIND_RAMP],
	[BELOW_BOOTH, BEHIND_RAMP],
	[BEHIND_RAMP, BELOW_BOOTH],
	[BESIDE_BOOTH, BELOW_BOOTH, BEHIND_RAMP],
	[BEHIND_RAMP, BELOW_BOOTH, BESIDE_BOOTH],
];
/** Whether a straight walk stays clear of this. */
function misses(rect: Rect, from: Spot, to: Spot): boolean {
	let [enter, leave] = [0, 1];
	for (const [a, b, low, high] of [
		[from.x, to.x, rect.x0, rect.x1],
		[from.z, to.z, rect.z0, rect.z1],
	]) {
		if (math.abs(b - a) < 1e-3) {
			if (a <= low || a >= high) return true;
			continue;
		}
		const [first, second] = [(low - a) / (b - a), (high - a) / (b - a)];
		enter = math.max(enter, math.min(first, second));
		leave = math.min(leave, math.max(first, second));
	}
	return enter >= leave;
}
/** The shortest way across the north side that touches nothing. */
function detour(from: Spot, to: Spot): ReadonlyArray<Spot> {
	let best = DETOURS[0];
	let shortest = math.huge;
	for (const way of DETOURS) {
		let length = 0;
		let at = from;
		for (const corner of [...way, to]) {
			const clear = IN_THE_WAY.every((rect) => misses(rect, at, corner));
			length += clear ? distance(at, corner) : math.huge;
			at = corner;
		}
		if (length < shortest) [best, shortest] = [way, length];
	}
	return best;
}
function behindLift({ x, z }: Spot): boolean {
	return x < WELL.x0 && z < -34 && z >= WELL.z0;
}
function behindPost(at: Spot): boolean {
	return behindLift(at) && at.x > -40 && at.z < -50;
}

/** Every corner to turn on the ground, and then the place itself. */
export function wayTo(from: Spot, to: Spot): ReadonlyArray<Spot> {
	const [a, b] = [sideOf(from), sideOf(to)];
	const out = new Array<Spot>();
	if (a === 0 && b !== 0) {
		if (behindPost(from)) out.push(CAR_BEND);
		if (behindLift(from)) out.push(WEST_BEND);
		out.push(SOUTH_EAST);
		if (b === 2) out.push(NORTH_EAST);
	} else if (a === 1) {
		if (b === 0) out.push(SOUTH_EAST);
		if (b === 2) out.push(NORTH_EAST);
	} else if (a === 2 && b !== 2) {
		for (const via of detour(from, NORTH_EAST)) out.push(via);
		out.push(NORTH_EAST);
		if (b === 0) out.push(SOUTH_EAST);
	}
	if (b === 0 && behindLift(to) && !behindLift(from)) {
		out.push(WEST_BEND);
		if (behindPost(to)) out.push(CAR_BEND);
	} else if (a === 0 && b === 0 && behindLift(from) && !behindLift(to)) {
		if (behindPost(from)) out.push(CAR_BEND);
		out.push(WEST_BEND);
	}
	if (b === 2) for (const via of detour(out.size() > 0 ? out[out.size() - 1] : from, to)) out.push(via);
	out.push(to);
	return out;
}

/** This near a corner counts as having turned it. */
const CORNER_REACH = 5;
/** And this far past it nobody goes back for it. */
const CORNER_LEFT = 14;

/** Where to head now. `turned` is the last corner somebody took, so nobody walks back to one that is behind them. */
export function headFor(here: Spot, to: Spot, turned: Spot | undefined): { readonly at: Spot; readonly turned?: Spot } {
	let last = turned;
	for (const corner of wayTo(here, to)) {
		if (corner === to) break;
		if (distance(here, corner) <= CORNER_REACH) last = corner;
		else if (corner !== last || distance(here, corner) > CORNER_LEFT) return { at: corner, turned: last };
	}
	return { at: to, turned: last };
}

// ── The passenger lift ─────────────────────────────────────────────────────
export const LIFT_SPEED = 8;
/** Where the lift lets go of you upstairs, a step away from its gate. */
export const LANDING: Spot = { x: -23.5, z: -41 };
/** Step here and it goes. Nothing to press, so it works with your hands full. */
export function onPad({ x, z }: Spot, margin = 0): boolean {
	return math.abs(x - PAD.x) <= 3.8 + margin && math.abs(z - PAD.z) <= 3.8 + margin;
}
export function atGate({ x, z }: Spot, margin = 0): boolean {
	return x <= -25.4 + margin && math.abs(z - PAD.z) <= 4 + margin;
}

// ── Going down: two car lifts ──────────────────────────────────────────────
/** Under the gallery. The Boss is up on it before anybody has looked round. */
export const DOWN_START: Spot = { x: -22, z: -39.5 };
export const DOWN_FACING: Spot = { x: -0.15, z: -1 };
/** Each case waits upstairs beside its own lift. */
export const UP_HERE: Post = { x: -24, y: UPSTAIRS, z: -49.5 };
export const UP_THERE: Post = { x: -24, y: UPSTAIRS, z: -76 };
export const ROLL_REACH = 7.5;
/** The middle of the second lift, and where a case stands on the first. */
export const SHAFT_MIDDLE: Spot = { x: (SHAFT.x0 + SHAFT.x1) / 2, z: (SHAFT.z0 + SHAFT.z1) / 2 };
export const ON_PAD: Spot = { x: PAD.x - 2.6, z: PAD.z - 2.8 };
/** Where they roll off: beside the car, in front of the second lift, or behind it on the north side. */
export const ROLLS_OFF: Post = { x: -42.5, y: 0, z: -50 };
export const FRONT_DOOR: Post = { x: -35, y: 0, z: -73.5 };
export const BACK_DOOR: Post = { x: -34.4, y: 0, z: -96 };
/** He leans on the booth until something rolls out. */
export const NICO_WAITS: Spot = { x: 14, z: -98 };

// ── Counteroffer: the marks and the chute ──────────────────────────────────
/** His case goes on the first, yours on the second, and whoever stands between them can reach both. */
export const HIS_MARK: Post = { x: -18.5, y: 0, z: -117 };
export const OUR_MARK: Post = { x: -4.5, y: 0, z: -117 };
export const BETWEEN: Post = { x: -11.5, y: 0, z: -117 };
export const NICO_DEALS: Spot = { x: -1.8, z: -117.6 };
/** Put it down this close to the middle, and he nudges it onto its mark. */
export const MARK_SNAP = 14;
export const BETWEEN_REACH = 4;
export const DEAL_REACH = 9;
/** On the gallery, and where things come out beside your car. */
export const CHUTE_TOP: Spot = { x: -26.4, z: -58.5 };
export const CHUTE_LANDS: Post = { x: -41.5, y: 0, z: -58.5 };
/** The trough ends above everyone's head. */
export const CHUTE_ROUTE: ReadonlyArray<Vector3> = [new Vector3(-28, 13.2, -58.5), new Vector3(-39, 8.6, -58.5)];

// ── What it looks like. None of this is solid ──────────────────────────────
const s = new Sketch();
const lit = (range: number, brightness: number) => ({ light: { range, brightness } });
const words = (text: string, side: Side, color: Paint = "ivory") => ({ lettering: { text, side, color } });

for (const [x, z] of [
	[
		[-260, 260],
		[0, 200],
	],
	[
		[-260, 260],
		[-340, -150],
	],
	[
		[-260, -90],
		[-150, 0],
	],
	[
		[90, 260],
		[-150, 0],
	],
] as ReadonlyArray<readonly [Span, Span]>)
	s.put("Outskirts", "asphalt", x, z, [-3, -0.4]);
const HOUSES: ReadonlyArray<readonly [Span, Span, number, Paint]> = [
	[[-88, -30], [-156, -134], 40, "brickWine"],
	[[-30, 26], [-160, -134], 31, "brickTan"],
	[[26, 98], [-156, -134], 46, "brickRed"],
	[[-90, -68], [-132, -72], 34, "brickTan"],
	[[-90, -68], [-72, -6], 42, "brickRed"],
	[[80, 100], [-132, -66], 38, "brickWine"],
	[[80, 100], [-66, -6], 30, "brickSoot"],
	[[-66, 78], [-4, 14], 33, "brickSoot"],
];
for (const [x, z, height, paint] of HOUSES) s.put("House", paint, x, z, [-2, height]);
for (const [x, y] of [
	[-78, 29],
	[-52, 32],
	[-16, 25],
	[8, 25],
	[38, 34],
	[62, 30],
])
	s.panel("HouseWindow", x === -52 || x === 38 ? "glassDark" : "litDim", "S", -134, [x, x + 6], [y, y + 5], 0.3);
for (const z of [-104, -84, -50, -26]) {
	s.panel("HouseWindow", "litDim", "E", -68, [z, z + 5], [26, 30], 0.3);
	if (z !== -84) s.panel("HouseWindow", "litDim", "W", 80, [z, z + 5], [25, 28.6], 0.3);
}
for (const z of [-131, -7])
	s.put("WallCap", "trim", [-66.4, 78.4], [z - 1.4, z + 1.4], [WALL_HEIGHT, WALL_HEIGHT + 0.8]);
for (const x of [-65, 77]) s.put("WallCap", "trim", [x - 1.4, x + 1.4], [-130, -8], [WALL_HEIGHT, WALL_HEIGHT + 0.8]);
s.panel("Entrance", "steel", "N", -8, [-8, 20], [0, 12], 0.3);
s.panel("EntranceSign", "signBlue", "N", -8, [-8, 20], [12.6, 16.6], 0.4, words("NO WAY OUT HERE", "N"));
s.panel("Banner", "signBlue", "S", -130, [-26, 34], [13, 20], 0.4, words("CITY PARKING", "S"));

for (const [y, paint] of [
	[5, "gold"],
	[10.6, "trim"],
] as ReadonlyArray<readonly [number, Paint]>)
	s.panel("WallBand", paint, "S", -130, [-39, 76], [y, y + 1.2], 0.25);

// The well: a level further down, with somebody's cars in it.
for (const z of [WELL.z0, WELL.z1]) s.put("PitWall", "concreteDark", [-16.4, 28.4], [z - 0.2, z + 0.2], [-12, -0.02]);
for (const x of [WELL.x0, WELL.x1]) s.put("PitWall", "concreteDark", [x - 0.2, x + 0.2], [-84, -36], [-12, -0.02]);
for (const y of [-9.4, -4.6]) {
	s.put("PitBand", y < -6 ? "teal" : "gold", [-16, 28], [-83.9, -83.7], [y, y + 0.7]);
	s.put("PitBand", y < -6 ? "teal" : "gold", [27.7, 27.9], [-84, -36], [y, y + 0.7]);
}
for (const [x, z, paint] of [
	[-5, -72, "toolRed"],
	[14, -58, "ivory"],
	[2, -46, "teal"],
] as ReadonlyArray<readonly [number, number, Paint]>) {
	s.put("PitCar", paint, [x - 3.6, x + 3.6], [z - 4, z + 4], [-11.6, -8.8]);
	s.put("PitCarRoof", "glassDark", [x - 3, x + 3], [z - 2.4, z + 1.8], [-8.8, -7]);
}
s.put("PitLamp", "litCool", [3, 9], [-83.6, -83], [-3.6, -2.8], lit(34, 1));
for (const y of [1.9, 3.5]) {
	const high: Span = [y - 0.14, y + 0.14];
	for (const z of [WELL.z0, WELL.z1]) s.put("RailBar", "hazard", [-16, 28], [z - 0.14, z + 0.14], high);
	for (const x of [WELL.x0, WELL.x1]) s.put("RailBar", "hazard", [x - 0.14, x + 0.14], [-84, -36], high);
}
for (let i = 0; i <= 4; i++) {
	for (const x of [WELL.x0, WELL.x1]) s.post("RailPost", "iron", x, -84 + i * 12, 0.5, [0, 3.6]);
	if (i > 0 && i < 4) for (const z of [WELL.z0, WELL.z1]) s.post("RailPost", "iron", -16 + i * 11, z, 0.5, [0, 3.6]);
}

// Amber is our side, teal is theirs: bands along both decks and rings on the floor.
s.put("DeckBand", "gold", [-46.2, -45.8], [-83, -8], [10.6, 12.6]);
s.put("DeckBand", "teal", [57.8, 58.2], [-130, -8], [10.6, 12.6]);
s.put("Parapet", "concrete", [-46.6, -46], [-83, -8], [12.6, 15]);
s.put("Parapet", "concrete", [58, 58.6], [-130, -8], [12.6, 15]);
s.panel("LevelSign", "black", "E", -45.8, [-34, -10], [12.8, 15.4], 0.3, words("DECK A", "E", "roadYellow"));
s.panel("LevelSign", "black", "W", 57.8, [-54, -30], [12.8, 15.4], 0.3, words("DECK B", "W", "neonTeal"));
for (const [x, z, paint] of [
	[-55, -30, "ivory"],
	[-55, -64, "signBlue"],
	[67, -44, "toolRed"],
	[67, -90, "gold"],
] as ReadonlyArray<readonly [number, number, Paint]>) {
	s.put("RoofCar", paint, [x - 8, x + 8], [z - 3.6, z + 3.6], [12.6, 15.4]);
	s.put("RoofCarTop", "glassDark", [x - 4, x + 5], [z - 3, z + 3], [15.4, 17.4]);
}
for (const [x, z, paint] of [
	[-55, -40, "teal"],
	[-55, -73, "ivory"],
	[67, -56, "brickWine"],
	[67, -74, "signBlue"],
] as ReadonlyArray<readonly [number, number, Paint]>) {
	const nose = x < 0 ? 1 : -1;
	s.put("CarBody", paint, [x - 8.8, x + 8.8], [z - 3.8, z + 3.8], [1, 3.4]);
	s.put("CarRoof", "glassDark", [x - 5, x + 4], [z - 3.2, z + 3.2], [3.4, 5.4]);
	for (const at of [-5.4, 5.4]) s.put("CarWheels", "black", [x + at - 1.3, x + at + 1.3], [z - 4, z + 4], [0, 2.4]);
	const face = x + nose * 8.8;
	s.put("CarLamps", "litDim", [face - 0.1, face + 0.1], [z - 3.2, z + 3.2], [2, 2.7]);
}
for (const [x, z] of [
	[-55, -48],
	[-55, -64.6],
	[67, -65],
	[67, -46],
])
	s.put("BayLine", "ivory", [x - 9, x + 9], [z - 0.15, z + 0.15], [0, 0.05]);

// Both desks: a counter under a lamp, one with an amber mat and one with a teal one.
for (const [desk, front, mat, color] of [
	[solid("", "metal", [-46, -40], [-26, -18], [0, 3]), -40, "neonAmber", "roadYellow"],
	[solid("", "metal", [52, 58], [-34, -26], [0, 3]), 52, "neonTeal", "neonTeal"],
] as ReadonlyArray<readonly [Block, number, Paint, Paint]>) {
	const [x, z]: [Span, Span] = [
		[desk.x0, desk.x1],
		[desk.z0, desk.z1],
	];
	const middle = (desk.z0 + desk.z1) / 2;
	const out = front < 0 ? 1 : -1;
	s.put("DeskBase", "woodDark", x, z, [0, 2.7]);
	s.put("DeskTop", "wood", [x[0] - 0.3, x[1] + 0.3], [z[0] - 0.3, z[1] + 0.3], [2.7, 3]);
	s.put("DeskPhone", "black", [desk.x0 + 2.6, desk.x0 + 3.8], [desk.z0 + 0.8, desk.z0 + 2], [3, 3.6]);
	s.post("DeskPole", "iron", (desk.x0 + desk.x1) / 2, desk.z1 - 0.8, 0.4, [3, 9.4]);
	s.put("DeskSign", "black", [x[0], x[1]], [middle - 3.4, middle + 3.4], [8.2, 10.4], {
		lettering: { text: "BROKER", side: front < 0 ? "E" : "W", color },
	});
	s.put("DeskLamp", "litWarm", [x[0] + 1.4, x[1] - 1.4], [middle - 1.6, middle + 1.6], [7.8, 8.2], lit(24, 1.1));
	// The case stands on this, in front of the desk.
	const stand = front + out * 1.8;
	s.put("CaseStand", "iron", [stand - 1.3, stand + 1.3], [middle - 1, middle + 1], [0, 1.6]);
	s.put("DeskMat", mat, [stand - 2.4, stand + 2.4], [middle - 3, middle + 3], [0, 0.1]);
}

// The gallery and the ramp.
for (const [x, side] of [
	[-28.2, -1],
	[-15.8, 1],
]) {
	s.put("GalleryBand", side < 0 ? "gold" : "hazard", [x - 0.2, x + 0.2], [-84, -36], [10.8, 12.1]);
	for (const y of [13.8, 15.2]) {
		// The lift's gate stands in the gap on the west side.
		const to = side < 0 ? -46 : -36;
		s.put("GalleryRail", "steel", [x - 0.12, x + 0.12], [-84, to], [y - 0.12, y + 0.12]);
	}
	for (let i = 0; i < 5; i++) s.post("GalleryPost", "iron", x, -83.6 + i * (side < 0 ? 9.2 : 11.8), 0.4, [12, 15.2]);
	// Down the ramp the rail follows its slope: 26 along and 12 down.
	const length = math.sqrt(26 * 26 + 12 * 12) / 2;
	s.put("RampRail", "steel", [x - 0.12, x + 0.12], [-97 - length, -97 + length], [8.98, 9.22], {
		turn: [-math.deg(math.atan(12 / 26)), 0, 0],
	});
	for (const [z, y] of [
		[-90.5, 9],
		[-97, 6],
		[-103.5, 3],
	])
		s.post("RampPost", "iron", x, z, 0.4, [y, y + 3.2]);
}
s.put("GalleryEnd", "steel", [-28, -16], [-35.9, -35.6], [13.7, 13.9]);
s.put("GalleryEnd", "steel", [-28, -16], [-35.9, -35.6], [15.1, 15.3]);
s.put("RampSign", "black", [-26, -18], [-83.4, -83], [18, 20.4], words("TO THE TOLL ARM", "S", "roadYellow"));
s.post("RampSignPost", "iron", -28.3, -83.2, 0.5, [12, 20.4]);
s.post("RampSignPost", "iron", -15.7, -83.2, 0.5, [12, 20.4]);
s.put("RampSignBar", "iron", [-28.3, -15.7], [-83.4, -83], [20.4, 20.8]);
s.put("RampFoot", "hazard", [-28, -16], [-111.4, -110.2], [0, 0.08]);
s.put("GalleryLamp", "litWarm", [-24, -20], [-66, -58], [10.5, 10.95], lit(30, 0.9));

// The lift: hazard posts, and a word on top.
for (const z of [-46.5, -35.5]) s.put("LiftBeam", "hazard", [-40, -28], [z - 0.4, z + 0.4], [19.2, 20]);
for (const x of [-39.5, -28.5]) s.put("LiftBeam", "hazard", [x - 0.4, x + 0.4], [-46.5, -35.5], [19.2, 20]);
s.put("LiftSign", "black", [-38.6, -29.4], [-35.7, -35.3], [20, 22.8], words("LIFT", "S", "roadYellow"));
s.put("LiftRing", "neonAmber", [-38.6, -29.4], [-45.6, -36.4], [0, 0.07]);
s.put("GateMat", "neonAmber", [-28, -25.4], [-45, -37], [UPSTAIRS, UPSTAIRS + 0.08]);
s.put("LiftFloor", "iron", [-38, -30], [-45, -37], [0, 0.12]);

// The toll booth, the arm, and the way out nobody gets through.
s.put("BoothBase", "toolRed", [-4, 4], [-112, -104], [0, 3.2]);
s.put("BoothGlass", "litWarm", [-3.6, 3.6], [-111.6, -104.4], [3.2, 7.4], lit(30, 1.1));
for (const x of [-3.8, 3.8]) for (const z of [-111.8, -104.2]) s.post("BoothPost", "ivory", x, z, 0.5, [3.2, 7.6]);
s.put("BoothRoof", "toolRed", [-5, 5], [-113, -101.6], [7.6, 8.4]);
s.put("BoothSign", "black", [-4.4, 4.4], [-102, -101.6], [8.4, 10.8], words("PAY HERE", "S", "roadYellow"));
s.put("BoothCounter", "ivory", [-4, 4], [-104, -102.4], [0, COUNTER_TOP]);
s.put("LuggageShelf", "steel", [-4, 4], [-102.4, -100.6], [COUNTER_TOP - 0.2, COUNTER_TOP]);
s.put("CoinMachine", "steel", [2.2, 3.8], [-104, -103], [COUNTER_TOP, 5.8]);
s.put("ExitGate", "glassDark", [-64.1, -63.7], [-130, -120], [0, 13]);
s.put("ExitSign", "neonRed", [-63.7, -63.4], [-129, -121], [13.6, 16.6], words("EXIT", "E"));
s.put("ArmPost", "hazard", [-41.2, -39.8], [-120.8, -119.4], [0, 4.6]);
s.put("ArmSign", "black", [-40.8, -40.2], [-130, -120], [8.6, 11], words("EXACT CHANGE", "E", "neonRed"));
s.put("ArmLamp", "neonRed", [-41, -40], [-120.6, -119.6], [4.8, 5.8], lit(24, 1));
for (const x of [-20, 6, 32]) s.put("LaneDash", "roadYellow", [x - 4, x + 4], [-120.2, -119.8], [0, 0.05]);
for (const z of [-46, -62, -78]) s.put("LaneDash", "roadYellow", [42.8, 43.2], [z - 4, z + 4], [0, 0.05]);
for (const x of [-10, 10, 30]) s.put("LaneDash", "roadYellow", [x - 4, x + 4], [-22.2, -21.8], [0, 0.05]);
s.put("DeckLamp", "litCool", [66, 68], [-122, -100], [10.5, 10.95], lit(34, 0.9));
s.put("DeckLamp", "litWarm", [-56, -54], [-62, -50], [10.5, 10.95], lit(30, 1));
s.post("LoadMat", "neonAmber", CAR_LOAD.x, CAR_LOAD.z, 6, [0, 0.09]);
s.post("LoadMat", "neonTeal", THEIR_LOAD.x, THEIR_LOAD.z, 5, [0, 0.09]);

// The second car lift, shut unless tonight's call needs it.
for (const x of [SHAFT.x0 + 0.5, SHAFT.x1 - 0.5]) {
	for (const z of [SHAFT.z0 + 0.5, SHAFT.z1 - 0.5])
		s.put("Mast", "steel", [x - 0.4, x + 0.4], [z - 0.4, z + 0.4], [0, SHAFT_TOP]);
}
for (const z of [SHAFT.z0 + 0.5, SHAFT.z1 - 0.5]) s.put("MastTop", "hazard", [-40, -28], [z - 0.5, z + 0.5], [31, 32]);

/** Looks solid, but people have to get right up to it. */
export const WALK_THROUGH: ReadonlyArray<string> = ["CaseStand", "LuggageShelf"];

export const GARAGE_TRIM: ReadonlyArray<Piece> = s.pieces;
