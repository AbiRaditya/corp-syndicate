/**
 * The roof garage by the viaduct, as plain data in studs. You start in the
 * south lane (z near 0). Three decks lie behind each other, each with a stair
 * hut, a lit curb and rows of parked cars, and both ways out are at the far end.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Piece, Sketch, Span } from "shared/world/dressingLayout";

export const ROOF_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };

const blocks = new Array<Block>();
function solid(name: string, look: Look, x: Span, z: Span, y: Span): Block {
	return { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
}
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push(solid(name, look, x, z, y));
}
add("Deck", "concrete", [-90, 90], [-220, 0], [-2, 0]);
/** Low enough to see the city over, and nobody gets across. */
for (const [y, name] of [
	[[0, 4], "Parapet"],
	[[4, 24], "ParapetTop"],
] as ReadonlyArray<readonly [Span, string]>) {
	for (const x of [-90, 88]) add(name, "concrete", [x, x + 2], [-220, 0], y);
	for (const z of [-220, -2]) add(name, "concrete", [-88, 88], [z, z + 2], y);
}

export type DeckId = 0 | 1 | 2;
export const DECKS: ReadonlyArray<DeckId> = [0, 1, 2];
/** How far the rows reach to either side. The cars go round their ends. */
const ROW_END = 48;
/** The far edge of the row that belongs to each deck. Its curb runs along it. */
const ROW_EDGE: ReadonlyArray<number> = [-46, -90, -134];
const ROW_DEPTH = 8;
export const HUT_HALF = 6;
const HUT_GAP = 4.5;
export function middleOfDeck(deck: DeckId): number {
	return ROW_EDGE[deck] - 18;
}
for (const deck of DECKS) {
	const z: Span = [ROW_EDGE[deck], ROW_EDGE[deck] + ROW_DEPTH];
	add("ParkedRow", "metal", [-ROW_END, -HUT_HALF - HUT_GAP], z, [0, 5]);
	add("ParkedRow", "metal", [HUT_HALF + HUT_GAP, ROW_END], z, [0, 5]);
	add("StairHut", "brick", [-HUT_HALF, HUT_HALF], z, [0, 10]);
}

/** Beside the hut, out of sight, and at the curb in the light. */
export function hidesAt(deck: DeckId): Spot {
	return { x: HUT_HALF + HUT_GAP / 2, z: ROW_EDGE[deck] + 4 };
}
export function curbOf(deck: DeckId): Spot {
	return { x: HUT_HALF + 2, z: ROW_EDGE[deck] - 2.5 };
}
/** Which deck a car is on, between the rows. */
export function deckAt({ x, z }: Spot): DeckId | undefined {
	if (math.abs(x) > 72) return undefined;
	return DECKS.find((deck) => z < ROW_EDGE[deck] - 1 && z > ROW_EDGE[deck] - 36);
}

// ── The two ways out ───────────────────────────────────────────────────────
export const WALL_Z = -176;
export type Ramp = "loop" | "service";
export const RAMPS: ReadonlyArray<Ramp> = ["loop", "service"];
export const RAMP_GAP: Record<Ramp, Rect> = {
	loop: { x0: -86, x1: -62, z0: WALL_Z - 2, z1: WALL_Z },
	service: { x0: 52, x1: 63, z0: WALL_Z - 2, z1: WALL_Z },
};
export const RAMP_NAMES: Record<Ramp, string> = { loop: "the wide loop", service: "the service exit" };
const HIGH: Span = [0, 9];
add("FarWall", "brick", [-88, RAMP_GAP.loop.x0], [WALL_Z - 2, WALL_Z], HIGH);
add("FarWall", "brick", [RAMP_GAP.loop.x1, RAMP_GAP.service.x0], [WALL_Z - 2, WALL_Z], HIGH);
add("FarWall", "brick", [RAMP_GAP.service.x1, 88], [WALL_Z - 2, WALL_Z], HIGH);
add("LoopCore", "concrete", [-60, -8], [-200, WALL_Z - 2], [0, 5]);
export const RAMP_SHUT: Record<Ramp, Block> = {
	loop: solid("RampShut", "metal", [RAMP_GAP.loop.x0, RAMP_GAP.loop.x1], [WALL_Z - 2, WALL_Z], [0, 5]),
	service: solid("RampShut", "metal", [RAMP_GAP.service.x0, RAMP_GAP.service.x1], [WALL_Z - 2, WALL_Z], [0, 5]),
};

export const ROOF_BLOCKS: ReadonlyArray<Block> = blocks;
export const ROOF_PAINTS: Partial<Record<string, Paint>> = {
	Deck: "concreteDark",
	Parapet: "concrete",
	StairHut: "brickWine",
	FarWall: "brickSoot",
	LoopCore: "concrete",
	RampShut: "hazard",
};
export const ROOF_UNSEEN: ReadonlyArray<string> = ["ParapetTop", "ParkedRow"];
export const ROOF_SEE_THROUGH: ReadonlyArray<string> = ["ParapetTop"];

