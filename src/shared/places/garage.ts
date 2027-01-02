/**
 * The Crown Garage. The street is in the south. Inside, the ground floor is low
 * and dark, with rows of cars to creep along. The deck on top lies open under
 * the big neon crown. A ramp in the west and a staircase in the east lead up,
 * the car lift in the middle takes whatever stands on it, and through the light
 * well one can drop a case, or look down on somebody's hat.
 */

import { High, Place, Plan } from "shared/places/place";
import { Rect, Spot } from "shared/world/districtLayout";

const BOUNDS: Rect = { x0: -100, x1: 100, z0: -160, z1: 0 };
/** The floor of the open deck. */
export const DECK = 18;
const AROUND = 34;
/** Chest high: to lean on, and to look over. */
const PARAPET = 4;

const p = new Plan();

// ── Ground, street and what is all around ──────────────────────────────────
p.box("Ground", "concrete", [-100, 100], [-160, 0], [-2, 0]);
p.box("Street", "asphalt", [-98, 98], [-26, -2], [0, 0.1]);
p.box("Floor", "asphalt", [-78, 78], [-148, -30], [0, 0.1]);
p.wall("Houses", "x", -2, [-100, 100], AROUND);
p.wall("Houses", "z", -100, [-160, -2], AROUND);
p.wall("Houses", "z", 98, [-160, -2], AROUND);
p.wall("Houses", "x", -160, [-98, 98], AROUND);

// ── The walls: cars in on the left, people on the right ────────────────────
export const DRIVE_IN: Spot = { x: -30, z: -29 };
export const BACK_DOOR: Spot = { x: 71, z: -29 };
p.wall("Front", "x", -30, [-80, 80], DECK - 1, [
	{ from: -42, to: -18, height: 13 },
	{ from: 68, to: 74, height: 9 },
]);
p.wall("WestWall", "z", -80, [-150, -30], DECK - 1);
p.wall("EastWall", "z", 78, [-150, -30], DECK - 1);
p.wall("BackWall", "x", -150, [-78, 78], DECK - 1);
/** Nobody gets round the house. */
p.box("SideStop", "brick", [-98, -80], [-32, -30], [0, AROUND]);
p.box("SideStop", "brick", [80, 98], [-32, -30], [0, AROUND]);

// ── Ways up ────────────────────────────────────────────────────────────────
const RAMP_RUN = 4.5;
/** The ramp climbs to the north along the west wall. */
export const RAMP: Rect = { x0: -78, x1: -62, z0: -44 - DECK * RAMP_RUN, z1: -44 };
p.stairs("Ramp", [RAMP.x0, RAMP.x1], RAMP.z1, "z", -1, [0, DECK], "concrete", true, RAMP_RUN);
export const STAIRWELL: Rect = { x0: 68, x1: 78, z0: -71, z1: -44 };
p.stairs("BackStairs", [STAIRWELL.x0, STAIRWELL.x1], STAIRWELL.z1, "z", -1, [0, DECK]);
// Nobody steps off the side of them.
for (let i = 0; i < 9; i++) {
	const z = STAIRWELL.z1 - i * 3;
	p.box("StairRail", "metal", [STAIRWELL.x0 - 0.2, STAIRWELL.x0 + 0.2], [z - 3, z], [i * 2, i * 2 + 5.4], {
		clear: true,
	});
}
/** The car lift, and the hole it goes through. */
export const LIFT: Rect = { x0: -12, x1: 12, z0: -112, z1: -96 };
export const LIFT_MIDDLE: Spot = { x: 0, z: -104 };
for (const x of [LIFT.x0 - 1, LIFT.x1]) {
	for (const z of [LIFT.z0 - 1, LIFT.z1]) p.box("LiftPost", "metal", [x, x + 1], [z, z + 1], [0, DECK + 9]);
}
/** The light well, over the middle of the ground floor. */
export const WELL: Rect = { x0: 26, x1: 46, z0: -106, z1: -78 };

