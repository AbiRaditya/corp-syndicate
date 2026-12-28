/**
 * Last Pickup, "Split floor": a cold store built on a slope. The car stands on
 * the street floor. Half a storey up on the left is one hall, half a storey
 * down on the right is the other, and one lift between them serves all three.
 * Each hall also has its own stairs, a long way round for full hands.
 *
 * Everything under a floor is solid, so where someone stands says how high
 * they are.
 */

import { Block, Look, Post, Rect, Spot } from "shared/world/districtLayout";
import { Piece, Sketch, Span } from "shared/world/dressingLayout";

export type Level = "up" | "street" | "down";
export type Hall = "up" | "down";
export const HALLS: ReadonlyArray<Hall> = ["up", "down"];
/** Crew and rivals find their way as long as no floor is more than 5 studs from the street. */
export const HEIGHTS: Record<Level, number> = { up: 4.5, street: 0, down: -4.5 };
export const FLOOR_BOUNDS: Rect = { x0: -74, x1: 74, z0: -134, z1: 2 };

const BOTTOM = -6;
const TALL = 20;
const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}

// ── The three floors ───────────────────────────────────────────────────────
/** Where the halls meet the street floor, and where the stairs reach out of them. */
const EDGE = -62;
const STAIRS_FROM = -44;
export const LIFT: Rect = { x0: -8, x1: 8, z0: -78, z1: EDGE };
export const HALL_AREA: Record<Hall, Rect> = {
	up: { x0: -70, x1: LIFT.x0, z0: -130, z1: EDGE },
	down: { x0: LIFT.x1, x1: 70, z0: -130, z1: EDGE },
};
export const STAIRS: Record<Hall, Rect> = {
	up: { x0: -70, x1: -54, z0: EDGE, z1: STAIRS_FROM },
	down: { x0: 54, x1: 70, z0: EDGE, z1: STAIRS_FROM },
};
add("StreetFloor", "asphalt", [-54, 54], [EDGE, 0], [BOTTOM, 0]);
add("StreetFloor", "asphalt", [-70, -54], [STAIRS_FROM, 0], [BOTTOM, 0]);
add("StreetFloor", "asphalt", [54, 70], [STAIRS_FROM, 0], [BOTTOM, 0]);
add("UpperFloor", "concrete", [-70, LIFT.x0], [-130, EDGE], [BOTTOM, HEIGHTS.up]);
add("LowerFloor", "concrete", [LIFT.x1, 70], [-130, EDGE], [BOTTOM, HEIGHTS.down]);
add("ShaftFloor", "metal", [LIFT.x0, LIFT.x1], [LIFT.z0, LIFT.z1], [BOTTOM, -5.6]);
export const STEPS = 9;
for (let i = 0; i < STEPS; i++) {
	const from = STAIRS_FROM - i * 2;
	const rise = ((i + 1) * HEIGHTS.up) / STEPS;
	add("Stair", "metal", [STAIRS.up.x0, STAIRS.up.x1], [from - 2, from], [BOTTOM, rise]);
	add("Stair", "metal", [STAIRS.down.x0, STAIRS.down.x1], [from - 2, from], [BOTTOM, -rise]);
}

// ── Walls ──────────────────────────────────────────────────────────────────
add("WallWest", "brick", [-72, -70], [-132, 2], [BOTTOM, TALL]);
add("WallEast", "brick", [70, 72], [-132, 2], [BOTTOM, TALL]);
add("WallSouth", "brick", [-70, 70], [0, 2], [BOTTOM, TALL]);
add("WallNorth", "brick", [-70, 70], [-132, -130], [BOTTOM, TALL]);
/** Between the halls, behind the lift. */
add("CoolingPlant", "garage", [LIFT.x0, LIFT.x1], [-130, LIFT.z0], [BOTTOM, 17]);
/** Wire mesh along the upper hall, too high to climb, and beside both flights of stairs. */
const MESH = 14;
add("Mesh", "metal", [STAIRS.up.x1, LIFT.x0], [EDGE, EDGE + 0.6], [HEIGHTS.up, MESH]);
add("Mesh", "metal", [STAIRS.up.x1 - 0.6, STAIRS.up.x1], [EDGE, STAIRS_FROM], [0, MESH]);
/** From the street floor anyone can climb over and drop down. Nobody gets back up that way. */
export const RAIL_HEIGHT = 3.4;
add("Rail", "stripe", [LIFT.x1, STAIRS.down.x0], [EDGE, EDGE + 0.6], [0, RAIL_HEIGHT]);
add("Rail", "stripe", [STAIRS.down.x0 - 0.6, STAIRS.down.x0], [EDGE, STAIRS_FROM], [0, RAIL_HEIGHT]);