export const START: Spot = { x: -6, z: -16 };
export const CAR_AT: Spot = { x: 2, z: -22 };
export const TWIN_AT: Spot = { x: -22, z: -22 };
export const AHEAD: Spot = { x: 1, z: 0 };
export const MEET: Spot = { x: 14, z: -206 };
export const VEGA_AT: Spot = { x: 14, z: -213 };
export const GIVE_UP: Spot = { x: -60, z: -10 };
export function isOutside({ z }: Spot): boolean {
	return z < WALL_Z - 6;
}

// ── Scenery ────────────────────────────────────────────────────────────────
const s = new Sketch();
const COLORS: ReadonlyArray<Paint> = ["teal", "toolRed", "canvas", "signBlue", "steel", "rust", "ivory"];
for (const deck of DECKS) {
	const z0 = ROW_EDGE[deck] + 0.8;
	for (let i = 0; i < 10; i++) {
		const side = i < 5 ? -1 : 1;
		const x = side * (HUT_HALF + HUT_GAP + 4 + (i % 5) * 7.6);
		// A few gaps, so it looks like somebody parked here.
		if ((i * 3 + deck) % 7 === 0) continue;
		const paint = COLORS[(i * 5 + deck * 3) % COLORS.size()];
		s.put("RowCar", paint, [x - 2.5, x + 2.5], [z0, z0 + 6.6], [0.8, 2.9]);
		s.put("RowCarTop", "glassDark", [x - 2.1, x + 2.1], [z0 + 1.4, z0 + 5], [2.9, 4.3]);
		s.put("RowCarWheels", "rubber", [x - 2.6, x + 2.6], [z0 + 0.8, z0 + 2], [0, 1.4]);
	}
	// The curb he steps out onto.
	s.put("Curb", "neonAmber", [HUT_HALF - 4, HUT_HALF + 10], [ROW_EDGE[deck] - 0.5, ROW_EDGE[deck]], [0, 0.4]);
	s.put("HutDoor", "trim", [-2, 2], [ROW_EDGE[deck] - 0.3, ROW_EDGE[deck]], [0, 7]);
	for (let x = -44; x <= 44; x += 22) {
		s.put("Arrow", "roadPaint", [x, x + 6], [middleOfDeck(deck) - 0.3, middleOfDeck(deck) + 0.3], [0, 0.12]);
	}
}
for (const [x, z] of [
	[-68, -40],
	[68, -40],
	[-68, -128],
	[68, -128],
	[-34, -206],
] as ReadonlyArray<Span>) {
	s.post("LampPost", "iron", x, z, 0.6, [0, 14]);
	s.put("LampHead", "litWarm", [x - 1.4, x + 1.4], [z - 0.7, z + 0.7], [13.6, 14.2], {
		light: { range: 44, brightness: 1.6, toward: "down" },
	});
}
s.put("LoopSign", "signBlue", [-84, -64], [WALL_Z, WALL_Z + 0.4], [9.4, 12.4], {
	lettering: { text: "WIDE LOOP", side: "S" },
});
s.put("ServiceSign", "signBlue", [48, 67], [WALL_Z, WALL_Z + 0.4], [9.4, 12.4], {
	lettering: { text: "SERVICE", side: "S" },
});
// The city behind the parapet.
for (let i = 0; i < 14; i++) {
	const x = -84 + i * 12.6;
	const tall = 16 + ((i * 7) % 5) * 7;
	s.put(
		"Tower",
		i % 2 === 0 ? "tower" : "towerFar",
		[x, x + 10],
		[-246 - (i % 3) * 5, -236 - (i % 3) * 5],
		[-20, tall],
	);
	if (i % 2 === 0)
		s.put(
			"TowerLight",
			"litWarm",
			[x + 2, x + 4],
			[-236.2 - (i % 3) * 5, -236 - (i % 3) * 5],
			[tall - 8, tall - 5],
		);
}
for (let i = 0; i < 12; i++) {
	const z = -210 + i * 18;
	for (const x of [-116, 104]) {
		const tall = 10 + ((i * 5 + (x > 0 ? 2 : 0)) % 4) * 8;
		s.put("Tower", "tower", [x, x + 12], [z, z + 13], [-20, tall]);
	}
}
export const ROOF_TRIM: ReadonlyArray<Piece> = s.pieces;

// ── The lift ───────────────────────────────────────────────────────────────
export const LEVELS = 5;
export const LEVEL_HEIGHT = 6.4;
/** The glass shaft climbs out of the first hut, towards the start. */
export const SHAFT = { x: 0, z: ROW_EDGE[0] + ROW_DEPTH + 1.6 };
export const PANELS: Record<"up" | "open" | "down", Spot> = {
	up: { x: -11, z: -27 },
	open: { x: 0, z: -27 },
	down: { x: 11, z: -27 },
};
export const PANEL_REACH = 5;
/** The cab rolls down to here once he is in it. */
export const CAB_FROM: Spot = { x: 82, z: -60 };
export const CAB_STOPS: Spot = { x: 34, z: -20 };
/** The sedan is boxed in between these. */
export const BOXED: ReadonlyArray<Spot> = [
	{ x: -11, z: -12 },
	{ x: -37, z: -12 },
];
export const SEDAN_STUCK: Spot = { x: -24, z: -12 };
