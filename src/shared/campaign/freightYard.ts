/** The Freight Yard while Otis writes the manifests, on the district's own streets. */

import { ATTACK_START, Block, Spot, VAN_DROP } from "shared/world/districtLayout";

export const FREIGHT_START = ATTACK_START;
export const TRUCK = VAN_DROP;

export interface Dock {
	/** In front of it. */
	readonly at: Spot;
	/** Which of the two marked cases is inside. */
	readonly holds?: number;
	/** How high its number hangs. */
	readonly sign: number;
}
export const DOCKS: ReadonlyArray<Dock> = [
	{ at: { x: -79, z: -188.5 }, sign: 11.5 },
	{ at: { x: -27, z: -188.5 }, holds: 0, sign: 18 },
	{ at: { x: 27, z: -188.5 }, holds: 1, sign: 18 },
];
export const EMPTY_DOCK: Spot = DOCKS[0].at;
export const REAL_CASES: ReadonlyArray<Spot> = [
	{ x: -35, z: -205 },
	{ x: 35, z: -205 },
];
export const DOCK_POSTS: ReadonlyArray<Spot> = [
	{ x: -27, z: -186 },
	{ x: 27, z: -186 },
];
export const SENTRY_DOCKS: ReadonlyArray<Spot> = [
	{ x: -22, z: -191 },
	{ x: 22, z: -191 },
];
export const OTIS_ROUNDS: readonly [Spot, Spot] = [
	{ x: -40, z: -178 },
	{ x: 40, z: -178 },
];

// ── The train ──────────────────────────────────────────────────────────────

/** Old boxcars between the docks and the street. There is a way round at either end. */
const TRAIN_Z = [-163, -157] as const;
const CARS: ReadonlyArray<readonly [number, number]> = [
	[-49, -26],
	[-26, -3],
	[-3, 21],
	[21, 41],
	[41, 61],
];
/** Which car leaves its place for the trolley. */
const MIDDLE = 2;

export function trainFor(bridge: boolean): ReadonlyArray<Block> {
	return CARS.map(([x0, x1], i) => {
		const deck = bridge && i === MIDDLE;
		return {
			name: deck ? "TrolleyBridge" : "Boxcar",
			look: "metal",
			x0,
			x1,
			y0: 0,
			y1: deck ? 0.5 : 10,
			z0: TRAIN_Z[0],
			z1: TRAIN_Z[1],
		};
	});
}

// ── Looking around ─────────────────────────────────────────────────────────

export const YARD_START: Spot = { x: 0, z: -140 };
export const CHALKBOARD: Spot = { x: 14, z: -152 };
export const CATWALK: Spot = { x: 0, z: -188 };
export const HOOKS_FROM: Spot = { x: 0, z: -170 };
/** What is left of each label, and what the board says in full. */
export const LABELS: ReadonlyArray<{ readonly torn: string; readonly whole: string }> = [
	{ torn: "...LOCK SMITH", whole: "Lock Smith" },
	{ torn: "BELL ST...", whole: "Bell Street" },
	{ torn: "...EET CLINIC", whole: "Street Clinic" },
];

// ── The trolley ────────────────────────────────────────────────────────────

export const DEPOT: Spot = { x: 76, z: -178 };
export const SWITCHES: ReadonlyArray<Spot> = [
	{ x: 48, z: -178 },
	{ x: 12, z: -178 },
];
/** Beside the rails, where each switch is thrown. */
export const SWITCH_LEVERS: ReadonlyArray<Spot> = [
	{ x: 48, z: -171 },
	{ x: 16, z: -185 },
];
export type Siding = "wash" | "lamp" | "bridge";
export const SIDINGS: Record<Siding, Spot> = {
	wash: { x: 48, z: -167 },
	lamp: { x: -74, z: -181 },
	bridge: { x: 9, z: -160 },
};

/** Where the trolley ends up. Each switch either lets it pass or turns it off the line. */
export function sidingFor(turned: ReadonlyArray<boolean>): Siding {
	if (turned[0]) return "wash";
	return turned[1] ? "bridge" : "lamp";
}

export function railTo(siding: Siding): ReadonlyArray<Spot> {
	if (siding === "wash") return [DEPOT, SWITCHES[0], SIDINGS.wash];
	return [DEPOT, SWITCHES[0], SWITCHES[1], SIDINGS[siding]];
}
