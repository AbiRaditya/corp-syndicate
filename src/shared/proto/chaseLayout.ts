/**
 * Plain gray streets to try a chase in. You start in the south (z near 0). Two
 * loops share Middle Street. Three ways through them cost whoever hunts you: an
 * alley, a depot whose door drops behind you, and a dirt bank to jump.
 */

import { StreetMap } from "shared/chase/streets";
import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Sketch, Span } from "shared/world/dressingLayout";

export const CHASE_BOUNDS: Rect = { x0: -152, x1: 152, z0: -292, z1: -8 };
const HIGH: Span = [0, 26];

const blocks = new Array<Block>();
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}

add("Road", "asphalt", [-152, 152], [-292, -8], [-2, 0]);
for (const x of [-152, 150]) add("EdgeWall", "brick", [x, x + 2], [-292, -8], HIGH);
for (const z of [-292, -10]) add("EdgeWall", "brick", [-150, 150], [z, z + 2], HIGH);

// ── West of Middle Street: the alley and the depot ─────────────────────────
export const ALLEY: Rect = { x0: -130, x1: -10, z0: -155.5, z1: -144.5 };
export const DEPOT: Rect = { x0: -130, x1: -10, z0: -223, z1: -207 };
add("House", "brick", [-130, -10], [ALLEY.z1, -30], HIGH);
add("House", "concrete", [-130, -10], [DEPOT.z1, ALLEY.z0], HIGH);
add("House", "brick", [-130, -10], [-270, DEPOT.z0], HIGH);
export const DOOR_HEIGHT = 13;
add("DepotRoof", "concrete", [DEPOT.x0, DEPOT.x1], [DEPOT.z0, DEPOT.z1], [DOOR_HEIGHT, 26]);

// ── East of it: the lot with the dirt bank ─────────────────────────────────
export const LOT: Rect = { x0: 62, x1: 78, z0: -270, z1: -30 };
add("House", "concrete", [10, LOT.x0], [-270, -30], HIGH);
add("House", "brick", [LOT.x1, 130], [-270, -30], HIGH);
/** Where it starts, where it ends, and how high. Only from the south. */
export const BANK = { from: -96, lip: -121, height: 7 };
export const BANK_SLOPES: ReadonlyArray<{ readonly run: number; readonly rise: number }> = [
	{ run: 9, rise: 1.1 },
	{ run: 8.5, rise: 2.3 },
	{ run: 7.5, rise: 3.6 },
];
/** Flat old cars behind it. Low enough to fly over. */
export const SCRAP: Rect = { x0: LOT.x0, x1: LOT.x1, z0: -132, z1: -122 };
add("ScrapLine", "metal", [SCRAP.x0, SCRAP.x1], [SCRAP.z0, SCRAP.z1], [0, 4]);

export const CHASE_BLOCKS: ReadonlyArray<Block> = blocks;
/** Everything nobody drives through, from above. */
export const CHASE_WALLS: ReadonlyArray<Rect> = blocks.filter(({ y0, y1 }) => y0 < 5 && y1 > 1);

export const STREETS: StreetMap = {
	corners: {
		SW: { x: -140, z: -20 },
		S: { x: 0, z: -20 },
		SL: { x: 70, z: -20 },
		SE: { x: 140, z: -20 },
		WA: { x: -140, z: -150 },
		MA: { x: 0, z: -150 },
		WD: { x: -140, z: -215 },
		MD: { x: 0, z: -215 },
		NW: { x: -140, z: -280 },
		N: { x: 0, z: -280 },
		NL: { x: 70, z: -280 },
		NE: { x: 140, z: -280 },
	},
	streets: [
		{ id: "south west", from: "SW", to: "S", width: 20 },
		{ id: "south", from: "S", to: "SL", width: 20 },
		{ id: "south east", from: "SL", to: "SE", width: 20 },
		{ id: "east", from: "SE", to: "NE", width: 20 },
		{ id: "north east", from: "NE", to: "NL", width: 20 },
		{ id: "north", from: "NL", to: "N", width: 20 },
		{ id: "north west", from: "N", to: "NW", width: 20 },
		{ id: "west north", from: "NW", to: "WD", width: 20 },
		{ id: "west", from: "WD", to: "WA", width: 20 },
		{ id: "west south", from: "WA", to: "SW", width: 20 },
		{ id: "middle north", from: "N", to: "MD", width: 20 },
		{ id: "middle", from: "MD", to: "MA", width: 20 },
		{ id: "middle south", from: "MA", to: "S", width: 20 },
		{ id: "alley", from: "WA", to: "MA", width: 11 },
		{ id: "depot", from: "WD", to: "MD", width: 16 },
		{ id: "lot", from: "SL", to: "NL", width: 16, dare: true },
	],
};

