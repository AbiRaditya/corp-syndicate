/** What Rosa's corner of the freight yard looks like. None of it is solid: freightLayout decides what stops people. */

import {
	BOOK_PAD,
	LATCH,
	NOTCH_GAP,
	NOTCHES,
	PALLET_HALF,
	PAN,
	PAN_ARM,
	PAN_DROP,
	PIVOT,
	RACK_TOP,
	RACK_X,
	RACK_Z,
	WEIGHT_DROP,
	weightSpot,
} from "shared/jobs/balanceRules";
import {
	CONTAINER,
	CRANE_Z,
	DECK,
	GIRDER_Y,
	LEVERS,
	PAD_SNAP,
	PAD_X,
	Side,
	SIDES,
	STACKS,
	STAND_X,
} from "shared/jobs/freightLayout";
import { BRIDGE_X, FORKLIFT, LANE_Z, RETURN_Z, STRIP_Z } from "shared/jobs/stockRules";
import { Board, YardPaint } from "shared/jobs/yardPaints";
import { Piece, Sketch, Span } from "shared/world/dressingLayout";

const FLAT: Span = [0.1, 0.2];
const SOUTH = new Vector3(0, 0, 1);

/** Blocks that are painted by hand, by name. */
export const FREIGHT_PAINTS: ReadonlyMap<string, YardPaint> = new Map<string, YardPaint>([
	["Container0", "rust"],
	["Container1", "tealDark"],
	["Container2", "brickWine"],
	["Container3", "signBlue"],
	["CraneLeg", "hazard"],
	["Shed", "brickSoot"],
	["GateWall", "brickSoot"],
	["Yard", "asphalt"],
	["SlipDesk", "teal"],
	["ConsolePost", "hazard"],
]);

// ── The yard itself ────────────────────────────────────────────────────────
const s = new Sketch();
s.put("Outskirts", "path", [-350, 350], [-460, 240], [-3, -2.1]);
(
	[
		[-128, -230, 44, 58],
		[-72, -250, 40, 40],
		[-14, -238, 46, 66],
		[46, -256, 42, 48],
		[108, -232, 46, 60],
		[140, -130, 40, 44],
		[138, -40, 36, 54],
		[-142, -120, 40, 48],
		[-138, -26, 40, 62],
	] as ReadonlyArray<readonly [number, number, number, number]>
).forEach(([x, z, width, height], index) => {
	const paint = index % 2 === 0 ? "tower" : "towerFar";
	s.put("Skyline", paint, [x - width / 2, x + width / 2], [z - 15, z + 15], [-2, height]);
});

for (const { side, z, high } of STACKS) {
	const face = side === 1 ? "W" : "E";
	for (let level = 0; level < high; level++) {
		const y = level * CONTAINER;
		s.panel("ContainerSill", "iron", face, side * 66, z, [y, y + 0.5], 0.25);
		const middle = (z[0] + z[1]) / 2;
		s.panel("ContainerRib", "iron", face, side * 66, [middle - 0.3, middle + 0.3], [y, y + CONTAINER], 0.25);
	}
}
for (const [side, z] of [
	[-1, -52],
	[1, -52],
	[-1, -112],
	[1, -112],
] as ReadonlyArray<readonly [number, number]>) {
	s.panel("FloodLamp", "neonAmber", side === 1 ? "W" : "E", side * 66, [z - 3, z + 3], [15.4, 16.4], 1, {
		light: { range: 52, brightness: 1.8 },
	});
}

s.put("ShedCap", "concrete", [-66, 66], [-136, -121.4], [24, 25.2]);
s.put("ShedAwning", "iron", [-60, 60], [-122, -118.6], [14.4, 15]);
[-48, -24, 0, 24, 48].forEach((x, index) => {
	s.panel("DockDoor", index === 2 ? "litWarm" : "steel", "S", -122, [x - 7, x + 7], [0, 12.6], 0.3);
	s.panel("DockFrame", "hazard", "S", -122, [x - 7.6, x + 7.6], [12.6, 13.4], 0.5);
	s.window("S", -122, [x - 5, x + 5], [17, 21], index % 2 === 0 ? "litWarm" : "litDim");
});

