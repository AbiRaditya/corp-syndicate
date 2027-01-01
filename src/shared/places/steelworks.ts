/**
 * Ironvale Steel. The street is in the south, with the bus stop in the west
 * and your car in the east. Behind the wall lie the yard with the canteen, the
 * furnace hall with its gallery, the loading dock on the right and the coal on
 * the left. An overhead line runs from the pay office over everybody's heads.
 */

import { Crowd } from "shared/places/crowd";
import { High, Place, Plan } from "shared/places/place";
import { Rect, Spot } from "shared/world/districtLayout";

const BOUNDS: Rect = { x0: -130, x1: 130, z0: -250, z1: 0 };
/** The gallery, the pay office and the switch cabin are all on this floor. */
export const GALLERY = 16;
const WALLS = 22;
/** Where the coal has piled up to the top of the wall. */
const CREST = 16;
/** As much of the wall along the street as anybody sees. */
const FRONT = 16;
const HALL = 42;

const p = new Plan();

// ── Ground ─────────────────────────────────────────────────────────────────
p.box("Ground", "concrete", [-130, 130], [-250, 0], [-2, 0]);
p.box("Street", "asphalt", [-128, 128], [-31, -2], [0, 0.1]);
p.box("Yard", "asphalt", [-88, 70], [-78, -34], [0, 0.1]);
p.box("DockFloor", "asphalt", [52, 126], [-170, -34], [0, 0.1]);

// ── Around everything ──────────────────────────────────────────────────────
p.wall("StreetWall", "x", -2, [-130, 130], WALLS);
p.wall("WestWall", "z", -130, [-250, -2], WALLS);
p.wall("EastWall", "z", 128, [-250, -2], WALLS);
p.wall("BackWall", "x", -250, [-128, 128], WALLS);

// ── Front: the main gate, the dock gate, and a coal heap that somebody let grow too high ─
p.wall("FrontLow", "x", -34, [-128, -114], CREST);
// From the street one sees the works over it, and still nobody gets across.
p.wall("Front", "x", -34, [-114, 128], FRONT, [
	{ from: -34, to: -12, height: 14 },
	{ from: 72, to: 92, height: 14 },
]);
p.box("FrontStop", "brick", [-114, 128], [-34, -32], [FRONT, WALLS], { unseen: true });
p.box("GateLeaf", "metal", [-36.4, -34.2], [-45.2, -34], [0, 13], { unseen: true });
p.box("Gatehouse", "brick", [-10, 2], [-46, -34], [0, 11]);
p.stairs("CoalHeap", [-32, -20], -100, "x", -1, [0, CREST], "roof", true);
p.box("CoalCrest", "roof", [-128, -124], [-34, -20], [0, CREST]);

// ── Coal yard, on the left ─────────────────────────────────────────────────
p.wall("CoalEast", "z", -90, [-138, -46], WALLS);
p.stairs("CoalInside", [-128, -114], -58, "z", 1, [0, CREST], "roof", true);
p.box("CoalBunker", "concrete", [-128, -112], [-112, -84], [0, 7]);
p.box("CoalCarts", "metal", [-104, -96], [-72, -60], [0, 5]);

// ── Boiler house: from the coal up to the gallery ──────────────────────────
p.wall("BoilerFront", "x", -140, [-128, -72], 28, [{ from: -116, to: -102 }]);
p.wall("BoilerBack", "x", -198, [-128, -72], 28);
p.box("BoilerRoof", "roof", [-128, -72], [-198, -138], [28, 29]);
p.box("BoilerA", "metal", [-124, -110], [-186, -166], [0, 14]);
p.box("BoilerB", "metal", [-102, -92], [-186, -174], [0, 14]);
p.stairs("BoilerStairs", [-90, -82], -180, "z", 1, [0, GALLERY]);
p.deck("BoilerLanding", [-90, -72], [-156, -146], GALLERY);
p.rail("BoilerRail", "x", -146, [-90, -72], GALLERY);
p.rail("BoilerRail", "z", -90, [-156, -146], GALLERY);
p.rail("BoilerRail", "x", -156, [-82, -72], GALLERY);