// ── Things to walk round and hide behind ───────────────────────────────────
add("UpperRack", "garage", [-52, -30], [-86, -81], [HEIGHTS.up, HEIGHTS.up + 7]);
add("UpperRack", "garage", [-40, -18], [-104, -99], [HEIGHTS.up, HEIGHTS.up + 7]);
add("UpperCrates", "metal", [-62, -56], [-112, -106], [HEIGHTS.up, HEIGHTS.up + 5]);
add("LowerBoiler", "car", [30, 52], [-87, -80], [HEIGHTS.down, HEIGHTS.down + 8]);
add("LowerBoiler", "car", [18, 40], [-105, -98], [HEIGHTS.down, HEIGHTS.down + 8]);
add("LowerCrates", "metal", [56, 62], [-112, -106], [HEIGHTS.down, HEIGHTS.down + 5]);
add("StreetCrates", "metal", [-34, -26], [-44, -38], [0, 5]);
/** The getaway car, boot towards the lift. */
export const CAR: Block = { name: "Car", look: "van", x0: -4, x1: 4, z0: -36, z1: -19, y0: 0, y1: 5 };
add(CAR.name, CAR.look, [CAR.x0, CAR.x1], [CAR.z0, CAR.z1], [CAR.y0, CAR.y1]);
export const FLOOR_BLOCKS: ReadonlyArray<Block> = blocks;
/** Drawn as wire, so the halls can be seen from below. */
export const SEE_THROUGH = "Mesh";

// ── The lift ───────────────────────────────────────────────────────────────
export interface Gate {
	readonly level: Level;
	readonly block: Block;
}
const [IN, OUT] = [0.5, 0.5];
/** One on each open side of the shaft. A gate is only open while the lift stands level with it. */
export const GATES: ReadonlyArray<Gate> = [
	{
		level: "street",
		block: {
			name: "LiftGate",
			look: "stripe",
			x0: LIFT.x0,
			x1: LIFT.x1,
			z0: LIFT.z1 - IN,
			z1: LIFT.z1 + OUT,
			y0: 0,
			y1: 9,
		},
	},
	{
		level: "up",
		block: {
			name: "LiftGate",
			look: "stripe",
			x0: LIFT.x0 - OUT,
			x1: LIFT.x0 + IN,
			z0: LIFT.z0,
			z1: LIFT.z1,
			y0: HEIGHTS.up,
			y1: 13.5,
		},
	},
	{
		level: "down",
		block: {
			name: "LiftGate",
			look: "stripe",
			x0: LIFT.x1 - IN,
			x1: LIFT.x1 + OUT,
			z0: LIFT.z0,
			z1: LIFT.z1,
			y0: HEIGHTS.down,
			y1: 4.5,
		},
	},
];
/** Where someone waits for it. */
export const WAIT_AT: Record<Level, Spot> = {
	street: { x: 0, z: EDGE + 5 },
	up: { x: LIFT.x0 - 5, z: -70 },
	down: { x: LIFT.x1 + 5, z: -70 },
};
export const WAIT_REACH = 6;
export const LIFT_MIDDLE: Spot = { x: 0, z: -70 };
/** Studs per second. Slow enough that where it stands matters. */
export const LIFT_SPEED = 1.5;
export function rideSeconds(from: number, to: number): number {
	return math.max(0.2, math.abs(to - from) / LIFT_SPEED);
}

