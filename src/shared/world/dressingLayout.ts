/**
 * What makes a district look like Ironvale, as plain data in the same local
 * studs as districtLayout. Nothing here is solid: the greybox underneath keeps
 * deciding what stops people, bullets and the camera. The tests hold every
 * piece to that, so scenery can never pass for cover that is not there.
 */

import { BUILDINGS, ROOF_EDGE, TOWN } from "shared/world/buildingLayout";
import { FACTORY_BLOCKS } from "shared/world/factoryLayout";
import { Block, DISTRICT_BLOCKS, POOL_HALL_FLOORS, Rect, ROUTE_AREAS, Spot } from "shared/world/districtLayout";
import { ModelId } from "shared/world/models";
import { CAR_SIZE } from "shared/world/stripLayout";

export type Paint =
	| "brickRed"
	| "brickWine"
	| "brickSoot"
	| "brickTan"
	| "plaster"
	| "teal"
	| "tealDark"
	| "door"
	| "concrete"
	| "concreteDark"
	| "pavement"
	| "asphalt"
	| "trim"
	| "steel"
	| "iron"
	| "rust"
	| "hazard"
	| "black"
	| "rubber"
	| "wood"
	| "woodDark"
	| "crate"
	| "felt"
	| "stone"
	| "path"
	| "lawn"
	| "leaf"
	| "trunk"
	| "flower"
	| "gold"
	| "canvas"
	| "toolRed"
	| "ivory"
	| "roadPaint"
	| "roadYellow"
	| "puddle"
	| "glassDark"
	| "litWarm"
	| "litCool"
	| "litDim"
	| "neonRed"
	| "neonAmber"
	| "neonTeal"
	| "neonBlue"
	| "brake"
	| "glowRed"
	| "shade"
	| "signBlue"
	| "tower"
	| "towerFar"
	/** These two change from one family's block to the next. */
	| "accent"
	| "car"
	| "van";

/** Wedges are named by the side their tall end is on: E and W along x, S towards the entrance, N going in. */
export type Shape = "box" | "ball" | "tubeX" | "tubeY" | "tubeZ" | "wedgeN" | "wedgeS" | "wedgeE" | "wedgeW";
export type Side = "N" | "S" | "E" | "W";

export interface Lamp {
	readonly range: number;
	readonly brightness: number;
	/** A cone this way only, so a lamp outside does not light the room behind it. All round when missing. */
	readonly toward?: Side | "down";
}

export interface Lettering {
	readonly text: string;
	readonly side: Side;
	readonly color?: Paint;
}

/** One decorative part. Bounds are before any turn. */
export interface Piece extends Rect {
	readonly name: string;
	readonly paint: Paint;
	readonly shape: Shape;
	readonly y0: number;
	readonly y1: number;
	/** Degrees round x, y and z, about the middle. */
	readonly turn?: readonly [number, number, number];
	readonly light?: Lamp;
	readonly lettering?: Lettering;
	/** Only for big things; small ones would cost phones for nothing. */
	readonly shadow?: boolean;
	/** The finished model that fills these bounds. Without it, the plain shape is drawn. */
	readonly model?: ModelId;
	/** The side the model looks to. It is made looking S. */
	readonly face?: Side;
	/** Flat against a wall: the model stands out from it as far as it is deep, whatever these bounds say. */
	readonly hung?: boolean;
	/** There is no plain shape for this: without the model, nothing is drawn. */
	readonly modelOnly?: boolean;
	/** Lies against solid walls all round or along its length. Its bounds say nothing about where it is. */
	readonly skin?: boolean;
	/** Only drawn together with this model: the light inside its lamps. */
	readonly within?: ModelId;
	/** Only drawn while this model is missing: the other shapes it stands in for. */
	readonly unless?: ModelId;
}

export type Extras = Partial<
	Pick<
		Piece,
		| "shape"
		| "turn"
		| "light"
		| "lettering"
		| "shadow"
		| "model"
		| "face"
		| "hung"
		| "modelOnly"
		| "skin"
		| "within"
		| "unless"
		| "paint"
	>
>;
export type Span = readonly [number, number];

/** "street/wall lamp" becomes "wall lamp". */
function titleOf(model: ModelId): string {
	return model.split("/")[1];
}

/** Collects pieces, so district and city scenery are written the same way. */
export class Sketch {
	public readonly pieces = new Array<Piece>();
	private standIn: ModelId | undefined;

	/** x, z, then y: the same order districtLayout uses. */
	public put(name: string, paint: Paint, x: Span, z: Span, y: Span, extras: Extras = {}): void {
		this.pieces.push({
			name,
			paint,
			shape: "box",
			x0: x[0],
			x1: x[1],
			z0: z[0],
			z1: z[1],
			y0: y[0],
			y1: y[1],
			unless: this.standIn,
			...extras,
		});
	}

	/** What is drawn here stands in for this model, and goes once there is one. */
	public until(model: ModelId, draw: () => void): void {
		this.standIn = model;
		draw();
		this.standIn = undefined;
	}

	/** The light of a lamp that is part of a bigger model. */
	public glow(within: ModelId, paint: Paint, [x, y, z]: readonly [number, number, number], light: Lamp): void {
		this.ball("Bulb", paint, x, y, z, 0.3, { light, within });
	}