// ── Canteen, in the yard ───────────────────────────────────────────────────
p.wall("CanteenSouth", "x", -48, [-88, -46], 13);
p.wall("CanteenEast", "z", -48, [-78, -46], 13, [{ from: -68, to: -54, height: 11 }]);
p.box("CanteenRoof", "roof", [-88, -46], [-78, -46], [13, 14]);
for (const [x, z] of [
	[-63.5, -73.2],
	[-53.6, -73.2],
	[-67, -52.6],
	[-56.4, -52.6],
]) {
	p.box("Table", "garage", [x - 4.5, x + 4.5], [z - 1.4, z + 1.4], [0, 2.7]);
	for (const side of [-2.5, 2.5])
		p.box("TableBench", "garage", [x - 4.5, x + 4.5], [z + side - 0.5, z + side + 0.5], [0, 1.5]);
}
p.box("Lockers", "garage", [-58.7, -50], [-78, -75.8], [0, 7.6]);
p.box("CanteenCounter", "garage", [-86, -78], [-74, -52], [0, 4]);

// ── Yard ───────────────────────────────────────────────────────────────────
p.box("Ingots", "metal", [18, 34], [-60, -52], [0, 5]);
p.box("LadleCar", "metal", [44, 56], [-70, -62], [0, 8]);
p.wall("DockWest", "z", 68, [-78, -34], WALLS);

// ── Furnace hall ───────────────────────────────────────────────────────────
p.wall("HallFront", "x", -80, [-72, 52], HALL, [{ from: -34, to: -10, height: 16 }]);
p.wall("HallBack", "x", -198, [-72, 52], HALL);
p.wall("HallWestLow", "z", -72, [-198, -78], GALLERY - 1, [{ from: -138, to: -124 }]);
p.wall("HallWest", "z", -72, [-198, -78], HALL - GALLERY + 1, [{ from: -156, to: -146, height: 11, above: 1 }], {
	from: GALLERY - 1,
});
p.wall("HallEast", "z", 50, [-198, -78], HALL, [{ from: -128, to: -112, height: 14 }]);
p.box("HallRoof", "roof", [-72, 52], [-198, -78], [HALL, HALL + 1]);
p.box("Furnace", "brick", [-28, 18], [-196, -172], [0, 14]);
p.box("Furnace", "brick", [-15, 5], [-191, -177], [14, 24]);
p.box("Furnace", "brick", [-12.5, 2.5], [-190, -178], [24, 33]);
p.box("Furnace", "brick", [-10, 0], [-189, -179], [33, HALL]);
p.box("MouldsNorth", "metal", [-46, -24], [-156, -148], [0, 5]);
p.box("MouldsSouth", "metal", [-46, -24], [-126, -118], [0, 5]);
// Machines are open at the sides, so what stops people is not what one sees.
p.box("RollingMill", "garage", [12, 40], [-162, -150], [0, 9], { unseen: true });
p.box("MillBed", "garage", [17, 35], [-160, -154], [0, 8]);
p.box("Press", "garage", [12, 34], [-136, -126], [0, 9], { unseen: true });
p.box("PressBack", "garage", [13, 25], [-135.5, -132.5], [0, 11]);
p.box("PressBed", "garage", [13, 25], [-132.5, -127], [0, 4]);
p.box("PressPump", "garage", [27, 33], [-135.5, -129], [0, 7]);
for (const x of [-30, 4]) for (const z of [-104, -140]) p.box("Column", "metal", [x, x + 3], [z, z + 3], [0, HALL]);

// ── Gallery ────────────────────────────────────────────────────────────────
p.deck("GalleryWest", [-70, -60], [-184, -80], GALLERY);
p.deck("GallerySouth", [-60, 24], [-90, -80], GALLERY);
p.deck("CabinFloor", [-60, -46], [-146, -130], GALLERY);
p.deck("OfficeFloor", [24, 50], [-100, -80], GALLERY);
p.rail("GalleryRail", "x", -184, [-70, -60], GALLERY);
p.rail("GalleryRail", "z", -60, [-184, -146], GALLERY);
p.rail("GalleryRail", "z", -60, [-130, -98], GALLERY);
p.rail("GalleryRail", "x", -90, [-50, 12], GALLERY);
p.rail("GalleryRail", "x", -90, [20, 24], GALLERY);
/** Down to the floor: one flight by the cabin, one below the office. */
p.stairs("StairsWest", [-58, -50], -114, "z", 1, [0, GALLERY]);
p.stairs("StairsEast", [12, 20], -114, "z", 1, [0, GALLERY]);

