/**
 * Payroll Run, "Wrong truck": the case leaves on a truck for one of three
 * docks. The board by the start says which stripe goes where.
 */

import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export type DockId = "loading bay" | "stores" | "side door";

export interface Stripe {
	readonly name: string;
	readonly color: readonly [number, number, number];
	/** For anyone who can't tell the colors apart. */
	readonly mark: string;
}

export const STRIPES: ReadonlyArray<Stripe> = [
	{ name: "RED", color: [206, 62, 58], mark: "7" },
	{ name: "BLUE", color: [78, 128, 216], mark: "4" },
	{ name: "YELLOW", color: [240, 196, 60], mark: "2" },
];

export const DOCK_ORDER: ReadonlyArray<DockId> = ["loading bay", "stores", "side door"];

interface Dock {
	/** Where the driver sets the case down. */
	readonly case: Spot;
	/** The truck's way there from the street. */
	readonly route: ReadonlyArray<Spot>;
}

/** Beside the gatehouse, facing the crew as they arrive. */
export const BOARD: Spot = { x: 28, z: -34 };
export const TRUCK_FROM: Spot = { x: 16, z: -14 };
/** Down the middle of the street, past gate 1. */
const GATE_1: ReadonlyArray<Spot> = [
	{ x: 0, z: -18 },
	{ x: 0, z: -56 },
];

export const DOCKS: Record<DockId, Dock> = {
	"loading bay": {
		case: { x: 52, z: -108 },
		route: [...GATE_1, { x: 20, z: -57.5 }, { x: 20, z: -100 }, { x: 42, z: -106 }],
	},
	stores: {
		case: { x: -50, z: -98 },
		route: [...GATE_1, { x: -14, z: -55 }, { x: -14, z: -100 }, { x: -40, z: -106 }],
	},
	"side door": {
		case: { x: -72, z: -146 },
		route: [
			{ x: -60, z: -18 },
			{ x: -78, z: -30 },
			{ x: -78, z: -140 },
		],
	},
};
/** Where it ends up if nobody was at the dock: back on the street, in plain sight. */
export const LAST_STOP: Spot = { x: -24, z: -24 };

/** Slower than a sprint by the short cuts, quicker than standing about. */
export const TRUCK_SPEED = 12;
export const LEAVES_AFTER = 5;
/** How long the case stands on the dock before they load it again. */
export const DOCK_SECONDS = 14;
export const TRUCK_SIZE = new Vector3(8, 9, 16);

export interface TruckPlan {
	/** Which stripe belongs to each dock, in DOCK_ORDER. */
	readonly board: ReadonlyArray<Stripe>;
	readonly dock: DockId;
	readonly stripe: Stripe;
}

export function planTruck(rng: Rng): TruckPlan {
	const left = [...STRIPES];
	const board = DOCK_ORDER.map(() => left.remove(rng.nextInteger(0, left.size() - 1))!);
	const index = rng.nextInteger(0, DOCK_ORDER.size() - 1);
	return { board, dock: DOCK_ORDER[index], stripe: board[index] };
}