	/** An upright cylinder. */
	public post(name: string, paint: Paint, x: number, z: number, width: number, y: Span, extras: Extras = {}): void {
		const r = width / 2;
		this.put(name, paint, [x - r, x + r], [z - r, z + r], y, { shape: "tubeY", ...extras });
	}

	public ball(name: string, paint: Paint, x: number, y: number, z: number, width: number, extras: Extras = {}): void {
		const r = width / 2;
		this.put(name, paint, [x - r, x + r], [z - r, z + r], [y - r, y + r], { shape: "ball", ...extras });
	}

	/** A flat panel on a wall that faces `side`. `at` is the wall face, `along` runs across it. */
	public panel(
		name: string,
		paint: Paint,
		side: Side,
		at: number,
		along: Span,
		y: Span,
		proud = 0.2,
		extras: Extras = {},
	): void {
		const depth: Span = side === "S" || side === "E" ? [at, at + proud] : [at - proud, at];
		if (side === "N" || side === "S") this.put(name, paint, along, depth, y, extras);
		else this.put(name, paint, depth, along, y, extras);
	}

	/** A framed pane, with one glazing bar when the window is wide. */
	public window(side: Side, at: number, along: Span, y: Span, pane: Paint, bars = false): void {
		const frame: Extras = { model: "building/window", face: side, hung: true };
		const around = [along[0] - 0.5, along[1] + 0.5] as const;
		this.panel("WindowFrame", "trim", side, at, around, [y[0] - 0.5, y[1] + 0.5], 0.25, frame);
		this.panel("Window", pane, side, at, along, y, 0.35);
		if (!bars) return;
		const middle = (along[0] + along[1]) / 2;
		this.panel("WindowBar", "trim", side, at, [middle - 0.2, middle + 0.2], y, 0.5, { unless: "building/window" });
	}

	/** A finished model in these bounds, looking to one side. Nothing takes its place when it is missing. */
	public stand(model: ModelId, face: Side, x: Span, z: Span, y: Span, extras: Extras = {}): void {
		this.put(titleOf(model), "iron", x, z, y, { model, face, modelOnly: true, unless: undefined, ...extras });
	}
}

const s = new Sketch();
/** Goes up and comes down with the observation post. */
const lookout = new Sketch();
/** Stands on the pool hall's roof until there is another floor on top. */
const roofSign = new Sketch();

// ── Road ───────────────────────────────────────────────────────────────────
s.until("street/road", () => {
	for (let i = 0; i < 7; i++) s.put("RoadDash", "roadYellow", [-0.3, 0.3], [-19 - i * 18, -12 - i * 18], [0, 0.18]);
	s.put("RoadEdge", "roadPaint", [18.6, 19], [-150, -5], [0, 0.18]);
	s.put("RoadEdge", "roadPaint", [-19, -18.6], [-51, -5], [0, 0.18]);
	s.put("RoadEdge", "roadPaint", [-19, -18.6], [-150, -76], [0, 0.18]);
	s.put("StopLine", "roadPaint", [1, 18.6], [-5.5, -4], [0, 0.18]);
	s.put("Kerb", "concrete", [20, 21], [-195, 0], [0, 0.35]);
	s.put("Kerb", "concrete", [-21, -20], [-52, 0], [0, 0.35]);
	s.put("Kerb", "concrete", [-21, -20], [-150, -74], [0, 0.35]);
	const puddles: ReadonlyArray<readonly [number, number, number]> = [
		[-9, -36, 9],
		[10, -78, 7],
		[-10, -128, 10],
		[14, -158, 8],
		[-88, -96, 6],
		[-60, -138, 8],
	];
	for (const [x, z, width] of puddles) s.post("Puddle", "puddle", x, z, width, [0, 0.2]);
	s.post("Manhole", "iron", 6, -58, 4, [0, 0.22]);
});

// ── Walls: a pale cap on every one, so their edges read at dusk ─────────────
const CAPPED = [
	"WestWall",
	"EastWall",
	"BackWall",
	"FrontLeft",
	"FrontRight",
	"LaneDivider",
	"LaneYardWall",
	"YardWallEast",
	"YardBackLeft",
	"YardBackRight",
	"PoolSideWall",
];
for (const block of DISTRICT_BLOCKS) {
	if (!CAPPED.some((name) => block.name === `${name}_end`)) continue;
	s.put(
		"WallCap",
		"concrete",
		[block.x0 - 0.3, block.x1 + 0.3],
		[block.z0 - 0.3, block.z1 + 0.3],
		[block.y1, block.y1 + 0.7],
		{ unless: "wall/west" },
	);
}

// ── Clinic: cool light, teal band, a cross on the roof ─────────────────────
s.until("place/clinic", () => {
	s.put("ClinicRoof", "trim", [-70.6, -29.4], [-50.6, -13.4], [16, 17], { shadow: true });
	s.put("ClinicBand", "teal", [-70.15, -29.85], [-50.15, -13.85], [9, 9.8]);
	s.put("ClinicBase", "tealDark", [-70.2, -29.8], [-50.2, -13.8], [0, 1.6]);
	s.panel("DoorFrame", "tealDark", "S", -14, [-54, -46], [0, 8.6], 0.35);
	s.panel("Door", "litCool", "S", -14, [-53.4, -50.2], [0.4, 8], 0.45);
	s.panel("Door", "litCool", "S", -14, [-49.8, -46.6], [0.4, 8], 0.45);
	s.window("S", -14, [-67, -57], [3, 7.6], "litCool");
	s.window("S", -14, [-43, -33], [3, 7.6], "litCool");
	s.window("E", -30, [-46, -37], [3, 7.6], "litCool", true);
	s.window("E", -30, [-31, -22], [3, 7.6], "litDim", true);
	s.window("E", -30, [-46, -22], [11.2, 14], "litDim");
	s.put("ClinicCross", "neonTeal", [-37.8, -36.2], [-15.5, -14.9], [17.6, 23.6]);
	s.put("ClinicCross", "neonTeal", [-40, -34], [-15.5, -14.9], [19.8, 21.4]);
	s.put("RoofUnit", "steel", [-60, -53], [-38, -32], [17, 20]);
});

