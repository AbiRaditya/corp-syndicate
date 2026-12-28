/**
 * Short Weight: Rosa's corner of the freight yard, as plain data in studs. You
 * come in at the south, by your car. Containers close off both sides and a long
 * shed the far end, and one gantry crane stands over all of it. Each version
 * puts its own machine in the middle.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";

type Span = readonly [number, number];

export const FREIGHT_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };
/** The open ground inside the walls. */
export const YARD: Rect = { x0: -66, x1: 66, z0: -122, z1: -4 };

export class Blocks {
	public readonly all = new Array<Block>();
	public add(name: string, look: Look, x: Span, z: Span, y: Span): Block {
		const block = { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
		this.all.push(block);
		return block;
	}
}

const yard = new Blocks();
yard.add("Ground", "concrete", [-90, 90], [-220, 0], [-2, 0]);
yard.add("Yard", "asphalt", [YARD.x0, YARD.x1], [YARD.z0, YARD.z1], [0, 0.1]);

// ── All round: nobody can jump this high, not even off a crate ─────────────
yard.add("GateWall", "brick", [-90, 90], [-4, 0], [0, 18]);
yard.add("Shed", "brick", [-66, 66], [-136, -122], [0, 24]);
/** One container is 8.5 high. Two or three make a wall. */
export const CONTAINER = 8.5;
export interface Stack {
	readonly side: 1 | -1;
	readonly z: Span;
	readonly high: number;
}
export const STACKS: ReadonlyArray<Stack> = [
	{ side: -1, z: [-136, -100], high: 3 },
	{ side: -1, z: [-100, -68], high: 2 },
	{ side: -1, z: [-68, -36], high: 3 },
	{ side: -1, z: [-36, -4], high: 2 },
	{ side: 1, z: [-136, -100], high: 2 },
	{ side: 1, z: [-100, -68], high: 3 },
	{ side: 1, z: [-68, -36], high: 2 },
	{ side: 1, z: [-36, -4], high: 3 },
];
STACKS.forEach(({ side, z, high }, index) => {
	for (let level = 0; level < high; level++) {
		const name = `Container${(index + level * 2) % 4}`;
		yard.add(name, "metal", side === 1 ? [66, 90] : [-90, -66], z, [level * CONTAINER, (level + 1) * CONTAINER]);
	}
});

// ── The crane over everything ──────────────────────────────────────────────
export const GIRDER_Y = 32;
export const CRANE_Z = -84;
for (const x of [
	[-66, -62],
	[62, 66],
] as ReadonlyArray<Span>) {
	for (const z of [
		[-98, -94],
		[-74, -70],
	] as ReadonlyArray<Span>) {
		yard.add("CraneLeg", "metal", x, z, [0, GIRDER_Y]);
	}
}

/** The Boss's own car, drawn by hand, tail against the wall. */
export const FREIGHT_CAR: Block = yard.add("OwnCar", "car", [-52, -44], [-22, -4], [0, 5.6]);

export const FREIGHT_BLOCKS: ReadonlyArray<Block> = yard.all;
export const FREIGHT_UNSEEN: ReadonlyArray<string> = ["OwnCar", "SafetyRail"];

// ── Where people stand ─────────────────────────────────────────────────────
export const FREIGHT_START: Spot = { x: -4, z: -42 };
export const FREIGHT_FACING: Spot = { x: 0, z: -1 };
/** Beside the car, for giving up. Far from every machine. */
export const FREIGHT_GIVE_UP: Spot = { x: -40, z: -13 };

// ── The crane test ─────────────────────────────────────────────────────────
export type Side = "left" | "right";
export const SIDES: ReadonlyArray<Side> = ["left", "right"];
/** Where each load stands. */
export const STAND_X: Record<Side, number> = { left: -42, right: -16 };
/** What catches a load that was let go too early or too late. */
export const DECK: Span = [0, 60];
export const PAD_X = 42;
/** Let go with the middle of the load within this of the middle of the pad and it slides into place. */
export const PAD_SNAP = 9;
/** How far the crane runs with a load: past the pad, and back over the end of the deck. */
export const SWING_FAR = 56;
export const SWING_NEAR = 24;
/** Where the pad's rollers take a load that is not short. */
export const CHECKED_Z = -108;
export const LEVERS: Record<Side | "pad", Spot> = {
	left: { x: -22, z: -57 },
	right: { x: -4, z: -57 },
	pad: { x: 14, z: -57 },
};
export const LEVER_REACH = 7;
/** Beside the pad lever, where the slip comes out. */
export const SLIP_EXIT: Spot = { x: 18, z: -55 };

const crane = new Blocks();
crane.add("SafetyRail", "metal", [-66, 66], [-70, -69], [0, 12]);
crane.add("SlipDesk", "metal", [20, 27], [-63, -58], [0, 3.4]);
for (const x of [-34, -16, 2, 46]) crane.add("ConsolePost", "metal", [x - 0.5, x + 0.5], [-69, -68], [0, 5]);
export const CRANE_BLOCKS: ReadonlyArray<Block> = [...FREIGHT_BLOCKS, ...crane.all];