const girder: Span = [GIRDER_Y, GIRDER_Y + 3];
for (const z of [CRANE_Z - 3, CRANE_Z + 3]) {
	s.put("CraneGirder", "hazard", [-66, 66], [z - 0.9, z + 0.9], girder, { shadow: true });
}
for (const x of [-64, 64]) {
	s.put("CraneSill", "hazard", [x - 2, x + 2], [-98, -70], girder, { shadow: true });
	for (const z of [-96, -72]) s.put("CraneFoot", "black", [x - 2.2, x + 2.2], [z - 2.2, z + 2.2], [0, 2.4]);
	s.put("CraneBand", "black", [x - 2.1, x + 2.1], [-98.1, -69.9], [GIRDER_Y - 2, GIRDER_Y - 1]);
}
for (const x of [-30, 30]) {
	s.put("CraneLamp", "neonAmber", [x - 3, x + 3], [CRANE_Z + 2.4, CRANE_Z + 3.6], [GIRDER_Y - 0.8, GIRDER_Y], {
		light: { range: 58, brightness: 2 },
	});
}

s.panel("GateDoor", "steel", "N", -4, [-14, 14], [0, 14], 0.3);
for (const y of [2, 7, 12]) s.panel("GateBand", "hazard", "N", -4, [-14, 14], [y, y + 0.8], 0.5);
s.panel("GateLamp", "neonAmber", "N", -4, [-6, 6], [15, 15.8], 0.8, { light: { range: 40, brightness: 1.6 } });

