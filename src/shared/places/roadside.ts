/** A quiet bit of street at night, where a family stands by its car and decides where to go next. */

import { Place, Plan } from "shared/places/place";
import { Sketch } from "shared/world/dressingLayout";
import { Rect, Spot } from "shared/world/districtLayout";

const BOUNDS: Rect = { x0: -60, x1: 60, z0: -22, z1: 22 };
/** The middle of the car, which stands along the curb. */
export const CAR: Spot = { x: 7, z: -3 };
/** One after the other: a Boss first, and then whoever is with them. */
export const BESIDE_CAR: ReadonlyArray<Spot> = [
	{ x: -4, z: -7 },
	{ x: -9, z: -9 },
	{ x: 0, z: -10 },
	{ x: -13, z: -7 },
];

const plan = new Plan();
plan.box("Ground", "concrete", [BOUNDS.x0, BOUNDS.x1], [BOUNDS.z0, BOUNDS.z1], [-2, 0]);
plan.box("Road", "asphalt", [BOUNDS.x0, BOUNDS.x1], [-6, 14], [0, 0.1]);
plan.wall("Warehouse", "x", BOUNDS.z0, [BOUNDS.x0, BOUNDS.x1], 22);
plan.wall("YardWall", "x", BOUNDS.z1 - 2, [BOUNDS.x0, BOUNDS.x1], 12);
plan.wall("End", "z", BOUNDS.x0, [-20, 20], 18);
plan.wall("End", "z", BOUNDS.x1 - 2, [-20, 20], 18);
plan.box("CarSolid", "metal", [CAR.x - 6, CAR.x + 6], [CAR.z - 2.7, CAR.z + 2.7], [0, 5.6], { unseen: true });

export const ROADSIDE: Place = { name: "Roadside", bounds: BOUNDS, solids: plan.solids, slopes: plan.slopes };

const s = new Sketch();
for (let x = -52; x < 52; x += 18) s.put("RoadDash", "roadYellow", [x, x + 8], [3.7, 4.3], [0.1, 0.2]);
// Behind nobody: the camera looks from the wall towards the street.
s.post("LampPost", "iron", -18, -8, 0.5, [0, 15]);
s.put("LampHead", "litWarm", [-17.6, -14.8], [-8.9, -7.1], [14.5, 15], {
	light: { range: 46, brightness: 1.8, toward: "down" },
});

export const ROADSIDE_PIECES = s.pieces;