// ── Gym: warm windows with the kit showing against them ─────────────────────
s.until("place/gym", () => {
	s.put("GymRoof", "trim", [29.4, 78.6], [-55.6, -13.4], [16, 17], { shadow: true });
	s.put("GymBase", "concreteDark", [29.8, 78.2], [-55.2, -13.8], [0, 1.6]);
	for (const z of [-47, -34.5, -22]) s.window("W", 30, [z - 4.5, z + 4.5], [3, 11], "litWarm", true);
	s.panel("GymBag", "black", "W", 29.65, [-49.8, -48.2], [4, 9], 0.15);
	s.panel("GymBar", "black", "W", 29.65, [-38.4, -30.6], [6.2, 6.6], 0.2);
	s.panel("GymPlate", "black", "W", 29.65, [-37.6, -36.8], [4.8, 8], 0.2);
	s.panel("GymPlate", "black", "W", 29.65, [-32.2, -31.4], [4.8, 8], 0.2);
	s.panel("DoorFrame", "black", "S", -14, [50, 58], [0, 8.6], 0.35);
	s.panel("Door", "litWarm", "S", -14, [50.6, 53.8], [0.4, 8], 0.45);
	s.panel("Door", "litWarm", "S", -14, [54.2, 57.4], [0.4, 8], 0.45);
	s.window("S", -14, [34, 46], [2.6, 8], "litWarm", true);
	s.window("S", -14, [62, 74], [2.6, 8], "litWarm", true);
});

/** Plain lamps hang from walls. The real ones stand at the kerb, on a post too thin to hide behind. */
function wallLamp(x: number, z: number, y: number, reach: number, light: Lamp): void {
	const head = x + reach;
	const arm: Span = [math.min(x, head), math.max(x, head)];
	s.put("LampArm", "iron", arm, [z - 0.2, z + 0.2], [y + 0.6, y + 1]);
	s.put("LampHead", "neonAmber", [head - 1.2, head + 1.2], [z - 0.7, z + 0.7], [y, y + 0.6], { light });
}
s.until("street/post", () => {
	wallLamp(-30, -34, 14.6, 5, { range: 42, brightness: 3.5, toward: "down" });
	wallLamp(30, -51, 14.6, -5, { range: 42, brightness: 3.5, toward: "down" });
	wallLamp(-24, -80, 14.6, 5, { range: 42, brightness: 3.5, toward: "down" });
});
for (const [x, z] of [
	[21.9, -66],
	[-21.9, -123],
	[21.9, -146],
	[-21.9, -36],
] as ReadonlyArray<Span>) {
	s.stand("street/post", "S", [x - 0.62, x + 0.62], [z - 0.62, z + 0.62], [0, 16.6]);
	const reach = x > 0 ? [x - 10.58, x + 0.19] : [x - 0.19, x + 10.58];
	s.stand("street/arm", x > 0 ? "W" : "E", [reach[0], reach[1]], [z - 0.74, z + 0.74], [16.33, 18.62], {
		light: { range: 44, brightness: 1.5, toward: "down" },
		paint: "neonAmber",
	});
}

// ── Striped pillars: yellow comes from the block, the black bands from here ─
for (const block of DISTRICT_BLOCKS) {
	const isPillar = block.look === "stripe" && block.name.find("Pillar")[0] !== undefined;
	if (!isPillar) continue;
	for (const y of [2.6, 6.6, 10.6]) {
		s.put(
			"PillarBand",
			"black",
			[block.x0 - 0.05, block.x1 + 0.05],
			[block.z0 - 0.05, block.z1 + 0.05],
			[y, y + 1.8],
		);
	}
}

