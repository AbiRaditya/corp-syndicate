/**
 * Last Fare, "Radio dispatch": the same market block, seen from the cab depot
 * on the roof of the market hall. Each long side of the roof looks down into
 * one yard and has its own microphone. The cabs, a grey car and the fare's
 * black car drive on the road behind the hall.
 */

import { DOOR_Z, LEDGE_HEIGHT, SIDES, STOP_IDS, StopId } from "shared/jobs/fareLayout";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Piece, Sketch, Span } from "shared/world/dressingLayout";

export type Cab = 1 | 2;
export const CABS: ReadonlyArray<Cab> = [1, 2];
/** Cab 1 is seen from the west side of the roof and cab 2 from the east side. */
export const SIDE_OF: Record<Cab, 1 | -1> = { 1: -1, 2: 1 };
export const CAB_OF: Record<StopId, Cab> = { clock: 1, fish: 2 };

// ── The roof ───────────────────────────────────────────────────────────────
export const ROOF: Rect = { x0: -26, x1: 26, z0: -190, z1: -118 };
export const DEPOT_FLOOR = 18;
/** Unseen, and higher than anyone can jump. */
const GUARD: Span = [DEPOT_FLOOR, DEPOT_FLOOR + 20];
const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}
add("RoofGuard", "metal", [ROOF.x0, ROOF.x0 + 0.6], [ROOF.z0, ROOF.z1], GUARD);
add("RoofGuard", "metal", [ROOF.x1 - 0.6, ROOF.x1], [ROOF.z0, ROOF.z1], GUARD);
add("RoofGuard", "metal", [ROOF.x0, ROOF.x1], [ROOF.z0, ROOF.z0 + 0.6], GUARD);
add("RoofGuard", "metal", [ROOF.x0, ROOF.x1], [ROOF.z1 - 0.6, ROOF.z1], GUARD);
add("DepotHut", "brick", [-9, 9], [-140, -130], [DEPOT_FLOOR, DEPOT_FLOOR + 9]);
export const RADIO_BLOCKS: ReadonlyArray<Block> = blocks;
export const UNSEEN = "RoofGuard";

/** In the middle, with a window on either hand. */
export const DEPOT_START: Spot = { x: 0, z: -164 };
/** Towards the road. West is on the left. */
export const DEPOT_FACING: Spot = { x: 0, z: -1 };
/** The microphone on each side, and how much of the edge around it counts as standing at that window. */
export function micSpot(cab: Cab): Spot {
	return { x: SIDE_OF[cab] * 21.5, z: -166 };
}
const WINDOW_FROM = 13;
export function windowAt({ x, z }: Spot): Cab | undefined {
	if (z > -141 || math.abs(x) < WINDOW_FROM) return undefined;
	return x < 0 ? 1 : 2;
}
/** Behind the hut, for giving up. */
export const FIRE_LADDER: Spot = { x: 0, z: -122 };
/** Where recruits stand, one at each window. */
export function postOf(cab: Cab): Spot {
	return { x: SIDE_OF[cab] * 22, z: -154 };
}

// ── The road behind the hall ───────────────────────────────────────────────
/** Three lanes, from the gates outwards: cabs, the fare, and whoever is in the way. */
export const LANES = { cabs: -195.5, fare: -204, grey: -212.5 };
const EAST = { cabs: 75.5, fare: 83.5 };
export function gateOf(stop: StopId): Spot {
	return { x: SIDES[stop] * 38, z: LANES.cabs };
}

/**
 * Cab 1 waits at the closed end of the road. Cab 2 is just past the gate on
 * its own side, or so far down the side road that nobody can see it.
 */
export type Parked = "end" | "corner" | "down";
export const PARKED: Record<Parked, Spot> = {
	end: { x: -58, z: LANES.grey },
	corner: { x: 60, z: LANES.grey },
	down: { x: EAST.cabs, z: -72 },
};

