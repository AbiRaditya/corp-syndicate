/** What the market block looks like. None of it is solid: fareLayout decides what stops people. */

import { BOARDS, curbOf, DOOR_WIDTH, doorsOf, ROOF_ROWS, SIDES, STOP_IDS, StopId } from "shared/jobs/fareLayout";

export type FarePaint =
	| "iron"
	| "steel"
	| "wood"
	| "ivory"
	| "black"
	| "concrete"
	| "puddle"
	| "yellow"
	| "red"
	| "teal"
	| "amber"
	| "neonRed"
	| "neonTeal"
	| "neonAmber"
	| "litWarm"
	| "litDim"
	| "dusk"
	| "land";

export interface Deco {
	readonly name: string;
	readonly paint: FarePaint;
	readonly at: Vector3;
	readonly size: Vector3;
	/** Degrees about x, y and z. */
	readonly turn?: readonly [number, number, number];
	/** A flat round thing. Its thickness is its depth, or its height when it lies on the ground. */
	readonly round?: "standing" | "lying";
	readonly light?: { readonly range: number; readonly brightness: number };
}

export interface Lettering {
	readonly text: string;
	readonly at: Vector3;
	readonly facing: Vector3;
	readonly width: number;
	readonly paint?: FarePaint;
}

const decos = new Array<Deco>();
type Extras = Partial<Pick<Deco, "turn" | "round" | "light">>;
function put(name: string, paint: FarePaint, at: Vector3, size: Vector3, extras: Extras = {}): void {
	decos.push({ name, paint, at, size, ...extras });
}

const SOUTH = new Vector3(0, 0, 1);