for (const [x, z, width] of [
	[-24, -30, 9],
	[26, -26, 11],
	[44, -48, 8],
	[-48, -50, 7],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.post("Puddle", "puddle", x, z, width, FLAT);
}
for (const x of [-30, 22]) s.put("YardLine", "roadYellow", [x - 0.3, x + 0.3], [-48, -8], FLAT);
export const YARD_SCENERY: ReadonlyArray<Piece> = s.pieces;
export const YARD_BOARDS: ReadonlyArray<Board> = [
	{ text: "FREIGHT SHED 4", at: new Vector3(0, 27, -121.6), facing: SOUTH, width: 34 },
	{ text: "FREIGHT YARD", at: new Vector3(0, 19, -4.6), facing: SOUTH.mul(-1), width: 26 },
];

// ── The crane test ─────────────────────────────────────────────────────────
/** Each load has its own color, on its cover, its stand and its lever. */
export const LOAD_PAINT: Record<Side, YardPaint> = { left: "teal", right: "toolRed" };
/** Half the width of a load, and its height with its pallet. */
export const LOAD_HALF = 4.5;
export const LOAD_HEIGHT = 7;
/** What a full load and a short one do to the springs below them. */
export const SPRING = { full: 1.7, short: 3.3 };
export const DECK_TOP = 2;
export const PAD_TOP = 1.2;

/** A dial with the paper's weight marked in red. The needle turns about its middle. */
export const DIAL = new Vector3(14, 26, CRANE_Z + 5);
export const DIAL_RADIUS = 6;

function dial(sketch: Sketch, middle: Vector3, radius: number, marks: ReadonlyArray<number>, red: number): void {
	const [x, y, z] = [middle.X, middle.Y, middle.Z];
	const disc = (name: string, paint: YardPaint, r: number, from: number, to: number) =>
		sketch.put(name, paint, [x - r, x + r], [z + from, z + to], [y - r, y + r], { shape: "tubeZ" });
	disc("DialRim", "iron", radius + 0.7, -0.6, 0);
	disc("DialFace", "ivory", radius, 0, 0.2);
	const mark = (degrees: number, paint: YardPaint, wide: number, long: number) => {
		const out = radius - long / 2 - 0.2;
		const [mx, my] = [x + math.sin(math.rad(degrees)) * out, y + math.cos(math.rad(degrees)) * out];
		sketch.put(
			"DialMark",
			paint,
			[mx - wide / 2, mx + wide / 2],
			[z + 0.2, z + 0.45],
			[my - long / 2, my + long / 2],
			{
				turn: [0, 0, -degrees],
			},
		);
	};
	for (const degrees of marks) mark(degrees, "black", 0.4, 1.2);
	mark(red, "neonRed", 0.9, 2.4);
}

const c = new Sketch();
dial(c, DIAL, DIAL_RADIUS, [-120, -60, 0, 120], 60);
c.put("DialArm", "iron", [DIAL.X - 0.6, DIAL.X + 0.6], [DIAL.Z - 1.4, DIAL.Z - 0.6], [26, GIRDER_Y + 1]);
for (const side of SIDES) {
	const x = STAND_X[side];
	c.put("Stand", "iron", [x - 6, x + 6], [CRANE_Z - 6, CRANE_Z + 6], [0, 0.6]);
	c.put("StandEdge", LOAD_PAINT[side], [x - 6.2, x + 6.2], [CRANE_Z + 6, CRANE_Z + 6.8], [0, 0.9]);
}
c.put("CatchDeck", "wood", [DECK[0], PAD_X - PAD_SNAP], [CRANE_Z - 7, CRANE_Z + 7], [0, DECK_TOP]);
c.put("CatchDeck", "wood", [PAD_X + PAD_SNAP, DECK[1] + 1.4], [CRANE_Z - 7, CRANE_Z + 7], [0, DECK_TOP]);
for (let x = 4; x < 33; x += 8) {
	c.put("DeckStripe", "hazard", [x - 0.6, x + 0.6], [CRANE_Z + 7, CRANE_Z + 7.3], [0.2, DECK_TOP], {
		turn: [0, 0, 30],
	});
}
c.put("Pad", "steel", [PAD_X - PAD_SNAP, PAD_X + PAD_SNAP], [CRANE_Z - 9, CRANE_Z + 9], [0, PAD_TOP]);
for (let z = CRANE_Z - 11; z > -112; z -= 3) {
	c.put("Roller", "iron", [PAD_X - 6, PAD_X + 6], [z - 0.5, z + 0.5], [0.2, PAD_TOP], { shape: "tubeX" });
}
for (const y of [2.4, 4.6]) c.put("RailBar", "hazard", [-66, 66], [-69.6, -69.3], [y, y + 0.35]);
for (const lever of ["left", "right"] as const) {
	const { x, z } = LEVERS[lever];
	c.put("LeverMat", LOAD_PAINT[lever], [x - 4, x + 4], [z - 1, z + 4], FLAT);
}
c.put("LeverMat", "hazard", [LEVERS.pad.x - 4, LEVERS.pad.x + 4], [LEVERS.pad.z - 1, LEVERS.pad.z + 4], FLAT);
c.put("SlipPrinter", "ivory", [21.5, 25.5], [-62, -59], [3.4, 5.2]);
c.put("SlipSlot", "black", [22, 25], [-59, -58.8], [4, 4.4]);
export const CRANE_SCENERY: ReadonlyArray<Piece> = c.pieces;
export const CRANE_BOARDS: ReadonlyArray<Board> = [
	{ text: "RED MARK: 3,600 LB PAID FOR", at: new Vector3(DIAL.X, 37, CRANE_Z + 4), facing: SOUTH, width: 34 },
	{ text: "PAD", at: new Vector3(PAD_X, 5, CRANE_Z - 10), facing: SOUTH, width: 9 },
	{ text: "CHECKED", at: new Vector3(PAD_X, 10, -116), facing: SOUTH, width: 16 },
	{ text: "CATCH DECK", at: new Vector3(16.5, 5, CRANE_Z - 8), facing: SOUTH, width: 16 },
];

/** A crate of engines about its own middle. The cover comes off once somebody has proved what is under it. */
export function loadPieces(side: Side, engines: number): ReadonlyArray<Piece> {
	const load = new Sketch();
	const [half, low] = [LOAD_HALF, -LOAD_HEIGHT / 2];
	load.put("Pallet", "wood", [-half, half], [-half, half], [low, low + 0.9]);
	for (let i = 0; i < 3; i++) {
		const x = -2.9 + i * 2.9;
		if (i >= engines) {
			load.put("EmptyPlace", "neonRed", [x - 1.1, x + 1.1], [-3.2, 3.2], [low + 0.9, low + 1.1]);
			continue;
		}
		load.put("Engine", "steel", [x - 1.1, x + 1.1], [-3.2, 3.2], [low + 0.9, low + 4]);
		load.put("EngineHead", "rust", [x - 0.7, x + 0.7], [-2.6, 2.6], [low + 4, low + 5]);
	}
	const top = -low - 0.5;
	load.put("Cover", LOAD_PAINT[side], [-half + 0.2, half - 0.2], [-half + 0.2, half - 0.2], [low + 0.9, top]);
	for (const [x, z] of [
		[0.6, half - 0.1],
		[half - 0.1, 0.6],
	]) {
		load.put("CoverStrap", "ivory", [-x, x], [-z, z], [low + 0.9, top + 0.1]);
	}
	load.put("CoverPlate", "iron", [-1.8, 1.8], [-1.8, 1.8], [top, top + 0.5]);
	return load.pieces;
}

// ── Balance the books ──────────────────────────────────────────────────────
const e = new Sketch();
e.put("TowerCap", "hazard", [PIVOT.X - 3, PIVOT.X + 3], [PIVOT.Z - 3, PIVOT.Z + 3], [0, 0.6]);
e.put(
	"TowerPin",
	"black",
	[PIVOT.X - 1.2, PIVOT.X + 1.2],
	[PIVOT.Z - 2.6, PIVOT.Z + 2.6],
	[PIVOT.Y - 1.2, PIVOT.Y + 1.2],
	{
		shape: "tubeZ",
	},
);
for (let notch = 1; notch <= NOTCHES; notch++) {
	const { x, z } = weightSpot(notch);
	e.put("NotchLine", "roadYellow", [x - 0.25, x + 0.25], [z - 5, z + 5], FLAT);
}
const panEdge = 5.6;
e.put("PanFloor", "iron", [PAN.x - panEdge, PAN.x + panEdge], [PAN.z - panEdge, PAN.z + panEdge], [0, 0.4]);
e.put("LatchMat", "hazard", [LATCH.x - 4, LATCH.x + 4], [LATCH.z - 2, LATCH.z + 2], FLAT);
// A chute from the raised pan, with something soft at the end.
e.put("Chute", "steel", [23, 36], [PAN.z - 4.4, PAN.z + 4.4], [2.4, 2.9], { turn: [0, 0, -12] });
for (const z of [PAN.z - 4.7, PAN.z + 4.7]) {
	e.put("ChuteRail", "hazard", [23, 36], [z - 0.3, z + 0.3], [2.6, 3.8], { turn: [0, 0, -12] });
}
e.put("BookPad", "steel", [BOOK_PAD.x - 6.6, BOOK_PAD.x + 6.6], [BOOK_PAD.z - 6.6, BOOK_PAD.z + 6.6], [0, PAD_TOP]);
for (let z = BOOK_PAD.z - 8.5; z > -113; z -= 3) {
	e.put("Roller", "iron", [BOOK_PAD.x - 5, BOOK_PAD.x + 5], [z - 0.5, z + 0.5], [0.2, PAD_TOP], { shape: "tubeX" });
}
for (const x of RACK_X) {
	for (const z of [RACK_Z - 2.4, RACK_Z, RACK_Z + 2.4]) {
		e.put("RackRoller", "iron", [x - 3.6, x + 3.6], [z - 0.4, z + 0.4], [RACK_TOP - 0.3, RACK_TOP + 0.3], {
			shape: "tubeX",
		});
	}
}
export const BALANCE_SCENERY: ReadonlyArray<Piece> = e.pieces;
export const BALANCE_BOARDS: ReadonlyArray<Board> = [
	{ text: "LEVEL = TRUE WEIGHT", at: PIVOT.add(new Vector3(0, 9, 1)), facing: SOUTH, width: 28 },
	{ text: "PAD", at: new Vector3(BOOK_PAD.x, 6, -86), facing: SOUTH, width: 9 },
	{ text: "HONEST", at: new Vector3(BOOK_PAD.x, 10, -116), facing: SOUTH, width: 14 },
];

/** The beam about its pivot, level. */
export function beamPieces(): ReadonlyArray<Piece> {
	const beam = new Sketch();
	const west = -NOTCHES * NOTCH_GAP - 2;
	beam.put("Beam", "hazard", [west, PAN_ARM + 2], [-0.9, 0.9], [-0.8, 0.8], { shadow: true });
	beam.put("BeamPlate", "black", [west, -4], [0.9, 1.1], [-0.35, 0.35]);
	beam.put("BeamHub", "iron", [-2.4, 2.4], [-1.3, 1.3], [-2.4, 2.4], { shape: "tubeZ" });
	for (let notch = 1; notch <= NOTCHES; notch++) {
		const x = -notch * NOTCH_GAP;
		beam.put("Notch", "ivory", [x - 0.4, x + 0.4], [-1.1, 1.2], [0.8, 1.6]);
	}
	return beam.pieces;
}

/** Hangs from the beam at its own middle: chains down to a pan. */
export function panPieces(): ReadonlyArray<Piece> {
	const pan = new Sketch();
	pan.put("Pan", "steel", [-5, 5], [-5, 5], [-PAN_DROP - 0.6, -PAN_DROP]);
	pan.put("PanEdge", "neonAmber", [-5.2, 5.2], [5, 5.3], [-PAN_DROP - 0.6, -PAN_DROP]);
	for (const x of [-4.6, 4.6]) {
		for (const z of [-4.6, 4.6]) {
			pan.put("PanChain", "iron", [x - 0.2, x + 0.2], [z - 0.2, z + 0.2], [-PAN_DROP, -3]);
		}
		pan.put("PanBar", "iron", [x - 0.3, x + 0.3], [-4.8, 4.8], [-3.3, -2.7]);
	}
	pan.put("PanBar", "iron", [-4.8, 4.8], [-0.3, 0.3], [-3.2, -2.6]);
	pan.put("PanHook", "iron", [-0.4, 0.4], [-0.4, 0.4], [-2.8, 0]);
	return pan.pieces;
}

/** Hangs from the beam: a block of iron with a rope to push it by. */
export function weightPieces(): ReadonlyArray<Piece> {
	const weight = new Sketch();
	weight.put("WeightRod", "iron", [-0.3, 0.3], [-0.3, 0.3], [-WEIGHT_DROP, 1]);
	weight.put("WeightCollar", "neonTeal", [-1, 1], [-1.4, 1.4], [-1.2, 1.2]);
	weight.put("Weight", "iron", [-2.2, 2.2], [-2.2, 2.2], [-WEIGHT_DROP - 2, -WEIGHT_DROP + 2]);
	weight.put("WeightBand", "neonTeal", [-2.3, 2.3], [-2.3, 2.3], [-WEIGHT_DROP - 0.4, -WEIGHT_DROP + 0.4]);
	weight.put("WeightRope", "canvas", [-0.2, 0.2], [-0.2, 0.2], [-WEIGHT_DROP - 4.6, -WEIGHT_DROP - 2]);
	return weight.pieces;
}

const PALLET_PAINT: ReadonlyArray<YardPaint> = ["teal", "canvas", "toolRed"];
export const PALLET_HEIGHT = 5.4;
/** Stands on its own origin. What a false bottom hides slides out once it is found. */
export function palletPieces(index: number, hollow: boolean): ReadonlyArray<Piece> {
	const pallet = new Sketch();
	const half = PALLET_HALF;
	pallet.put("PalletBoard", "wood", [-half, half], [-half, half], [0, 0.6]);
	if (hollow) pallet.put("FalseBottom", "neonRed", [-half + 0.3, half - 0.3], [-half + 0.3, half - 0.3], [0.6, 1.2]);
	pallet.put("PalletBase", "woodDark", [-half + 0.1, half - 0.1], [-half + 0.1, half - 0.1], [0.6, 1.4]);
	const load: Span = [-half + 0.3, half - 0.3];
	pallet.put("PalletLoad", PALLET_PAINT[index], load, load, [1.4, PALLET_HEIGHT]);
	pallet.put("PalletStrap", "ivory", [-0.4, 0.4], [-half + 0.1, half - 0.1], [1.4, PALLET_HEIGHT + 0.1]);
	pallet.put("PalletStrap", "ivory", [-half + 0.1, half - 0.1], [-0.4, 0.4], [1.4, PALLET_HEIGHT + 0.1]);
	return pallet.pieces;
}

// ── Rolling stock ──────────────────────────────────────────────────────────
const r = new Sketch();
for (const z of [LANE_Z, RETURN_Z]) {
	for (const dz of [-2.6, 2.6]) r.put("LaneRail", "iron", [-51, 42], [z + dz - 0.25, z + dz + 0.25], [0.1, 0.3]);
	for (const dz of [-6, 6]) r.put("LaneEdge", "roadYellow", [-51, 42], [z + dz - 0.2, z + dz + 0.2], FLAT);
	r.panel("LaneMouth", "black", "E", -51, [z - 4.6, z + 4.6], [0, 9], 0.2);
	r.panel("LaneMouthTop", "hazard", "E", -51, [z - 5, z + 5], [9, 9.8], 0.5);
}
r.put("ShedLoopRoof", "iron", [-66, -49.6], [-104.6, -61.4], [15, 15.8]);
r.panel("LoopLamp", "neonAmber", "E", -51, [-86, -80], [12.4, 13.2], 0.8, { light: { range: 44, brightness: 1.8 } });
for (let i = 0; i < 4; i++) {
	const angle = math.rad(22.5 + i * 45);
	const [x, z] = [42 + math.sin(angle) * 13, STRIP_Z + math.cos(angle) * 13];
	r.put("BendMark", "roadYellow", [x - 1.6, x + 1.6], [z - 0.3, z + 0.3], FLAT, { turn: [0, math.deg(angle), 0] });
}
r.put("Weighbridge", "hazard", [BRIDGE_X - 5, BRIDGE_X + 5], [LANE_Z - 4.5, LANE_Z + 4.5], [0.05, 0.25]);
r.put("StripBay", "asphalt", [-42, 42], [STRIP_Z - 5, STRIP_Z + 5], [0.1, 0.16]);
for (let i = 0; i < 6; i++) {
	const x = -35 + i * 14;
	r.put("StripStripe", "hazard", [x - 4, x + 4], [STRIP_Z - 0.4, STRIP_Z + 0.4], FLAT, { turn: [0, 35, 0] });
}
r.put("ScalePost", "iron", [5.4, 6.6], [-120.4, -119.4], [0, 13]);
r.put("ParkingMat", "roadPaint", [FORKLIFT.x - 5, FORKLIFT.x + 5], [FORKLIFT.z - 6, FORKLIFT.z + 6], [0.05, 0.14]);
export const STOCK_SCENERY: ReadonlyArray<Piece> = r.pieces;
export const STOCK_BOARDS: ReadonlyArray<Board> = [
	{ text: "EVERY LOAD: 3,600 LB", at: new Vector3(BRIDGE_X, 21.4, -81.6), facing: SOUTH, width: 26 },
	{ text: "MARKED SCALE", at: new Vector3(6, 12, -119.2), facing: SOUTH, width: 20 },
];

/** Heads towards its own -z and stands on its own origin. */
export function dollyPieces(): ReadonlyArray<Piece> {
	const dolly = new Sketch();
	dolly.put("DollyBed", "hazard", [-3.4, 3.4], [-4, 4], [0.9, 1.4]);
	dolly.put("DollyWheels", "black", [-2.8, 2.8], [-3, 3], [0.2, 0.9]);
	return dolly.pieces;
}

export const CRATE_HALF = 3;
/** The top of a dolly. */
export const DOLLY_TOP = 1.4;
/** How high a load rides on its dolly. A light one stands tall on its springs. */
export const RIDE = { full: 1.5, short: 2.5 };
/** About the middle of its underside, with springs this tall below it while it rides on a dolly. */
export function cratePieces(springs = 0): ReadonlyArray<Piece> {
	const crate = new Sketch();
	const half = CRATE_HALF;
	for (const x of springs > 0 ? [-2, 2] : []) {
		crate.put("CrateSpring", "neonAmber", [x - 0.6, x + 0.6], [-2.6, 2.6], [-springs, 0]);
	}
	crate.put("Crate", "crate", [-half, half], [-half, half], [0, 5]);
	crate.put("CrateBand", "iron", [-half - 0.1, half + 0.1], [-half - 0.1, half + 0.1], [0.5, 1]);
	return crate.pieces;
}

/** Worn by whoever drives it: about the middle of their body, forks towards -z. */
export function forkliftPieces(): ReadonlyArray<Piece> {
	const f = new Sketch();
	f.put("ForkliftBody", "hazard", [-2.3, 2.3], [-2.6, 2.6], [-2.5, -0.5]);
	f.put("ForkliftBack", "iron", [-2.3, 2.3], [2.4, 4.2], [-2.5, 0.8]);
	f.put("ForkliftDash", "black", [-1.6, 1.6], [-2.6, -2], [-0.5, 0.5]);
	for (const x of [-1.9, 1.9]) {
		f.put("ForkliftMast", "iron", [x - 0.3, x + 0.3], [-3.3, -2.7], [-2.6, 5]);
		f.put("Fork", "steel", [x * 0.7 - 0.35, x * 0.7 + 0.35], [-9, -3], [-2.6, -2.3]);
	}
	f.put("ForkliftMastTop", "iron", [-2.2, 2.2], [-3.3, -2.7], [4.4, 5]);
	f.put("ForkliftCarriage", "black", [-2.2, 2.2], [-3.5, -3.1], [-2.5, -1.1]);
	for (const z of [-1.9, 2.2]) {
		f.put("ForkliftWheel", "black", [-2.7, 2.7], [z - 0.9, z + 0.9], [-3, -1.2], { shape: "tubeX" });
	}
	f.put("ForkliftBeacon", "neonAmber", [-0.4, 0.4], [3, 3.8], [0.8, 1.6]);
	return f.pieces;
}