// ── Garage: teal shed, saw-tooth roof lights, a lit way straight through ────
s.until("place/garage front", () => {
	for (const y of [13.9, 17.8]) s.panel("SignTube", "neonAmber", "S", -76, [-62.5, -37.5], [y + 0.1, y + 0.4], 0.6);
	s.panel("DoorLight", "litCool", "N", -127, [-58, -42], [14.1, 14.7], 0.6);
	for (const x of [-68, -32]) s.window("S", -76, [x - 5, x + 5], [5, 11], "litCool", true);
});
for (const z of [-91, -106, -121]) {
	s.put("RoofTooth", "tealDark", [-75, -25], [z, z + 9], [19, 23.5], { shape: "wedgeS", shadow: true });
	s.panel("RoofLight", "litDim", "S", z + 9, [-73, -27], [19.6, 23], 0.15);
}
s.until("place/garage side", () => {
	for (const z of [-83, -97]) s.window("E", -24, [z - 4, z + 4], [6.5, 11.5], "litCool");
});
s.until("place/garage side", () => {
	s.put("WheelSign", "rubber", [-24, -23.2], [-115, -107], [7.5, 15.5], { shape: "tubeX" });
	s.put("WheelSign", "steel", [-24, -23], [-113.2, -108.8], [9.3, 13.7], { shape: "tubeX" });
});
s.put("GarageFloor", "concreteDark", [-74, -26], [-125, -78], [0, 0.08]);
for (const x of [-58, -42]) s.put("FloorLine", "hazard", [x - 0.3, x + 0.3], [-125, -78], [0, 0.18]);
for (const z of [-76, -128.4]) s.put("Threshold", "hazard", [-58, -42], [z, z + 1.4], [0, 0.18]);
for (const x of [-64, -36]) {
	s.put("TubeLight", "litCool", [x - 0.4, x + 0.4], [-118, -84], [17.3, 17.7]);
}
s.put("GarageLamp", "litCool", [-52, -48], [-103, -100], [17.3, 17.7], {
	light: { range: 36, brightness: 3, toward: "down" },
});
s.put("Workbench", "steel", [-74, -71.4], [-116, -92], [0, 3.2]);
s.put("BenchTop", "wood", [-74, -71.2], [-116.2, -91.8], [3.2, 3.5]);
s.panel("ToolBoard", "wood", "E", -74, [-114, -94], [5, 9.5]);
for (const z of [-108, -100]) s.panel("Tool", "steel", "E", -73.8, [z, z + 0.6], [5.8, 8.6], 0.2);
s.put("ToolChest", "toolRed", [-74, -71.6], [-90, -85], [0, 4.4]);
for (const y of [0, 1.1]) s.post("Tyre", "rubber", -27.7, -122.8, 3.2, [y, y + 1]);
s.post("Drum", "toolRed", -27.4, -81, 2.4, [0, 3.4], { model: "street/drum" });
s.put("CashDesk", "steel", [-28.4, -26], [-104, -96], [0, 3.4]);

// ── Service lane ───────────────────────────────────────────────────────────
for (const z of [-112, -108.25, -104.45]) {
	s.put("CrateLid", "woodDark", [-98.1, -91.9], [z - 0.05, z + 0.5], [0, 5.15]);
}
s.put("CrateBand", "woodDark", [-98.1, -91.85], [-112.1, -103.9], [2.3, 2.8]);
s.put("Pipe", "rust", [-98, -97], [-238, -17], [9, 10], { shape: "tubeZ" });
s.put("LaneLamp", "neonAmber", [-77.4, -76], [-127.5, -125.5], [12, 12.8], {
	light: { range: 40, brightness: 3, toward: "down" },
});
s.put("Cable", "black", [-98, -76], [-90.1, -89.9], [14.6, 14.8], { turn: [0, 0, 5] });
s.put("Cable", "black", [-98, -76], [-119.1, -118.9], [14.6, 14.8], { turn: [0, 4, 5] });
for (const z of [-80, -83])
	s.put("Bin", "tealDark", [-98, -95.8], [z - 1.2, z + 1.2], [0, 3.8], { unless: "street/bin" });
s.stand("street/bin", "E", [-97.9, -95], [-84.4, -79.3], [0, 4]);

// ── Pool hall ──────────────────────────────────────────────────────────────
s.until("place/hall front", () => {
	s.put("PoolCornice", "trim", [29.3, 31.2], [-137.4, -75.6], [18, 20], { shadow: true });
	s.put("PoolCornice", "trim", [31.2, 86.4], [-77.2, -75.6], [18, 20]);
	for (const y of [13, 16.8]) s.panel("SignTube", "neonRed", "W", 30, [-118.4, -93.6], [y, y + 0.35], 0.7);
	for (const [at, side] of [
		[30, "W"],
		[-137, "N"],
	] as ReadonlyArray<readonly [number, Side]>) {
		const from = side === "W" ? -114 : 58;
		s.panel("DoorTube", "neonRed", side, at, [from - 0.5, from], [0, 12.5], 0.5);
		s.panel("DoorTube", "neonRed", side, at, [from + 16, from + 16.5], [0, 12.5], 0.5);
		s.panel("DoorTube", "neonRed", side, at, [from, from + 16], [12, 12.5], 0.5, {
			light: side === "W" ? { range: 24, brightness: 5, toward: "W" } : undefined,
		});
	}
	s.window("W", 30, [-133, -118], [3, 10.5], "litWarm", true);
	s.window("W", 30, [-94.5, -86], [3, 10.5], "litWarm");
});
// Two lamps beside the door, the neon over it, and the warm room spilling out on the pavement.
for (const z of [-116.55, -95.45]) {
	s.glow("place/hall front", "litWarm", [28.2, 9.6, z], { range: 14, brightness: 0.9 });
}
s.glow("place/hall front", "litWarm", [29.9, 11, -106], { range: 30, brightness: 1, toward: "W" });
s.glow("place/hall sign", "neonRed", [27.6, 17.5, -104], { range: 20, brightness: 0.9 });
s.stand("street/phone", "W", [27.47, 29.09], [-79.21, -76.19], [3.4, 8.3]);
s.stand("street/can", "W", [27, 29.3], [-83.67, -81.33], [0, 3.5]);
s.stand("street/bench", "W", [27.1, 29.2], [-92.25, -85.75], [0, 3.44]);
s.stand("street/hydrant", "W", [21.4, 22.7], [-71.3, -70], [0, 2.3]);
s.stand("street/crates", "E", [-23.9, -21.7], [-91.4, -87.2], [0, 2.5]);
s.stand("street/pallet", "S", [-57, -53.4], [-194.9, -191.5], [0, 0.95]);
s.stand("street/bench", "W", [26.9, 29], [-37.75, -31.25], [0, 3.44]);
// A racked triangle and a cue over the door: the hall's outline from anywhere on the road.
const RACK: ReadonlyArray<readonly [number, number, Paint]> = [
	[0, 0, "neonAmber"],
	[1, -1, "neonRed"],
	[1, 1, "neonBlue"],
	[2, -2, "ivory"],
	[2, 0, "neonTeal"],
	[2, 2, "neonRed"],
];
roofSign.until("place/hall roof", () => {
	for (const [row, across, paint] of RACK) {
		// Set at an angle, so the triangle shows both from the road and from the van.
		roofSign.ball("RackBall", paint, 34 + across * 1.2, 27.4 - row * 2.9, -106 + across * 1.2, 3.1);
	}
	roofSign.put("RackCue", "wood", [35.2, 35.6], [-117, -96], [24, 24.5], { shape: "tubeZ", turn: [24, 45, 0] });
});

