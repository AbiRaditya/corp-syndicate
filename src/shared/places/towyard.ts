/**
 * Hale & Sons Towing and the streets around it. The yard fills the block in the
 * south-west: wrecks in the west, the office by the gate, a magnet crane you see
 * from everywhere, and a workshop whose shutter opens on Middle Street. Two
 * loops of streets share Middle Street. Three ways through them cost whoever
 * hunts you: an alley, a depot whose door drops behind you, and a dirt bank to jump.
 */

import { StreetMap } from "shared/chase/streets";
import { Place, Plan, Solid } from "shared/places/place";
import { Rect, Spot } from "shared/world/districtLayout";
import { Span } from "shared/world/dressingLayout";

export const CHASE_BOUNDS: Rect = { x0: -152, x1: 152, z0: -292, z1: -8 };
const HIGH: Span = [0, 26];

const p = new Plan();
p.box("Road", "asphalt", [-152, 152], [-292, -8], [-2, 0]);
for (const x of [-152, 150]) p.box("EdgeWall", "brick", [x, x + 2], [-292, -8], HIGH);
for (const z of [-292, -10]) p.box("EdgeWall", "brick", [-150, 150], [z, z + 2], HIGH);

// ── West of Middle Street: the yard, the alley and the depot ─────────────────────────
export const ALLEY: Rect = { x0: -130, x1: -10, z0: -155.5, z1: -144.5 };
export const DEPOT: Rect = { x0: -130, x1: -10, z0: -223, z1: -207 };
/** All of it, fence and all. Nobody who hunts you drives in there. */
export const YARD: Rect = { x0: -130, x1: -10, z0: ALLEY.z1, z1: -30 };
p.box("House", "concrete", [-130, -10], [DEPOT.z1, ALLEY.z0], HIGH);
p.box("House", "brick", [-130, -10], [-270, DEPOT.z0], HIGH);
export const DOOR_HEIGHT = 13;
p.box("DepotRoof", "concrete", [DEPOT.x0, DEPOT.x1], [DEPOT.z0, DEPOT.z1], [DOOR_HEIGHT, 26]);

// ── East of it: the lot with the dirt bank ─────────────────────────────────
export const LOT: Rect = { x0: 62, x1: 78, z0: -270, z1: -30 };
p.box("House", "concrete", [10, LOT.x0], [-270, -30], HIGH);
p.box("RosasBlock", "brick", [LOT.x1, 130], [-270, -30], HIGH);
/** Where it starts, where it ends, and how high. Only from the south. */
export const BANK = { from: -96, lip: -121, height: 7 };
export const BANK_SLOPES: ReadonlyArray<{ readonly run: number; readonly rise: number }> = [
	{ run: 9, rise: 1.1 },
	{ run: 8.5, rise: 2.3 },
	{ run: 7.5, rise: 3.6 },
];
/** Flat old cars behind it. Low enough to fly over. */
export const SCRAP: Rect = { x0: LOT.x0, x1: LOT.x1, z0: -132, z1: -122 };
p.box("ScrapLine", "metal", [SCRAP.x0, SCRAP.x1], [SCRAP.z0, SCRAP.z1], [0, 4]);

/** Everything nobody drives through in the streets, from above. */
export const CHASE_WALLS: ReadonlyArray<Rect> = [YARD, ...p.solids].filter(
	(each) => each === YARD || ((each as Solid).y0 < 5 && (each as Solid).y1 > 1),
) as ReadonlyArray<Rect>;

// ── The yard ───────────────────────────────────────────────────────────────
const FENCE = 14;
/** Loose boards, wide enough for a person and not for a car. */
export const BOARDS: Spot = { x: -120.2, z: -31 };
/** The big gate, and the little door beside it, right under the office window. */
export const GATE: Rect = { x0: -52, x1: -30, z0: -32, z1: -30 };
export const WICKET: Spot = { x: -55, z: -31 };
/** Out of the workshop, into Middle Street. */
export const SHUTTER: Rect = { x0: -12, x1: -10, z0: -128, z1: -112 };
export const SHUTTER_TOP = 12;
p.wall("YardSouth", "x", -32, [-130, -10], FENCE, [
	{ from: -122.4, to: -118, height: 8 },
	{ from: -57, to: -53, height: 9 },
	{ from: GATE.x0, to: GATE.x1, height: FENCE },
]);
p.wall("YardNorth", "x", ALLEY.z1, [-130, -10], FENCE);
p.wall("YardWest", "z", -130, [-142.5, -32], FENCE);
p.wall("YardEast", "z", -12, [-142.5, -32], FENCE, [{ from: SHUTTER.z0, to: SHUTTER.z1, height: SHUTTER_TOP }]);

p.wall("OfficeNorth", "x", -50, [-84, -58], 11);
p.wall("OfficeWest", "z", -84, [-48, -32], 11);
p.wall("OfficeEast", "z", -60, [-48, -32], 11, [{ from: -46, to: -40, height: 9 }]);
p.box("OfficeRoof", "roof", [-84, -58], [-50, -32], [11, 12]);
p.box("Counter", "garage", [-75, -72], [-43.5, -37], [0, 3.4]);