function within({ x0, x1, z0, z1 }: Rect, { x, z }: Spot, margin = 0): boolean {
	return x >= x0 - margin && x <= x1 + margin && z >= z0 - margin && z <= z1 + margin;
}
/** On the platform, and not half over its edge. */
export function onLift(at: Spot): boolean {
	return within(LIFT, at, -0.7);
}
/** Which floor this is. The lift counts as wherever it stands. */
export function levelAt(at: Spot): Level {
	return HALLS.find((hall) => within(HALL_AREA[hall], at)) ?? "street";
}
/** How high the floor is here, with the lift at this height. */
export function floorAt(at: Spot, liftAt: number): number {
	if (within(LIFT, at)) return liftAt;
	for (const hall of HALLS) {
		if (!within(STAIRS[hall], at)) continue;
		const step = math.clamp(math.floor((STAIRS_FROM - at.z) / 2) + 1, 1, STEPS);
		return (HEIGHTS[hall] * step) / STEPS;
	}
	return HEIGHTS[levelAt(at)];
}

// ── Where things happen ────────────────────────────────────────────────────
export const FLOOR_START: Spot = { x: -17, z: -16 };
export const FLOOR_FACING: Spot = { x: 0, z: -1 };
export const FLOOR_EXIT: Spot = { x: 0, z: -41 };
export const FLOOR_TAKE_OUT: Spot = { x: 10.5, z: -37 };
/** Deep in each hall, as far from the stairs as from the lift. */
export const HALL_CASES: Record<Hall, Spot> = { up: { x: -32, z: -118 }, down: { x: 32, z: -118 } };
interface Walk {
	readonly from: Post;
	readonly to: Spot;
}
/** One man walks up and down in front of each case. */
export const HALL_GUARDS: Record<Hall, Walk> = {
	up: { from: { x: -48, y: HEIGHTS.up, z: -93 }, to: { x: -14, z: -93 } },
	down: { from: { x: 48, y: HEIGHTS.down, z: -93 }, to: { x: 14, z: -93 } },
};
/** On the street floor, between the car and the stairs. He stays home on an easy night. */
export const DOCK_GUARD: Walk = { from: { x: -46, y: 0, z: -52 }, to: { x: 46, z: -52 } };