// The switch cabin: glass all round, so that whoever is inside sees everything and is seen.
const glass = { look: "metal", thick: 0.6, from: GALLERY, clear: true } as const;
p.wall("CabinWest", "z", -60, [-146, -130], 10, [{ from: -142, to: -134, height: 9 }], glass);
p.wall("CabinEast", "z", -46.6, [-146, -130], 10, [], glass);
p.wall("CabinNorth", "x", -146, [-60, -46], 10, [], glass);
p.wall("CabinSouth", "x", -130.6, [-60, -46], 10, [], glass);
p.deck("CabinRoof", [-60, -46], [-146, -130], GALLERY + 11);
// The pay office, with a hatch to the line.
p.wall("OfficeWest", "z", 24, [-100, -80], 10, [{ from: -90, to: -81, height: 9 }], { ...glass, clear: false });
p.wall("OfficeNorth", "x", -100, [24, 50], 10, [], glass);
p.deck("OfficeRoof", [24, 50], [-100, -80], GALLERY + 11);
p.box("OfficeDesk", "garage", [36, 44], [-94, -90], [GALLERY, GALLERY + 3.5]);

// ── Loading dock ───────────────────────────────────────────────────────────
p.wall("DockNorth", "x", -172, [52, 128], WALLS);
p.box("TruckNorth", "metal", [106, 116], [-164, -140], [0, 10], { unseen: true });
p.box("TruckSouth", "metal", [106, 116], [-122, -98], [0, 10], { unseen: true });
p.box("DockCrates", "metal", [66, 76], [-158, -150], [0, 5]);
p.box("DockCoils", "metal", [88, 98], [-92, -84], [0, 5]);
p.box("ForemansCar", "car", [106, 114], [-72, -55], [0, 5], { unseen: true });
/** For another job. */
p.box("VaultHouse", "concrete", [54, 128], [-248, -174], [0, 20]);
p.box("SlagHeap", "concrete", [-128, 52], [-248, -200], [0, 20]);

// ── Street ─────────────────────────────────────────────────────────────────
p.box("Car", "car", [96, 114], [-20, -12], [0, 5], { unseen: true });
p.box("BusShelter", "metal", [-88, -74], [-8, -4], [0, 9], { unseen: true });
p.box("Bench", "metal", [-98.7, -91.3], [-4.8, -2.4], [0, 1.6], { unseen: true });

export const STEELWORKS: Place = {
	name: "Ironvale Steel",
	bounds: BOUNDS,
	solids: p.solids,
	slopes: p.slopes,
};

// ── What happens where ─────────────────────────────────────────────────────
/** By the bus stop, where the shift gets off. */
export const START: Spot = { x: -66, z: -15 };
export const TOWARDS: Spot = { x: 0.8, z: -0.6 };
/** Behind the car. */
export const CAR_BOOT: Spot = { x: 92, z: -16 };

export type Landing = "dock" | "coal" | "canteen";
/** Above everything that moves below. */
const LINE = 30;
export const LINE_START = new Vector3(38, LINE, -103);
export const LINE_FORK = new Vector3(-12, LINE, -110);
/** The hook comes down this far, and the case below it touches the floor. */
const LANDS = 7.8;
/** Where the case hangs at the end of each branch, and how it gets there. */
export const BRANCHES: Record<Landing, ReadonlyArray<Vector3>> = {
	dock: [
		LINE_FORK,
		new Vector3(-16, LINE, -116),
		new Vector3(-10, LINE, -120),
		new Vector3(70, LINE, -120),
		new Vector3(84, LANDS, -120),
	],
	coal: [LINE_FORK, new Vector3(-90, LINE, -110), new Vector3(-104, LANDS, -110)],
	canteen: [
		LINE_FORK,
		new Vector3(-20, LINE, -104),
		new Vector3(-20, LINE, -66),
		new Vector3(-26, LINE, -61),
		new Vector3(-62, LINE, -61),
		new Vector3(-62, LANDS, -61),
	],
};
export const MAIN_LINE: ReadonlyArray<Vector3> = [
	LINE_START,
	new Vector3(38, LINE, -106),
	new Vector3(34, LINE, -110),
	LINE_FORK,
];