/** Along the road from where a cab waits to a gate. The last stretch is along the road, so it ends up across. */
export function toGate(from: Parked, stop: StopId): ReadonlyArray<Spot> {
	const start = PARKED[from];
	const gate = gateOf(stop);
	if (from === "end") return [start, { x: -50, z: LANES.cabs }, gate];
	if (from === "corner") return [start, { x: 50, z: LANES.cabs }, gate];
	return [start, { x: EAST.cabs, z: LANES.cabs + 6 }, { x: EAST.cabs - 6, z: LANES.cabs }, gate];
}
/** Behind the black car as far as the gate. A cab that is already there stays where it is. */
export function behindFare(from: Parked, stop: StopId): ReadonlyArray<Spot> {
	const start = PARKED[from];
	const { x } = gateOf(stop);
	if ((from === "end" && stop === "clock") || (from === "corner" && stop === "fish")) {
		return [start, { x: start.x - SIDES[stop], z: start.z }];
	}
	if (from === "end") return [start, { x: start.x + 9, z: LANES.fare }, { x: x - 14, z: LANES.fare }];
	if (from === "corner") return [start, { x: start.x - 9, z: LANES.fare }, { x: x + 14, z: LANES.fare }];
	return [
		start,
		{ x: EAST.cabs, z: LANES.fare + 6 },
		{ x: EAST.cabs - 6, z: LANES.fare },
		{ x: x + 14, z: LANES.fare },
	];
}
/** A cab that came too late stops short of the gate. */
export function tooLate(from: Parked, stop: StopId): ReadonlyArray<Spot> {
	const route = toGate(from, stop);
	const short = from === "end" ? -14 : 14;
	return [...route.filter((_, i) => i < route.size() - 1), { x: gateOf(stop).x + short, z: LANES.cabs }];
}

export const GREY_WAITS: Spot = { x: 0, z: LANES.grey };
/** Across from the gate, whether he gets to open it or finds a cab in front of it. */
export function greyRoute(stop: StopId): ReadonlyArray<Spot> {
	return [GREY_WAITS, { x: gateOf(stop).x - SIDES[stop] * 2, z: LANES.grey }];
}

/** Up the side road, along the back and in through a gate. It stops in the yard, in front of the doors. */
export const FARE_WAITS: Spot = { x: EAST.fare, z: -52 };
export function fareRoute(stop: StopId): ReadonlyArray<Spot> {
	const { x } = gateOf(stop);
	return [
		FARE_WAITS,
		{ x: EAST.fare, z: LANES.fare + 6 },
		{ x: EAST.fare - 6, z: LANES.fare },
		{ x: x + 5, z: LANES.fare },
		{ x, z: LANES.fare + 5 },
		{ x, z: -168 },
	];
}

// ── Where the passenger can go ─────────────────────────────────────────────
export type DoorPaint = "red" | "teal" | "amber";
export interface Address {
	readonly name: string;
	readonly paint: DoorPaint;
	/** Middle of the door, in the wall under the ledge across the yard. */
	readonly wall: Spot;
}
const NAMES: Record<StopId, ReadonlyArray<string>> = {
	clock: ["BOOKS", "LAMPS", "TEA"],
	fish: ["NETS", "ICE", "ROPE"],
};
const PAINTS: ReadonlyArray<DoorPaint> = ["red", "teal", "amber"];
export function addressesOf(stop: StopId): ReadonlyArray<Address> {
	return DOOR_Z.map((z, i) => ({ name: NAMES[stop][i], paint: PAINTS[i], wall: { x: SIDES[stop] * 50, z } }));
}
export function walkToAddress(stop: StopId, door: number): ReadonlyArray<Spot> {
	const side = SIDES[stop];
	const { z } = addressesOf(stop)[door].wall;
	return [
		{ x: side * 43.5, z: -168 },
		{ x: side * 48.6, z },
	];
}

/** The door across from someone at the edge of the roof. */
export function addressAcross(stop: StopId, here: Spot, tried: ReadonlySet<string>): Address | undefined {
	let best: Address | undefined;
	for (const each of addressesOf(stop)) {
		if (tried.has(each.name)) continue;
		if (best === undefined || math.abs(here.z - each.wall.z) < math.abs(here.z - best.wall.z)) best = each;
	}
	return best;
}

// ── What it looks like ─────────────────────────────────────────────────────
/** Down in the lane and on the low roofs, where nobody goes in this version. */
export const CLEARED: ReadonlyArray<string> = [
	"Awning",
	"ShopWindow",
	"LampString",
	"LampBulb",
	"CornerLamp",
	"StandLamp",
	"Produce",
	"Flowers",
	"Washing",
	"LinePole",
	"LaundryLine",
	"BigAwning",
	"BigAwningStripe",
	"StairRail",
	"Door",
	"DoorGlass",
	"DoorLight",
];