s.until("place/hall room", () => {
	s.put("PoolFloor", "woodDark", [32, 84], [-135, -78], [0, 0.08]);
	s.panel("Wainscot", "wood", "N", -78, [32, 84], [0, 5.5]);
	s.panel("Wainscot", "wood", "W", 84, [-135, -78], [0, 5.5]);
	s.panel("Wainscot", "wood", "S", -135, [32, 58], [0, 5.5]);
	s.panel("Wainscot", "wood", "S", -135, [74, 84], [0, 5.5]);
	s.panel("Wainscot", "wood", "E", 32, [-135, -114], [0, 5.5]);
	s.panel("Wainscot", "wood", "E", 32, [-98, -78], [0, 5.5]);
});
for (const slate of DISTRICT_BLOCKS) {
	if (slate.name !== "PoolTableA" && slate.name !== "PoolTableB") continue;
	const { x0, x1, z0, z1 } = slate;
	const x = (x0 + x1) / 2;
	const z = (z0 + z1) / 2;
	const unless = "hall/lamp";
	s.put("TableShade", "felt", [x - 1.4, x + 1.4], [z - 3.6, z + 3.6], [9.4, 10.2], { unless });
	s.put("TableLamp", "litWarm", [x - 1.1, x + 1.1], [z - 3.3, z + 3.3], [9.2, 9.4], { unless });
	s.stand(unless, "S", [x - 1.1, x + 1.1], [z - 3.7, z + 3.7], [9.2, 17.9], {
		paint: "felt",
		light: { range: 17, brightness: 0.3, toward: "down" },
	});
}
s.until("place/hall room", () => {
	s.put("TubeLight", "litCool", [40, 76], [-106.4, -105.6], [17.3, 17.7], {
		light: { range: 50, brightness: 2.6, toward: "down" },
	});
	// A counter with a till and trophies, no bar.
	s.put("Counter", "wood", [36, 54], [-135, -132.2], [0, 3.6]);
	s.put("CounterTop", "black", [35.8, 54.2], [-135, -132], [3.6, 3.9]);
	s.put("Register", "steel", [38, 40], [-134.4, -132.8], [3.9, 5.2]);
	s.panel("TrophyShelf", "woodDark", "S", -135, [43, 53], [7.4, 7.7], 1);
	s.post("Trophy", "gold", 48, -134.4, 0.8, [7.7, 9.2]);
	s.panel("CueRack", "woodDark", "S", -135, [76, 82], [2.2, 8.6], 0.3);
	for (const x of [77, 79, 81]) s.put("Cue", "ivory", [x - 0.1, x + 0.1], [-134.7, -134.5], [2.6, 8.2]);
	for (const x of [36, 39.4]) {
		s.put("Arcade", "black", [x - 1.4, x + 1.4], [-80.6, -78], [0, 6.6]);
		s.put("ArcadeScreen", "neonBlue", [x - 1, x + 1], [-80.7, -80.6], [3.8, 5.6]);
	}
	s.put("Bench", "toolRed", [66, 82], [-80, -78], [0, 1.7]);
});
s.glow("place/hall room", "litWarm", [58, 13, -106], { range: 48, brightness: 1.1 });
s.glow("place/hall room", "litWarm", [45, 11, -128], { range: 26, brightness: 0.7 });
for (const x of [66.6, 75]) s.stand("street/bench", "N", [x, x + 6.5], [-80.1, -78], [0, 3.44]);
// The safe the cash bags sit in front of.
s.stand("hall/safe", "W", [80.55, 84], [-111, -103], [0.08, 7.15]);
s.until("hall/safe", () => {
	s.put("Safe", "steel", [81, 84], [-111, -103], [0, 7]);
	s.put("SafeDoor", "iron", [80.8, 81], [-110.2, -103.8], [0.8, 6.2]);
	s.put("SafeWheel", "gold", [80.5, 80.8], [-108, -106], [2.5, 4.5], { shape: "tubeX" });
});
s.until("place/hall room", () => {
	for (const z of [-122, -96, -88]) {
		s.panel("PortraitFrame", "gold", "W", 84, [z - 2, z + 2], [7.6, 13], 0.3);
		s.panel("Portrait", "canvas", "W", 84, [z - 1.6, z + 1.6], [8, 12.6], 0.4);
		s.put("PortraitHead", "black", [83.5, 83.6], [z - 0.75, z + 0.75], [10.1, 11.6], { shape: "tubeX" });
		s.panel("PortraitBody", "black", "W", 84, [z - 1.3, z + 1.3], [8, 9.8], 0.5);
	}
});