// ── What it looks like ─────────────────────────────────────────────────────
const s = new Sketch();
s.put("Outskirts", "asphalt", [-260, 260], [-330, 200], [-8, -7]);
for (const x of [-66, -58, 58, 66]) s.put("FloorArrow", "hazard", [x - 0.5, x + 0.5], [-42, -34], [0, 0.1]);
for (const x of [-9, 9]) s.put("LiftLane", "hazard", [x - 0.3, x + 0.3], [-61, -47], [0, 0.1]);
s.put("LoadingBox", "hazard", [-6, 6], [-45.4, -45], [0, 0.1]);
for (const x of [-6, 6]) s.put("LoadingBox", "hazard", [x - 0.2, x + 0.2], [-45, -37], [0, 0.1]);
s.put(
	"UpperEdge",
	"neonAmber",
	[STAIRS.up.x1, LIFT.x0],
	[EDGE - 0.1, EDGE + 0.7],
	[HEIGHTS.up - 0.5, HEIGHTS.up + 0.1],
);
s.put("LowerEdge", "neonTeal", [LIFT.x1, STAIRS.down.x0], [EDGE - 0.1, EDGE + 0.7], [-0.6, 0.05]);
// The shaft: four corner posts and a wheel house over it.
for (const x of [LIFT.x0, LIFT.x1]) {
	for (const z of [LIFT.z0 + 0.4, LIFT.z1])
		s.put("ShaftPost", "iron", [x - 0.4, x + 0.4], [z - 0.4, z + 0.4], [BOTTOM, 18]);
}
s.put("WheelHouse", "tealDark", [LIFT.x0 - 0.6, LIFT.x1 + 0.6], [LIFT.z0, LIFT.z1 + 0.6], [18, 21]);
s.panel("LiftSign", "black", "S", LIFT.z1 + 0.6, [-5, 5], [18.3, 20.7], 0.3, {
	lettering: { text: "LIFT", side: "S", color: "neonAmber" },
});
s.put("ShaftLamp", "neonAmber", [-3, 3], [-71, -69], [17.4, 18], { light: { range: 34, brightness: 1.4 } });
// Frost on one side, furnace glow on the other.
for (const [x, z] of [
	[-46, -83.5],
	[-34, -83.5],
	[-34, -101.5],
	[-24, -101.5],
] as ReadonlyArray<readonly [number, number]>) {
	s.put("IceBlock", "litCool", [x - 3, x + 3], [z - 2.62, z + 2.62], [HEIGHTS.up + 2.4, HEIGHTS.up + 4.4]);
}
for (const [x, z] of [
	[36, -83.5],
	[46, -83.5],
	[24, -101.5],
	[34, -101.5],
] as ReadonlyArray<readonly [number, number]>) {
	s.put("BoilerDoor", "neonAmber", [x - 1.6, x + 1.6], [z - 3.62, z + 3.62], [HEIGHTS.down + 2, HEIGHTS.down + 4.2]);
}
for (const [x, z, height, paint] of [
	[-40, -72, HEIGHTS.up + 12, "litCool"],
	[-36, -128, HEIGHTS.up + 12, "litCool"],
	[40, -72, HEIGHTS.down + 14, "neonAmber"],
	[36, -128, HEIGHTS.down + 14, "neonAmber"],
	[-24, -1, 13, "neonAmber"],
	[36, -1, 13, "neonAmber"],
] as ReadonlyArray<readonly [number, number, number, "litCool" | "neonAmber"]>) {
	s.put("Lamp", paint, [x - 2.5, x + 2.5], [z - 0.6, z + 0.6], [height, height + 0.6], {
		light: { range: 46, brightness: 1.5 },
	});
}
for (const x of [-40, 40])
	s.put("LampBeam", "iron", [x - 14, x + 14], [-72.3, -71.7], [x < 0 ? 17 : 10, x < 0 ? 17.5 : 10.5]);
for (let i = 0; i < 5; i++) {
	const z = -18 - i * 24;
	s.panel("Window", i % 2 === 0 ? "litDim" : "glassDark", "E", -70, [z - 4, z + 4], [13, 17], 0.3);
	s.panel("Window", i % 2 === 0 ? "glassDark" : "litDim", "W", 70, [z - 4, z + 4], [13, 17], 0.3);
}
for (const [x, z, height] of [
	[-110, -170, 52],
	[-40, -180, 64],
	[30, -176, 48],
	[100, -168, 60],
	[-120, -60, 46],
	[120, -50, 54],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.put("Skyline", "tower", [x - 22, x + 22], [z - 14, z + 14], [-7, height]);
}
export const FLOOR_TRIM: ReadonlyArray<Piece> = s.pieces;

export interface FloorSign {
	readonly text: string;
	readonly at: Vector3;
	readonly facing: Vector3;
	readonly width: number;
}
const SOUTH = new Vector3(0, 0, 1);
export const FLOOR_SIGNS: ReadonlyArray<FloorSign> = [
	{ text: "COLD STORE, UP", at: new Vector3(-31, 15.6, EDGE + 0.4), facing: SOUTH, width: 22 },
	{ text: "BOILERS, DOWN", at: new Vector3(31, 7.4, EDGE + 0.4), facing: SOUTH, width: 22 },
	{ text: "STAIRS UP", at: new Vector3(-62, 12, EDGE - 0.4), facing: SOUTH, width: 12 },
	{ text: "STAIRS DOWN", at: new Vector3(62, 7, EDGE - 0.4), facing: SOUTH, width: 13 },
	{ text: "STAIRS", at: new Vector3(-62, 12, EDGE - 0.6), facing: new Vector3(0, 0, -1), width: 10 },
	{ text: "STAIRS", at: new Vector3(62, 7, EDGE - 0.6), facing: new Vector3(0, 0, -1), width: 10 },
];
