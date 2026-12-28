/** Payroll Run, "Ride the line": where the overhead belt runs and where it lets the case down. */

import { Post, Spot } from "shared/world/districtLayout";

/** Over the walls, in plain sight from the street. */
export const BELT_HEIGHT = 21;
const LANDING = 2.4;

export type Ending = "dock" | "yard" | "bin";

export const BELT_START = new Vector3(58, BELT_HEIGHT, -121);
/** Where the switch decides. */
export const BELT_FORK = new Vector3(58, BELT_HEIGHT, -84);

/** Out on the street by the car, behind the containers, or in the bin nobody chose. */
export const LANDINGS: Record<Ending, Spot> = {
	dock: { x: 58, z: -34 },
	yard: { x: -30, z: -69 },
	bin: { x: 80, z: -68 },
};
/** Where each branch leaves its height. */
const DROPS: Record<Ending, Spot> = {
	dock: { x: 58, z: -46 },
	yard: { x: -30, z: -84 },
	bin: { x: 80, z: -84 },
};

export function branch(ending: Ending): ReadonlyArray<Vector3> {
	const drop = DROPS[ending];
	const landing = LANDINGS[ending];
	return [BELT_FORK, new Vector3(drop.x, BELT_HEIGHT, drop.z), new Vector3(landing.x, LANDING, landing.z)];
}

/** Slow enough to choose, then quick, so nobody stands about waiting for it. */
export const BELT_SPEED = 7;
export const BRANCH_SPEED = 10;
/** Long enough to look up and see it coming. */
export const HEAD_START = 5;

/** On the street, between the crew and the wall. */
export const SWITCHES: Record<"dock" | "yard", Spot> = {
	dock: { x: 62, z: -24 },
	yard: { x: 50, z: -38 },
};

/** Both watch the yard. Neither can see behind the containers. */
export const LINE_SENTRIES: ReadonlyArray<Post> = [
	{ x: 42, y: 0, z: -56 },
	{ x: 60, y: 0, z: -98 },
];
export const LATE_SENTRY: Post = { x: 58, y: 0, z: -140 };

/** A freight cart rolls to and fro inside the gate. Walk beside it and nobody sees you. */
export const CART_SIZE = new Vector3(18, 7, 5);
export const CART_ROUTE: readonly [Spot, Spot] = [
	{ x: -46, z: -54 },
	{ x: 20, z: -54 },
];
export const CART_SPEED = 6;
