/**
 * Last Pickup at the works. "One more case" goes in for them: the first case
 * is just inside the vault, and the second lies deeper, in plain sight beside
 * the man who guards it. "The long way home" starts in the vault, and is only
 * about how to get out.
 */

import { rounded } from "shared/jobs/roads";
import { Block, Post, Spot } from "shared/world/districtLayout";
import { FACTORY_CAR } from "shared/world/factoryLayout";

// ── One more case ──────────────────────────────────────────────────────────
export const NEAR_CASE: Spot = { x: 31, z: -196 };
export const DEEP_CASE: Spot = { x: 52, z: -212 };
/** Beside the second case, and too far from the first one to come running for it. */
export const DEEP_GUARD: Post = { x: 56.5, y: 0, z: -213 };
/** Up and down behind the furnaces, past the vault door. */
export const VAULT_PATROL: { readonly from: Post; readonly to: Spot } = {
	from: { x: -4, y: 0, z: -178 },
	to: { x: 56, z: -180 },
};
/** Where a case is taken out again, beside the car wherever it stands. */
export function takeOutSpot(car: Spot): Spot {
	return { x: car.x + (car === FACTORY_CAR ? 11 : -11), z: car.z + 2 };
}

// ── The long way home ──────────────────────────────────────────────────────
export type Bay = "near" | "far";
export const BAYS: ReadonlyArray<Bay> = ["near", "far"];
export const WAY_START: Spot = { x: 22, z: -203 };
export const WAY_FACING: Spot = { x: -0.5, z: 0.87 };
export const WAY_CASES: readonly [Spot, Spot] = [
	{ x: 34, z: -198 },
	{ x: 52, z: -212 },
];
/** A quiet corner of the vault, for giving up before the car is on its way. */
export const VAULT_CORNER: Spot = { x: 55, z: -196 };

/** Beside the way out that leads to each bay. */
export const PANELS: Record<Bay, { readonly at: Spot; readonly from: Spot }> = {
	near: { at: { x: 16.5, z: -191 }, from: { x: 17, z: -195 } },
	far: { at: { x: 1, z: -196 }, from: { x: 5, z: -196 } },
};
export const PANEL_REACH = 6;

/** Where the car is loaded, and where its middle stops. */
export const LOADING: Record<Bay, Spot> = { near: { x: 58, z: -120 }, far: { x: -79.5, z: -114 } };
export const PARKED: Record<Bay, Spot> = { near: { x: 58, z: -112 }, far: { x: -72, z: -112 } };
export const OUT: Record<Bay, Spot> = { near: { x: 45.5, z: -114 }, far: { x: -79.5, z: -102 } };
export const CAR_WAITS: Spot = { x: 16, z: -20 };
const IN: Record<Bay, ReadonlyArray<Spot>> = {
	near: [{ x: 0, z: -20 }, { x: 0, z: -55 }, { x: 42, z: -55 }, { x: 42, z: -112 }, PARKED.near],
	far: [{ x: -78, z: -20 }, { x: -78, z: -60 }, { x: -72, z: -90 }, PARKED.far],
};
/** From the street, or from the other bay back through the street. */
export function carRoute(from: Bay | undefined, to: Bay): ReadonlyArray<Spot> {
	if (from === undefined) return rounded([CAR_WAITS, ...IN[to]], 7);
	const back = IN[from].map((_, i) => IN[from][IN[from].size() - 1 - i]);
	return rounded([...back, ...IN[to]], 7);
}
export const CAR_SPEED = 28;

const DOOR = 14;
export const SHUTTERS: Record<Bay, Block> = {
	near: { name: "BayShutter", look: "metal", x0: 50, x1: 66, y0: 0, y1: DOOR, z0: -124, z1: -122 },
	far: { name: "BayShutter", look: "metal", x0: -86, x1: -70, y0: 0, y1: DOOR, z0: -46, z1: -44 },
};
/** Something to duck behind on the long way round. */
export const COVER: ReadonlyArray<Block> = [
	{ name: "LaneCrates", look: "metal", x0: -28, x1: -20, y0: 0, y1: 6, z0: -206, z1: -198 },
	{ name: "LaneCrates", look: "garage", x0: -88, x1: -82, y0: 0, y1: 6, z0: -160, z1: -150 },
];

interface Walk {
	readonly from: Post;
	readonly to: Spot;
}
/** In the yard. They only come in once the near bay is open. The last one stays home on an easy night. */
export const YARD_CREW: ReadonlyArray<Walk> = [
	{ from: { x: 40, y: 0, z: -106 }, to: { x: 40, z: -56 } },
	{ from: { x: -14, y: 0, z: -106 }, to: { x: -14, z: -56 } },
	{ from: { x: 78, y: 0, z: -90 }, to: { x: 78, z: -56 } },
];
/** The only one on the long way, with crates and coal to keep out of his sight. */
export const NIGHT_MAN: Walk = { from: { x: -76, y: 0, z: -140 }, to: { x: -76, z: -186 } };