// ── The deck, in strips around its four holes ──────────────────────────────
function deck(x: readonly [number, number], z: readonly [number, number]): void {
	p.deck("Deck", x, z, DECK, "concrete");
}
deck([-80, 80], [-44, -30]);
deck([RAMP.x1, STAIRWELL.x0], [-71, -44]);
deck([RAMP.x1, 80], [-78, -71]);
deck([RAMP.x1, WELL.x0], [LIFT.z1, -78]);
deck([WELL.x1, 80], [WELL.z0, -78]);
deck([RAMP.x1, LIFT.x0], [LIFT.z0, LIFT.z1]);
deck([LIFT.x1, WELL.x0], [WELL.z0, LIFT.z1]);
deck([LIFT.x1, 80], [LIFT.z0, WELL.z0]);
deck([RAMP.x1, 80], [RAMP.z0, LIFT.z0]);
deck([-80, 80], [-150, RAMP.z0]);
deck([78, 80], [-71, -44]);
deck([-80, RAMP.x0], [RAMP.z0, RAMP.z1]);
const RIM = { look: "brick", from: DECK } as const;
p.wall("Parapet", "x", -32, [-80, 80], PARAPET, [], RIM);
p.wall("Parapet", "x", -150, [-80, 80], PARAPET, [], RIM);
p.wall("Parapet", "z", -80, [-148, -32], PARAPET, [], RIM);
p.wall("Parapet", "z", 78, [-148, -32], PARAPET, [], RIM);
p.rail("RampRail", "z", RAMP.x1, [RAMP.z0, RAMP.z1], DECK);
p.rail("RampRail", "x", RAMP.z1, [RAMP.x0, RAMP.x1], DECK);
p.rail("StairRail", "z", STAIRWELL.x0, [STAIRWELL.z0, STAIRWELL.z1], DECK);
p.rail("StairRail", "x", STAIRWELL.z1, [STAIRWELL.x0, STAIRWELL.x1], DECK);
p.rail("WellRail", "x", WELL.z0, [WELL.x0, WELL.x1], DECK);
p.rail("WellRail", "x", WELL.z1, [WELL.x0, WELL.x1], DECK);
p.rail("WellRail", "z", WELL.x0, [WELL.z0, WELL.z1], DECK);
p.rail("WellRail", "z", WELL.x1, [WELL.z0, WELL.z1], DECK);