p.wall("ShopSouth", "x", -106, [-52, -12], FENCE);
p.wall("ShopWest", "z", -52, [-142.5, -106], FENCE, [{ from: -128, to: -112, height: SHUTTER_TOP }]);
p.box("ShopRoof", "roof", [-52, -12], [-142.5, -104], [FENCE, FENCE + 1]);
p.box("ToolBench", "garage", [-48, -24], [-142.5, -138], [0, 3.6]);

/** Wrecks, piled up. The gaps between them are as wide as a car and a half. */
export const STACKS: ReadonlyArray<Rect> = [
	{ x0: -126, x1: -112, z0: -100, z1: -66 },
	{ x0: -98, x1: -84, z0: -92, z1: -66 },
	{ x0: -70, x1: -58, z0: -90, z1: -72 },
	{ x0: -126, x1: -100, z0: -140, z1: -128 },
	{ x0: -80, x1: -62, z0: -140, z1: -128 },
];
for (const { x0, x1, z0, z1 } of STACKS) p.box("Wrecks", "metal", [x0, x1], [z0, z1], [0, 11], { unseen: true });
// Behind the first pile is room for a cat. The engine sends people through there, and they get stuck.
p.box("Wrecks", "metal", [-128, STACKS[0].x0], [STACKS[0].z0, STACKS[0].z1], [0, 11], { unseen: true });
p.box("CraneBase", "metal", [-94, -84], [-112, -102], [0, 8]);
p.box("Crusher", "metal", [-30, -14], [-96, -72], [0, 9]);
p.box("Pump", "metal", [-24, -20], [-46, -42], [0, 6]);
p.box("YardTruck", "metal", [-53, -47], [-91.5, -76.5], [0, 8], { unseen: true });
p.box("Kennel", "garage", [-103, -98], [-42, -37], [0, 4.4]);

export const TOWYARD: Place = { name: "Hale and Sons", bounds: CHASE_BOUNDS, solids: p.solids, slopes: p.slopes };

// ── What happens in it ─────────────────────────────────────────────────────
/** Across the street from the sign. */
export const ARRIVE: Spot = { x: -74, z: -15 };
/** Rosa's car is in one of these, between two that look a lot like it. */
export interface Stand {
	readonly at: Spot;
	readonly ahead: Spot;
	/** From there to the gate, and through the workshop. */
	readonly toGate: ReadonlyArray<Spot>;
	readonly toShutter: ReadonlyArray<Spot>;
}
const OUT_GATE: ReadonlyArray<Spot> = [
	{ x: -41, z: -58 },
	{ x: -41, z: -20 },
];
const OUT_SHUTTER: ReadonlyArray<Spot> = [
	{ x: -56, z: -120 },
	{ x: 0, z: -120 },
];
const SOUTH: Spot = { x: 0, z: 1 };
export const STANDS: ReadonlyArray<Stand> = [
	{
		at: { x: -105, z: -82 },
		ahead: SOUTH,
		toGate: [{ x: -105, z: -58 }, ...OUT_GATE],
		toShutter: [{ x: -105, z: -120 }, ...OUT_SHUTTER],
	},
	{
		at: { x: -77, z: -82 },
		ahead: SOUTH,
		toGate: [{ x: -77, z: -58 }, ...OUT_GATE],
		toShutter: [{ x: -77, z: -120 }, ...OUT_SHUTTER],
	},
	{
		at: { x: -113, z: -114 },
		ahead: { x: 1, z: 0 },
		toGate: [{ x: -105, z: -114 }, { x: -105, z: -58 }, ...OUT_GATE],
		toShutter: [{ x: -105, z: -120 }, ...OUT_SHUTTER],
	},
];
/** Duchess sleeps here, on a chain that goes this far. */
export const DUCHESS: Spot = { x: -100, z: -48 };
export const CHAIN = 20;
/** Where things are to be used. */
export const KEYS: Spot = { x: -80, z: -40 };
export const LEVERS: Spot = { x: -81, z: -107 };
export const WINCH: Spot = { x: -17, z: -109 };
export const FUEL: Spot = { x: -22, z: -49 };
/** The magnet crane stands on its base and reaches the whole yard. */
export const CRANE: Spot = { x: -89, z: -107 };
export const CRANE_TOP = 44;
/** Two levers side by side: one that puts a wreck down gently, and one that lets go of it over the other truck. */
export const LEVER_SOFT: Spot = { x: -81, z: -110.5 };
export const LEVER_DROP: Spot = { x: -81, z: -103.5 };
export const SOFTLY: Spot = { x: -63, z: -101 };
export const YARD_TRUCK: Spot = { x: -50, z: -84 };
/** Everywhere somebody has to get to, for the test that they can. */
export const PLACES_TO_BE: Record<string, Spot> = {
	street: ARRIVE,
	boards: { x: -120.2, z: -40 },
	wicket: { x: -55, z: -38 },
	keys: KEYS,
	kennel: DUCHESS,
	levers: LEVERS,
	winch: WINCH,
	fuel: FUEL,
	"first stand": { x: -105, z: -74 },
	"second stand": { x: -77, z: -74 },
	"third stand": { x: -106, z: -108 },
};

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

/** Solid, but seen through once the finished models stand: one looks into or past them. */
export const SEEN_THROUGH: ReadonlySet<string> = new Set([
	"YardSouth",
	"YardSouthLintel",
	"RosasBlock",
	"Crusher",
	"Pump",
	"Kennel",
	"Counter",
	"ToolBench",
	"CraneBase",
	"ScrapLine",
]);