/** A straight stroke between two points of a picture that faces south. */
function stroke(
	paint: FarePaint,
	at: Vector3,
	from: readonly [number, number],
	to: readonly [number, number],
	w: number,
) {
	const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
	const middle = at.add(new Vector3((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0));
	const size = new Vector3(math.sqrt(dx * dx + dy * dy) + w, w, w);
	put("Stroke", paint, middle, size, { turn: [0, 0, math.deg(math.atan2(dy, dx))] });
}

/** Clock hands, by degrees clockwise from twelve. Ten past six: the short one down, the long one up to the right. */
export const CLOCK_HANDS = { hour: 185, minute: 60 };

/** Stopped at ten past six. */
function clock(at: Vector3, width: number): void {
	const depth = width / 18;
	put("ClockRim", "iron", at, new Vector3(width, width, depth), { round: "standing" });
	const face = at.add(new Vector3(0, 0, depth * 0.6));
	put("ClockFace", "litWarm", face, new Vector3(width * 0.88, width * 0.88, depth), { round: "standing" });
	const front = at.add(new Vector3(0, 0, depth * 1.4));
	for (const mark of [0, 90, 180, 270]) {
		const [x, y] = [math.sin(math.rad(mark)) * width * 0.37, math.cos(math.rad(mark)) * width * 0.37];
		put("ClockMark", "black", front.add(new Vector3(x, y, 0)), new Vector3(width * 0.06, width * 0.06, depth));
	}
	const hand = (degrees: number, length: number, thick: number) => {
		const [x, y] = [math.sin(math.rad(degrees)) * length, math.cos(math.rad(degrees)) * length];
		stroke("black", front, [0, 0], [x, y], thick);
	};
	hand(CLOCK_HANDS.hour, width * 0.22, width * 0.07);
	hand(CLOCK_HANDS.minute, width * 0.34, width * 0.045);
}

/** A fish in neon tubes, nose to the left. */
function fish(at: Vector3, width: number): void {
	const u = width / 20;
	put("FishBoard", "black", at, new Vector3(width * 1.1, width * 0.6, u * 0.8));
	const front = at.add(new Vector3(0, 0, u));
	const line = (from: readonly [number, number], to: readonly [number, number]) =>
		stroke("neonTeal", front, [from[0] * u, from[1] * u], [to[0] * u, to[1] * u], u * 0.9);
	line([-9, 0], [-1, 4.6]);
	line([-1, 4.6], [5, 0]);
	line([-9, 0], [-1, -4.6]);
	line([-1, -4.6], [5, 0]);
	line([5, 0], [9, 4]);
	line([5, 0], [9, -4]);
	line([9, 4], [9, -4]);
	put("FishEye", "neonRed", front.add(new Vector3(-4.6 * u, 0.9 * u, 0)), new Vector3(1.6 * u, 1.6 * u, u), {
		round: "standing",
	});
}

/** Drawn over an unseen wall, so people can look through. */
function railing(from: Vector3, to: Vector3): void {
	const along = to.sub(from);
	const middle = from.add(to).div(2);
	const alongX = math.abs(along.X) > math.abs(along.Z);
	const length = along.Magnitude;
	const bar = alongX ? new Vector3(length, 0.3, 0.3) : new Vector3(0.3, 0.3, length);
	for (const y of [2.4, 4.6]) put("RailBar", "iron", middle.add(new Vector3(0, y, 0)), bar);
	const posts = math.max(1, math.ceil(length / 12));
	for (let i = 0; i <= posts; i++) {
		put("RailPost", "iron", from.add(along.mul(i / posts)).add(new Vector3(0, 2.5, 0)), new Vector3(0.6, 5, 0.6));
	}
}

// ── The landmarks: once beside the lane where you start, and once high over each yard ─
clock(new Vector3(BOARDS.clock.x, 7.2, -47.6), 5.6);
fish(new Vector3(BOARDS.fish.x, 8, -47.4), 7);
clock(new Vector3(38 * SIDES.clock, 30, -117.5), 18);
fish(new Vector3(38 * SIDES.fish, 30, -117.5), 20);
for (const stop of STOP_IDS) {
	const x = 38 * SIDES[stop];
	put("LandmarkMast", "iron", new Vector3(x, 25, -118.6), new Vector3(1.4, 18, 1.4));
	put("LandmarkBeam", "iron", new Vector3(x, 16.6, -118.6), new Vector3(24, 1.2, 1.2), {
		light: { range: 40, brightness: 1.6 },
	});
	put("LandmarkPost", "iron", new Vector3(50.6 * SIDES[stop], 13.6, -118.8), new Vector3(1.2, 7.2, 1.2));
}

// ── Railings along the road, and at the edge of the roofs above it ─────────
railing(new Vector3(13.5, 0, -47), new Vector3(13.5, 0, -29.5));
railing(new Vector3(13.5, 0, -29.5), new Vector3(43.5, 0, -29.5));
railing(new Vector3(70.4, 0, -118), new Vector3(70.4, 0, -96));
for (const z of [-63, -81]) railing(new Vector3(70.4, 0, z - 3), new Vector3(70.4, 0, z + 3));
for (const y of [2.2]) {
	const top = 12 + y;
	put("RoofRail", "iron", new Vector3(40, top, -47.6), new Vector3(60, 0.3, 0.3));
	put("RoofRail", "iron", new Vector3(70.4, top, -72), new Vector3(0.3, 0.3, 48));
	put("LedgeRail", "iron", new Vector3(70.4, 10 + y, -154), new Vector3(0.3, 0.3, 72));
	for (const stop of STOP_IDS) {
		put("LedgeRail", "iron", new Vector3(60 * SIDES[stop], 10 + y, -190.4), new Vector3(20, 0.3, 0.3));
	}
}
/** Closed by a chain until the cab is there. */
export const CHAIN_WIDTH = 14;
for (const stop of STOP_IDS) {
	const { x } = curbOf(stop);
	const half = CHAIN_WIDTH / 2;
	railing(new Vector3(x - 12, 0, -190.5), new Vector3(x - half, 0, -190.5));
	railing(new Vector3(x + half, 0, -190.5), new Vector3(x + 12, 0, -190.5));
	put("Curb", "yellow", new Vector3(x, 0.1, -188.6), new Vector3(CHAIN_WIDTH, 0.3, 1.2));
}

// ── The market lane and the square ─────────────────────────────────────────
const AWNINGS: ReadonlyArray<FarePaint> = ["red", "ivory", "teal"];
ROOF_ROWS.forEach(([z0, z1], row) => {
	for (const side of [-1, 1]) {
		// The bridge crosses at the first pair of shops, so their awnings hang lower.
		const paint = AWNINGS[(row + (side === 1 ? 1 : 0)) % AWNINGS.size()];
		const at = new Vector3(side * 8.4, 8.6, (z0 + z1) / 2);
		put("Awning", paint, at, new Vector3(3.6, 0.3, z1 - z0 - 1), { turn: [0, 0, side * 18] });
		put("ShopWindow", "litWarm", new Vector3(side * 9.95, 4.6, (z0 + z1) / 2), new Vector3(0.3, 4.6, z1 - z0 - 3));
	}
});
/** Crates of fruit and fish on the counters people vault. */
for (const [x, z, paint] of [
	[-7, -70.5, "red"],
	[-1.5, -70.5, "yellow"],
	[7, -90.5, "teal"],
	[1.5, -90.5, "ivory"],
	[-30, -129.5, "yellow"],
	[-37, -129.5, "red"],
	[30, -129.5, "teal"],
	[37, -129.5, "ivory"],
] as ReadonlyArray<readonly [number, number, FarePaint]>) {
	put("Produce", paint, new Vector3(x, 3.1, z), new Vector3(4, 0.5, 2.2));
}
put("Flowers", "red", new Vector3(-4.5, 4.2, -115.5), new Vector3(8, 0.7, 4));
put("Flowers", "yellow", new Vector3(4.5, 4.2, -115.5), new Vector3(8, 0.7, 4));
for (const z of [-64, -82, -99]) {
	put("LampString", "black", new Vector3(0, 10.4, z), new Vector3(20, 0.12, 0.12));
	for (const x of [-6, 0, 6]) {
		put("LampBulb", "neonAmber", new Vector3(x, 9.9, z), new Vector3(0.8, 0.8, 0.8), {
			light: x === 0 && z !== -82 ? { range: 34, brightness: 1.8 } : undefined,
		});
	}
}
for (const [x, z, width] of [
	[-5, -84, 7],
	[-28, -106, 9],
	[24, -101, 8],
	[-37, -150, 8],
	[36, -158, 8],
	[4, -28, 7],
	[79, -100, 9],
] as ReadonlyArray<readonly [number, number, number]>) {
	put("Puddle", "puddle", new Vector3(x, 0.1, z), new Vector3(width, 0.16, width), { round: "lying" });
}
for (let i = 0; i < 5; i++) put("LaneDash", "yellow", new Vector3(79.5, 0.1, -60 - i * 28), new Vector3(0.5, 0.14, 10));
for (let i = 0; i < 4; i++) put("LaneDash", "yellow", new Vector3(56 - i * 34, 0.1, -205), new Vector3(10, 0.14, 0.5));

// ── The two shortcuts at each end of the square ────────────────────────────
const CLOTHES: ReadonlyArray<FarePaint> = ["ivory", "red", "teal", "yellow"];
for (const stop of STOP_IDS) {
	const x = 56 * SIDES[stop];
	// Beside the way people take, so nobody slides through a pole.
	const beside = x + SIDES[stop] * 2.2;
	const height = (z: number) => 20 - ((-93 - z) / 35) * 2;
	for (const z of [-93, -128]) {
		put("LinePole", "wood", new Vector3(beside, (height(z) + 10) / 2, z), new Vector3(0.7, height(z) - 10, 0.7));
	}
	// Two studs over 35, so it slopes about three degrees.
	put("LaundryLine", "ivory", new Vector3(beside, 19, -110.5), new Vector3(0.2, 0.2, 35.1), { turn: [-3.3, 0, 0] });
	CLOTHES.forEach((paint, i) => {
		const z = -99 - i * 7;
		put("Washing", paint, new Vector3(beside + SIDES[stop] * 0.6, height(z) - 1.9, z), new Vector3(0.2, 3.4, 3));
	});
	put("BigAwning", "red", new Vector3(x, 6.8, -114.6), new Vector3(12, 0.4, 7.4), { turn: [18, 0, 0] });
	for (const dx of [-4.4, 0, 4.4]) {
		put("BigAwningStripe", "ivory", new Vector3(x + dx, 6.85, -114.6), new Vector3(2, 0.42, 7.4), {
			turn: [18, 0, 0],
		});
	}
	put("YardLamp", "neonAmber", new Vector3(26.6 * SIDES[stop], 15.6, -160), new Vector3(1, 0.6, 5), {
		light: { range: 46, brightness: 2 },
	});
	// Doorways: the frame glows in the same color as the sign.
	for (const door of doorsOf(stop)) {
		const paint = door.paint === "red" ? "neonRed" : door.paint === "teal" ? "neonTeal" : "neonAmber";
		const wall = door.wall.x + SIDES[stop] * 0.1;
		put("Door", door.paint, new Vector3(wall, 4.6, door.wall.z), new Vector3(0.4, 9.2, DOOR_WIDTH - 2));
		put("DoorGlass", "litDim", new Vector3(wall, 6.6, door.wall.z), new Vector3(0.6, 3.2, 3.4));
		put("DoorLight", paint, new Vector3(wall, 9.7, door.wall.z), new Vector3(0.9, 0.5, DOOR_WIDTH));
	}
}
put("CornerLamp", "neonAmber", new Vector3(-12, 13, -48.6), new Vector3(4, 0.5, 1), {
	light: { range: 44, brightness: 2 },
});
put("StandLamp", "neonAmber", new Vector3(28, 11, -48.2), new Vector3(8, 0.5, 0.8), {
	light: { range: 36, brightness: 1.8 },
});
for (const x of [-36.1, -23.9]) {
	put("StairRail", "yellow", new Vector3(x, 8.6, -36), new Vector3(0.3, 0.4, 26.8), { turn: [26.6, 0, 0] });
}

// ── Windows in the houses, and the city beyond ─────────────────────────────
for (let i = 0; i < 5; i++) {
	put("Window", i % 2 === 0 ? "litWarm" : "litDim", new Vector3(-69.9, 18, -62 - i * 28), new Vector3(0.3, 5, 4));
}
for (let i = 0; i < 4; i++) {
	put("Window", i % 3 === 0 ? "litWarm" : "litDim", new Vector3(-18 + i * 12, 14.6, -117.9), new Vector3(4, 4, 0.3));
}
put("Outskirts", "land", new Vector3(0, -2.6, -110), new Vector3(700, 1, 700));
for (const [x, z, width, height] of [
	[-130, -240, 44, 58],
	[-76, -262, 38, 44],
	[-20, -256, 46, 70],
	[40, -268, 40, 50],
	[104, -246, 48, 64],
	[132, -150, 40, 46],
	[128, -60, 36, 56],
	[-136, -120, 40, 50],
	[-132, -20, 44, 60],
] as ReadonlyArray<readonly [number, number, number, number]>) {
	put("Skyline", "dusk", new Vector3(x, height / 2 - 2, z), new Vector3(width, height, 30));
}

export const FARE_SCENERY: ReadonlyArray<Deco> = decos;

function doorSigns(stop: StopId): ReadonlyArray<Lettering> {
	return doorsOf(stop).map((door) => ({
		text: door.name,
		at: new Vector3(door.wall.x + SIDES[stop] * 0.4, 12.2, door.wall.z),
		facing: new Vector3(SIDES[stop], 0, 0),
		width: 10.5,
		paint: door.paint,
	}));
}

export const FARE_SIGNS: ReadonlyArray<Lettering> = [
	{ text: "CLOCK YARD, LEFT", at: new Vector3(BOARDS.clock.x, 12, -47.6), facing: SOUTH, width: 12 },
	{ text: "FISH YARD, RIGHT", at: new Vector3(BOARDS.fish.x, 12, -47.4), facing: SOUTH, width: 12 },
	{ text: "CLOCK YARD", at: new Vector3(-38, 19, -117.4), facing: SOUTH, width: 20 },
	{ text: "FISH YARD", at: new Vector3(38, 19, -117.4), facing: SOUTH, width: 20 },
	{ text: "ROOFS", at: new Vector3(-30, 21, -48.4), facing: SOUTH, width: 10 },
	{ text: "MARKET LANE", at: new Vector3(0, 11, -48.8), facing: SOUTH, width: 18 },
	...doorSigns("clock"),
	...doorSigns("fish"),
];