// ── What stands about below ────────────────────────────────────────────────
for (const x of [-50, -22, 20, 50]) {
	for (const z of [-60, -90, -124])
		p.box("Column", "concrete", [x - 1.5, x + 1.5], [z - 1.5, z + 1.5], [0, DECK - 1]);
}
/** Parked cars, nose to the wall or back to back. Long side along x. */
export const PARKED: ReadonlyArray<{ readonly at: High; readonly turn: 0 | 90 }> = [
	{ at: { x: -40, z: -68 }, turn: 90 },
	{ at: { x: -40, z: -80 }, turn: 90 },
	{ at: { x: -40, z: -112 }, turn: 90 },
	{ at: { x: 4, z: -58 }, turn: 90 },
	{ at: { x: 4, z: -70 }, turn: 90 },
	{ at: { x: 34, z: -60 }, turn: 90 },
	{ at: { x: 60, z: -98 }, turn: 90 },
	{ at: { x: 60, z: -112 }, turn: 90 },
	{ at: { x: 36, z: -138 }, turn: 0 },
	{ at: { x: 50, z: -138 }, turn: 0 },
	{ at: { x: -34, z: -140 }, turn: 0 },
	{ at: { x: -42, y: DECK, z: -54 }, turn: 0 },
	{ at: { x: -28, y: DECK, z: -54 }, turn: 0 },
	{ at: { x: 52, y: DECK, z: -58 }, turn: 90 },
	{ at: { x: 62, y: DECK, z: -96 }, turn: 90 },
	{ at: { x: -44, y: DECK, z: -96 }, turn: 90 },
	{ at: { x: 40, y: DECK, z: -138 }, turn: 0 },
];
for (const { at, turn } of PARKED) {
	const [x, z] = turn === 90 ? [6.2, 3] : [3, 6.2];
	const y = at.y ?? 0;
	p.box("Parked", "car", [at.x - x, at.x + x], [at.z - z, at.z + z], [y, y + 5], { unseen: true });
}
p.box("Booth", "garage", [-14, -6], [-44, -36], [0, 10]);
p.box("WorkBench", "garage", [-4, 14], [-148, -144], [0, 3.6]);
// Up to the parapet, for the same reason as the cart below.
p.box("SignFoot", "metal", [-14, 14], [-36, -32], [DECK, DECK + 7]);
for (const x of [-50, 30]) p.box("LampPost", "metal", [x - 0.7, x + 0.7], [-20.7, -19.3], [0, 15]);
for (const x of [-30, 34]) p.box("DeckLamp", "metal", [x - 1, x + 1], [-34, -32], [DECK, DECK + 16]);
p.box("BarrierPost", "metal", [-17.9, -16.4], [-32.2, -30.6], [0, 4.4]);
p.box("TyreStack", "metal", [70.6, 76.8], [-147.4, -144.4], [0, 4.2]);
// Right against the wall. With a gap behind it, the engine sends people through where nobody fits.
p.box("Cart", "metal", [62.2, 66.8], [-33, -30], [0, 3.9]);
p.box("LiftHouse", "garage", [-10, 10], [-126, -119], [DECK, DECK + 9]);
p.box("OwnCar", "car", [56, 74], [-17, -10], [0, 5], { unseen: true });

export const GARAGE: Place = { name: "Crown Garage", bounds: BOUNDS, solids: p.solids, slopes: p.slopes };

// ── What happens where ─────────────────────────────────────────────────────
export const START: Spot = { x: 44, z: -14 };
export const TOWARDS: Spot = { x: -0.7, z: -0.7 };
/** Behind your own car. */
export const TRUNK: Spot = { x: 51, z: -14 };
/** Two marks of chalk under the neon crown, a few steps apart. */
export const OUR_MARK: High = { x: 6, y: DECK, z: -52 };
export const HIS_MARK: High = { x: -8, y: DECK, z: -52 };
/** Where Nico waits, and where his car is. */
export const NICO_CAR: High = { x: -10, y: DECK, z: -84 };
/** The switch for the crown, and the one for the lift. */
export const CROWN_SWITCH: High = { x: 18, y: DECK, z: -36 };
export const LIFT_SWITCH_UP: High = { x: 15.5, y: DECK, z: -94 };
export const LIFT_SWITCH_DOWN: High = { x: 15.5, z: -94 };
/** Under the light well. Whatever is dropped lands here. */
export const WELL_LANDS: Spot = { x: 36, z: -92 };
export const WELL_EDGE: High = { x: 36, y: DECK, z: -75.5 };

/** Everywhere somebody has to get to, for the test that they can. */
export const PLACES_TO_BE: Record<string, High> = {
	trunk: TRUNK,
	"drive-in": { x: -30, z: -38 },
	"back door": { x: 71, z: -38 },
	"ground floor": { x: -20, z: -104 },
	well: WELL_LANDS,
	"lift below": LIFT_SWITCH_DOWN,
	"our mark": OUR_MARK,
	"his mark": HIS_MARK,
	"crown switch": CROWN_SWITCH,
	"lift above": LIFT_SWITCH_UP,
	"edge of the well": WELL_EDGE,
	"back of the deck": { x: -50, y: DECK, z: -138 },
};

/** Solid, but seen through once the finished models stand. */
export const SEEN_THROUGH: ReadonlySet<string> = new Set(["SignFoot", "Cart", "TyreStack", "BarrierPost", "WorkBench"]);