// ── Loading yard and warehouse ─────────────────────────────────────────────
s.until("place/warehouse", () => {
	s.put("WarehouseParapet", "trim", [-60.4, 60.4], [-196.8, -194.6], [24, 26.4], { shadow: true });
	s.put("WarehouseGable", "brickSoot", [-22, 22], [-196.4, -195], [26.4, 30], { shadow: true });
	for (const y of [16.9, 20.8]) s.panel("SignTube", "neonAmber", "S", -195, [-12.5, 12.5], [y, y + 0.3], 0.6);
});
for (const x of [-27, 27]) {
	// Unlit: the lamp over the bay shows where the crates are, so nothing may outshine it.
	s.panel("BayHood", "iron", "S", -195, [x - 8, x + 8], [16, 16.6], 0.7, { unless: "place/warehouse" });
	s.put("BayFloor", "hazard", [x - 8, x + 8], [-195, -193.4], [0, 0.18]);
	for (const edge of [x - 8.3, x + 7.7]) s.put("BayLine", "hazard", [edge, edge + 0.6], [-193.4, -178], [0, 0.18]);
}
s.until("place/warehouse", () => {
	for (const x of [-49, 49]) s.window("S", -195, [x - 7, x + 7], [15, 20], "litDim", true);
});
for (const x of [-44, 44]) s.post("RoofVent", "steel", x, -214, 6, [25, 30]);
s.put("WarehouseFloor", "concreteDark", [-58, 58], [-238, -197], [0, 0.08]);
s.put("WarehouseLamp", "neonAmber", [-40, 40], [-217, -216.2], [22.6, 23], {
	light: { range: 60, brightness: 2.4, toward: "down" },
});
for (const x of [-10, 30]) {
	// Racking along the back wall, clear of where the crates are stacked.
	const to = x + 24;
	for (const post of [x, to - 0.5]) s.put("RackPost", "neonBlue", [post, post + 0.5], [-238, -235.2], [0, 13]);
	for (const y of [4.6, 9.2]) s.put("RackShelf", "steel", [x, to], [-238, -235.2], [y, y + 0.4]);
	s.put("RackCrate", "crate", [x + 2, x + 9], [-237.8, -235.4], [0, 3.6]);
	s.put("RackCrate", "wood", [x + 12, x + 17], [-237.8, -235.4], [5, 8.4]);
	s.put("RackCrate", "crate", [x + 4, x + 10], [-237.8, -235.4], [9.6, 12.4]);
}
s.put("BarrierBand", "hazard", [-8.1, 8.1], [-172.1, -167.9], [2.2, 3.2]);
for (const z of [-158]) s.post("Drum", "rust", 84.6, z, 2.4, [0, 3.4], { model: "street/drum" });

s.stand("roof/tank", "S", [-37.9, -26.1], [-221.9, -210.1], [24.8, 49.9], { shadow: true });

// ── Lookout post ───────────────────────────────────────────────────────────
for (const z of [-94.2, -83.8]) lookout.put("LookoutEdge", "hazard", [-24, 24], [z - 0.1, z + 0.1], [13, 14]);
for (const block of DISTRICT_BLOCKS) {
	if (block.name !== "LookoutLeg") continue;
	lookout.put("LegBand", "black", [block.x0 - 0.05, block.x1 + 0.05], [block.z0 - 0.05, block.z1 + 0.05], [4, 6]);
}