const s = new Sketch();
const F = DEPOT_FLOOR;
const NEON = { red: "neonRed", teal: "neonTeal", amber: "neonAmber" } as const;
const PLAIN = { red: "toolRed", teal: "teal", amber: "hazard" } as const;
s.put("RoofFelt", "shade", [ROOF.x0, ROOF.x1], [ROOF.z0, ROOF.z1], [F, F + 0.06]);
// A lit strip leads from the start to either window.
for (const cab of CABS) {
	const [near, far] = [SIDE_OF[cab] * 4, SIDE_OF[cab] * 19];
	const paint = cab === 1 ? "hazard" : "neonBlue";
	s.put("FloorStripe", paint, [math.min(near, far), math.max(near, far)], [-166.6, -165.4], [F + 0.06, F + 0.14]);
	const { x, z } = micSpot(cab);
	const desk = x + SIDE_OF[cab] * 2.6;
	s.put("Desk", "woodDark", [desk - 0.9, desk + 0.9], [z - 2.4, z + 2.4], [F, F + 3]);
	s.post("MicStem", "iron", desk, z, 0.24, [F + 3, F + 4.3]);
	s.put("MicHead", paint, [desk - 0.4, desk + 0.4], [z - 0.4, z + 0.4], [F + 4.3, F + 5.1]);
	s.put("RadioSet", "black", [desk - 0.7, desk + 0.7], [z + 0.9, z + 2.2], [F + 3, F + 4.4]);
	const post = SIDE_OF[cab] * 25.2;
	for (const at of [z - 9, z + 9]) s.post("FramePost", "iron", post, at, 0.6, [F, F + 9.4]);
	s.put("FrameLamp", "neonAmber", [post - 0.3, post + 0.3], [z - 9, z + 9], [F + 9.2, F + 9.7], {
		light: { range: 26, brightness: 0.9 },
	});
}
for (const x of [ROOF.x0 + 0.3, ROOF.x1 - 0.3]) {
	for (const y of [2.2, 4])
		s.put("RoofRailing", "iron", [x - 0.12, x + 0.12], [ROOF.z0, ROOF.z1], [F + y, F + y + 0.24]);
}
for (const z of [ROOF.z0 + 0.3, ROOF.z1 - 0.3]) {
	for (const y of [2.2, 4])
		s.put("RoofRailing", "iron", [ROOF.x0, ROOF.x1], [z - 0.12, z + 0.12], [F + y, F + y + 0.24]);
}
s.put("HutRoof", "iron", [-9.6, 9.6], [-140.6, -129.4], [F + 9, F + 9.5]);
for (const x of [-5.5, 2.5]) s.panel("HutWindow", "litWarm", "N", -140, [x, x + 3], [F + 3, F + 6.4], 0.2);
s.put("HutSign", "black", [-7.5, 7.5], [-140.4, -140], [F + 6.9, F + 8.9], {
	lettering: { text: "NIGHT CABS", side: "N", color: "neonAmber" },
});
s.post("Aerial", "iron", 6, -133, 0.4, [F + 9.5, F + 26]);
for (const y of [15, 19, 23]) s.put("AerialArm", "iron", [3.6, 8.4], [-133.1, -132.9], [F + y, F + y + 0.2]);
s.ball("AerialLamp", "neonRed", 6, F + 26.4, -133, 1);
for (const stop of STOP_IDS) {
	const side = SIDES[stop];
	for (const { wall, paint } of addressesOf(stop)) {
		const facing = side === 1 ? "W" : "E";
		s.panel("AddressDoor", PLAIN[paint], facing, wall.x, [wall.z - 3, wall.z + 3], [0.2, 8.4], 0.3);
		s.panel("AddressGlass", "litWarm", facing, wall.x, [wall.z - 1.6, wall.z + 1.6], [4.6, 7.4], 0.45);
		s.panel("AddressLight", NEON[paint], facing, wall.x, [wall.z - 4, wall.z + 4], [8.7, 9.3], 0.8);
	}
}
s.put("GateLamp", "neonAmber", [-3, 3], [-190.9, -190.3], [16, 16.6], { light: { range: 46, brightness: 1.2 } });
export const RADIO_TRIM: ReadonlyArray<Piece> = s.pieces;

export interface RoadSign {
	readonly text: string;
	readonly at: Vector3;
	readonly facing: Vector3;
	readonly width: number;
	readonly paint?: DoorPaint | "cab 1" | "cab 2";
}
const signs = new Array<RoadSign>();
for (const cab of CABS) {
	const text = cab === 1 ? "CAB 1 VIEW" : "CAB 2 VIEW";
	const at = new Vector3(SIDE_OF[cab] * 25.4, F + 11.6, micSpot(cab).z);
	signs.push({ text, at, facing: new Vector3(-SIDE_OF[cab], 0, 0), width: 14, paint: cab === 1 ? "cab 1" : "cab 2" });
}
for (const stop of STOP_IDS) {
	const { x } = gateOf(stop);
	const text = stop === "clock" ? "CLOCK GATE" : "FISH GATE";
	signs.push({ text, at: new Vector3(x, 14, -190.6), facing: new Vector3(0, 0, 1), width: 14 });
	for (const { name, paint, wall } of addressesOf(stop)) {
		const at = new Vector3(wall.x + SIDES[stop] * 0.4, LEDGE_HEIGHT + 1.8, wall.z);
		signs.push({ text: name, at, facing: new Vector3(-SIDES[stop], 0, 0), width: 9.5, paint });
	}
}
export const RADIO_SIGNS: ReadonlyArray<RoadSign> = signs;