// ── The doors of the depot ─────────────────────────────────────────────────
export type Door = "west" | "east";
export const DOORS: Record<Door, Rect> = {
	west: { x0: -130, x1: -128.5, z0: DEPOT.z0, z1: DEPOT.z1 },
	east: { x0: -11.5, x1: -10, z0: DEPOT.z0, z1: DEPOT.z1 },
};
/** The other end of the depot, and a little way out into the street. */
export const WAY_OUT: Record<Door, Spot> = { west: { x: -2, z: -215 }, east: { x: -138, z: -215 } };
/** It drops this fast behind you, stays down, and winds itself up again. */
export const DOOR_DROPS = 0.65;
export const DOOR_STAYS = 11;
export const DOOR_RISES = 2.5;

// ── Things to knock over ───────────────────────────────────────────────────
export interface Topple {
	readonly id: string;
	/** What you have to clip, and where it all ends up. */
	readonly post: Spot;
	readonly spill: Rect;
	readonly what: "barrels" | "planks" | "crates";
}
export const TOPPLES: ReadonlyArray<Topple> = [
	{ id: "barrels", post: { x: 7.4, z: -92 }, spill: { x0: -10, x1: 10, z0: -101, z1: -85 }, what: "barrels" },
	{ id: "scaffold", post: { x: -133, z: -92 }, spill: { x0: -150, x1: -130, z0: -101, z1: -85 }, what: "planks" },
	{ id: "fruit", post: { x: -70, z: -146.6 }, spill: { x0: -80, x1: -62, z0: -155, z1: -145 }, what: "crates" },
	{ id: "pipes", post: { x: 133, z: -150 }, spill: { x0: 130, x1: 150, z0: -159, z1: -142 }, what: "barrels" },
	{ id: "timber", post: { x: -72, z: -272.6 }, spill: { x0: -82, x1: -64, z0: -290, z1: -270 }, what: "planks" },
];

// ── Who starts where ───────────────────────────────────────────────────────
export const START: Spot = { x: -40, z: -26 };
export const CAR_AT: Spot = { x: -32, z: -20 };
export const AHEAD: Spot = { x: 1, z: 0 };
/** One comes round the corner behind you, the other out of a side street. */
export const HUNTERS: ReadonlyArray<{ readonly at: Spot; readonly way: Spot }> = [
	{ at: { x: -96, z: -18 }, way: { x: 1, z: 0 } },
	{ at: { x: 4, z: -96 }, way: { x: 0, z: 1 } },
];
export const HOME: Spot = { x: 112, z: -20 };
/** The milk round: always on the right-hand side. */
export const MILK_ROUND: ReadonlyArray<string> = ["S", "SW", "NW", "N"];

const s = new Sketch();
const dash = (x: Span, z: Span) => s.put("RoadDash", "canvas", x, z, [0, 0.12]);
for (let x = -126; x <= 126; x += 18) for (const z of [-20, -280]) dash([x, x + 8], [z - 0.3, z + 0.3]);
for (let z = -262; z <= -40; z += 18) for (const x of [-140, 0, 140]) dash([x - 0.3, x + 0.3], [z, z + 8]);
s.put("LotSign", "hazard", [61, 62.4], [-30.2, -29.6], [8, 14]);
s.put("LotSign", "hazard", [77.6, 79], [-30.2, -29.6], [8, 14]);
for (const x of [-130.3, -9.9]) s.put("DepotSign", "signBlue", [x, x + 0.3], [-222, -208], [14, 18]);
for (const [x, z] of [
	[-128, -28],
	[12, -28],
	[128, -28],
	[-128, -272],
	[12, -272],
	[128, -272],
	[-128, -158],
	[-12, -142],
] as ReadonlyArray<Span>) {
	s.post("LampPost", "iron", x, z, 0.6, [0, 15]);
	s.put("LampHead", "litWarm", [x - 1.4, x + 1.4], [z - 0.7, z + 0.7], [14.6, 15.2], {
		light: { range: 46, brightness: 1.6, toward: "down" },
	});
}
export const CHASE_TRIM = s.pieces;
export const CHASE_PAINTS: Partial<Record<string, Paint>> = {
	Road: "asphalt",
	EdgeWall: "trim",
	House: "concrete",
	DepotRoof: "concreteDark",
	ScrapLine: "iron",
};