// ── Memorial garden: the middle is left open for headstones ────────────────
const lawn = ROUTE_AREAS.garden;
s.put("GardenCap", "stone", [93.7, 96.3], [-135.3, -106], [5, 5.6]);
s.put("GardenCap", "stone", [93.7, 96.3], [-92, -69.7], [5, 5.6]);
s.put("GardenCap", "stone", [96.3, 133], [-135.3, -132.7], [5, 5.6]);
s.put("GardenCap", "stone", [96.3, 133], [-70.3, -67.7], [5, 5.6]);
for (const z of [-106.5, -91.5]) {
	s.put("GatePier", "stone", [93.6, 96.4], [z - 0.5, z + 0.5], [0, 7.6]);
	s.ball("GateLamp", "litWarm", 95, 8.8, z, 1.7);
}
s.put("GateArch", "iron", [94.8, 95.2], [-106.8, -91.2], [7.6, 8]);
s.put("GardenPath", "path", [lawn.x0, 99.6], [-106, -84], [0, 0.2]);
s.put("GardenPath", "path", [99.6, 129], [-90, -84], [0, 0.2]);
for (const x of [104, 120]) {
	s.put("GardenSeat", "wood", [x, x + 7], [-72.6, -70.6], [1.5, 1.9]);
	s.put("GardenSeat", "iron", [x + 0.6, x + 6.4], [-72.2, -71], [0, 1.5]);
}
for (const [x, z, height] of [
	[99, -73.4, 9],
	[116, -73, 11],
	[130.4, -80, 10],
	[131, -131.4, 10],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.post("TreeTrunk", "trunk", x, z, 1.2, [0, height]);
	s.ball("TreeCrown", "leaf", x, height + 2.4, z, 9, { shadow: true });
	s.ball("TreeCrown", "leaf", x - 1.8, height + 5, z + 1.2, 6);
}
s.put("FlowerBed", "flower", [109, 119], [-131.6, -130.2], [0, 0.8]);
s.put("GardenLamp", "litWarm", [131.6, 133], [-104.7, -103.3], [8, 9.4], { light: { range: 36, brightness: 1.6 } });

// ── Vehicles, drawn inside the solid boxes they replace ────────────────────
/** A four-door saloon with its nose towards +z or -z. */
function saloon(into: Sketch, box: Block, nose: 1 | -1): void {
	const { x0, x1, z0, z1 } = box;
	const middle = (z0 + z1) / 2;
	const along = (from: number, to: number): Span => {
		const a = middle + nose * from;
		const b = middle + nose * to;
		return [math.min(a, b), math.max(a, b)];
	};
	const side = (inset: number): Span => [x0 + inset, x1 - inset];
	into.put("CarBody", "car", side(0.1), along(-8.7, 8.7), [1, 4]);
	into.put("CarBumpers", "black", side(0), along(-9, 9), [1, 1.9]);
	into.put("CarGlass", "glassDark", side(0.7), along(-4.2, 1.8), [4, 5.5]);
	into.put("CarGlass", "glassDark", side(0.7), along(1.8, 4), [4, 5.5], { shape: nose === 1 ? "wedgeN" : "wedgeS" });
	into.put("CarGlass", "glassDark", side(0.7), along(-6, -4.2), [4, 5.5], {
		shape: nose === 1 ? "wedgeS" : "wedgeN",
	});
	into.put("CarRoof", "car", side(0.6), along(-4.4, 2), [5.5, 5.8]);
	into.put("CarBrakes", "brake", side(0.4), along(-8.8, -8.6), [2.7, 3.4]);
	into.put("CarHeadlamps", "litDim", side(0.4), along(8.6, 8.8), [2.6, 3.3]);
	for (const axle of [-5.4, 5.4]) {
		into.put("CarWheels", "rubber", side(0), along(axle - 1.3, axle + 1.3), [0, 2.6], { shape: "tubeX" });
	}
	for (const x of [x0 + 1.2, x1 - 1.8]) into.put("BrakeGlow", "glowRed", [x, x + 0.6], along(-14, -9), [0, 0.24]);
}

for (const block of DISTRICT_BLOCKS) {
	const nose = block.name === "ParkedCarA" ? 1 : -1;
	if (block.name.sub(1, 9) === "ParkedCar") {
		const long: Span = [block.z0, block.z1];
		const extras: Extras = { paint: "car", shadow: true };
		s.stand("car/alderman", nose === 1 ? "S" : "N", [block.x0, block.x1], long, [0, 5.6], extras);
		s.until("car/alderman", () => saloon(s, block, nose));
	}
	if (block.name !== "Van") continue;
	const { x0, x1, z0, z1, y1 } = block;
	s.stand("car/van", "S", [x0 - 0.35, x1 + 0.35], [z0 - 0.15, z1 + 0.15], [0, y1 + 0.15], {
		paint: "accent",
		shadow: true,
	});
	s.until("car/van", () => {
		const wide: Span = [x0 - 0.05, x1 + 0.05];
		s.put("VanBody", "van", [x0, x1], [z0, z1 - 3.4], [1, y1]);
		s.put("VanBonnet", "van", [x0, x1], [z1 - 3.4, z1 - 0.3], [1, 5]);
		s.put("VanGlass", "glassDark", [x0 + 0.3, x1 - 0.3], [z1 - 3.4, z1 - 0.8], [5, y1 - 0.4], { shape: "wedgeN" });
		s.put("VanGlass", "glassDark", wide, [z1 - 7, z1 - 4], [5.2, 8]);
		s.put("VanStripe", "accent", wide, [z0 + 0.4, z1 - 3.4], [4, 4.6]);
		s.put("VanGlass", "glassDark", [x0 + 1, x1 - 1], [z0 - 0.06, z0], [5.6, 8]);
		s.put("VanDoorSeam", "black", [8.9, 9.1], [z0 - 0.1, z0], [1.4, 8.6]);
		for (const x of [x0 + 0.2, x1 - 1]) s.put("VanBrakes", "brake", [x, x + 0.8], [z0 - 0.12, z0], [2.4, 4.8]);
		for (const x of [x0 + 0.2, x1 - 1]) s.put("BrakeGlow", "glowRed", [x, x + 0.8], [z0 - 7, z0 - 0.7], [0, 0.24]);
		for (const x of [x0 + 0.6, x1 - 2.6])
			s.put("VanHeadlamps", "litWarm", [x, x + 2], [z1 - 0.3, z1 - 0.1], [2.4, 3.4]);
		s.put("VanBumper", "steel", [x0, x1], [z0 - 0.7, z0], [0.8, 1.5]);
		for (const z of [z0 + 3.4, z1 - 3.6]) {
			s.put("VanWheels", "rubber", [x0 - 0.1, x1 + 0.1], [z - 1.4, z + 1.4], [0, 2.8], { shape: "tubeX" });
		}
	});
}

// ── The finished buildings, walls and ground ───────────────────────────────
for (const { model, x, z, y } of BUILDINGS) {
	s.stand(model, "S", x, z, y, { skin: true, shadow: model.sub(1, 6) !== "street" });
}
for (const { model, x, z, y } of ROOF_EDGE) roofSign.stand(model, "S", x, z, y, { skin: true, shadow: true });
const town = new Sketch();
for (const { model, x, z, y } of TOWN) town.stand(model, "S", x, z, y);
/** The city over the walls. Nobody gets there. */
export const TOWN_DRESSING: ReadonlyArray<Piece> = town.pieces;

/** The getaway car at the factory, with its boot towards the crew. */
const getaway = new Sketch();
for (const block of FACTORY_BLOCKS) if (block.name === "Car") saloon(getaway, block, 1);

/** A family's own car, round its middle, with its nose towards +z. Parked, so its brake lights light nothing. */
const parked = new Sketch();
const [halfWidth, halfLength] = [CAR_SIZE.width / 2, CAR_SIZE.length / 2];
saloon(
	parked,
	{ name: "Car", look: "car", x0: -halfWidth, x1: halfWidth, z0: -halfLength, z1: halfLength, y0: 0, y1: 5 },
	1,
);
export const PARKED_CAR: ReadonlyArray<Piece> = parked.pieces.filter((piece) => piece.name !== "BrakeGlow");

export const DISTRICT_DRESSING: ReadonlyArray<Piece> = s.pieces;
export const FACTORY_DRESSING: ReadonlyArray<Piece> = getaway.pieces;
export const LOOKOUT_DRESSING: ReadonlyArray<Piece> = lookout.pieces;
export const ROOF_SIGN: ReadonlyArray<Piece> = roofSign.pieces;

/** Windows, a cornice and a lit sign for each floor added to the pool hall. */
export const FLOOR_DRESSING: ReadonlyArray<ReadonlyArray<Piece>> = POOL_HALL_FLOORS.map(([walls], floor) => {
	const f = new Sketch();
	const sill: Span = [walls.y0 + 3, walls.y1 - 2.5];
	const across = (from: number, to: number, count: number, make: (span: Span, index: number) => void) => {
		const step = (to - from) / count;
		for (let i = 0; i < count; i++) make([from + i * step + step * 0.22, from + (i + 1) * step - step * 0.22], i);
	};
	// Not every room is in use, so the building looks lived in.
	const pane = (index: number): Paint => ((index + floor) % 3 === 1 ? "litDim" : "litWarm");
	across(walls.z0, walls.z1, 4 - floor, (span, i) => f.window("W", walls.x0, span, sill, pane(i), true));
	across(walls.x0, walls.x1, 4 - floor, (span, i) => f.window("S", walls.z1, span, sill, pane(i + 1), true));
	const band: Span = [walls.y0, walls.y0 + 0.8];
	f.put("FloorBand", "trim", [walls.x0 - 0.3, walls.x1 + 0.3], [walls.z0 - 0.3, walls.z1 + 0.3], band);
	return f.pieces;
});

/** New paint for greybox blocks, by the start of their name. The first match wins. */
export const REPAINT: ReadonlyArray<readonly [string, Paint]> = [
	["Ground", "pavement"],
	["MainRoad", "asphalt"],
	["Lane", "asphalt"],
	["GardenLawn", "lawn"],
	["GardenFence", "stone"],
	["Clinic", "plaster"],
	["GymRoof", "trim"],
	["Gym", "brickRed"],
	["GarageShutter", "steel"],
	["GaragePillar", "hazard"],
	["GarageRearPillar", "hazard"],
	["GarageRoof", "iron"],
	["Garage", "teal"],
	["PoolRoof", "iron"],
	["PoolSideWall", "brickSoot"],
	["Pool", "brickWine"],
	["WarehouseRoof", "iron"],
	["Warehouse", "brickTan"],
	["BayPillar", "hazard"],
	["YardBarrier", "concrete"],
	["LookoutLeg", "hazard"],
	["LookoutScreen", "rust"],
	["Lookout", "steel"],
	["West", "brickSoot"],
	["East", "brickSoot"],
	["Back", "brickSoot"],
	["Front", "brickRed"],
	["Yard", "brickSoot"],
	["SecondFloorRoof", "iron"],
	["SecondFloor", "brickWine"],
	["ApartmentRoof", "iron"],
	["Apartment", "plaster"],
	["ClubhouseRoof", "gold"],
	["Clubhouse", "brickSoot"],
];
/** Exceptions to REPAINT that share a prefix with something else. */
export const REPAINT_EXACT: ReadonlyMap<string, Paint> = new Map<string, Paint>([
	["LaneCrates", "crate"],
	["LaneDivider_end", "brickSoot"],
	["LaneYardWall_end", "brickSoot"],
]);

/** What the door openings look like between a finished front and a finished room. */
export const JAMBS: ReadonlyArray<readonly [string, ModelId, Paint]> = [
	["PoolWest", "place/hall front", "door"],
	["PoolNorth", "place/hall back", "door"],
];
/** Both pool tables of a hall. They are cut in server/world/PoolSet.ts. */
export const POOL_TABLES: ReadonlyArray<Spot> = [
	{ x: 47, z: -89 },
	{ x: 61, z: -89 },
];
/** Blocks whose own surface is hidden because a nicer shape is drawn in the same place. */
export const HIDDEN: ReadonlyArray<string> = ["Van", "ParkedCarA", "ParkedCarB", "PoolTableA", "PoolTableB"];