/** Where to stand for the three levers in the cabin: a cart, a bowl and a truck, from left to right. */
export const LEVERS: Record<Landing, High> = {
	coal: { x: -50.6, y: GALLERY, z: -141 },
	canteen: { x: -50.6, y: GALLERY, z: -138 },
	dock: { x: -50.6, y: GALLERY, z: -135 },
};
export const OFFICE: High = { x: 32, y: GALLERY, z: -92 };

/** Everywhere somebody has to get to, for the test that they can. */
export const PLACES_TO_BE: Record<string, High> = {
	bus: START,
	boot: CAR_BOOT,
	gate: { x: -23, z: -40 },
	canteen: { x: -62, z: -61 },
	hall: { x: -22, z: -92 },
	furnace: { x: -5, z: -166 },
	"west gallery": { x: -65, y: GALLERY, z: -160 },
	"south gallery": { x: -20, y: GALLERY, z: -85 },
	cabin: LEVERS.canteen,
	office: OFFICE,
	boiler: { x: -106, z: -160 },
	"boiler landing": { x: -80, y: GALLERY, z: -151 },
	coal: { x: -104, z: -104 },
	"coal crest": { x: -126, y: CREST, z: -28 },
	dock: { x: 84, z: -120 },
	"dock gate": { x: 82, z: -42 },
};

/** Solid, but seen through once the finished models stand: a dark body would show between their parts. */
export const SEEN_THROUGH: ReadonlySet<string> = new Set([
	"HallRoof",
	"Ingots",
	"LadleCar",
	"CoalCarts",
	"DockCoils",
	"Table",
	"TableBench",
	"MillBed",
	"PressBack",
	"PressBed",
	"PressPump",
	"VaultHouse",
	"SlagHeap",
]);

// ── Who works here ─────────────────────────────────────────────────────────
/** From the bus to a place in the works, and home again. */
const IN: ReadonlyArray<High> = [
	{ x: -70, z: -12 },
	{ x: -44, z: -22 },
	{ x: -25, z: -29 },
	{ x: -23, z: -50 },
];
const toHall: ReadonlyArray<High> = [
	...IN,
	{ x: -21, z: -76 },
	{ x: -18, z: -98 },
	{ x: 0, z: -144 },
	{ x: 24, z: -168 },
	{ x: 44, z: -170 },
];
const toCanteen: ReadonlyArray<High> = [...IN, { x: -38, z: -60 }, { x: -58, z: -58 }];
const home: ReadonlyArray<High> = [
	{ x: -40, z: -164 },
	{ x: -14, z: -138 },
	{ x: -17, z: -74 },
	{ x: -18, z: -30 },
	{ x: 20, z: -22 },
	{ x: 70, z: -25 },
];

export const STEEL_CROWD: Crowd = {
	walkers: [
		{ look: 1, way: toHall, speed: 7.2, late: 0 },
		{ look: 2, way: toHall, speed: 6.8, late: 9 },
		{ look: 3, way: toHall, speed: 7.5, late: 17 },
		{ look: 4, way: toCanteen, speed: 7, late: 4 },
		{ look: 5, way: toCanteen, speed: 6.6, late: 13 },
		{ look: 6, way: home, speed: 7.4, late: 6, carries: true },
		{ look: 7, way: home, speed: 6.9, late: 21 },
	],
	workers: [
		{ look: 11, at: { x: -12, z: -168 }, turn: 0, chore: "shovel" },
		{ look: 12, at: { x: 4, z: -168 }, turn: 10, chore: "shovel" },
		{ look: 13, at: { x: -35, z: -145 }, turn: 0, chore: "hammer" },
		{ look: 14, at: { x: 24, z: -147 }, turn: 0, chore: "lever" },
		// On the benches, with their faces to the soup.
		{ look: 15, at: { x: -64, z: -70.7 }, turn: 0, chore: "eat", seated: true },
		{ look: 16, at: { x: -61.4, z: -70.7 }, turn: 0, chore: "talk", seated: true },
		{ look: 17, at: { x: -66, z: -55.1 }, turn: 180, chore: "eat", seated: true },
		{ look: 20, at: { x: -55, z: -55.1 }, turn: 180, chore: "eat", seated: true },
		{ look: 18, at: { x: -76, z: -62 }, turn: 90, chore: "lean" },
		{ look: 19, at: { x: -106, z: -170 }, turn: 90, chore: "shovel" },
	],
};
