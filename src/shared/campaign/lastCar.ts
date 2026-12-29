/**
 * Last Car Out: a car without an engine rolls down the workshop. Turn it at
 * the turntable, let go, and steer it through whichever shutter is open.
 */

import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Blocks } from "shared/jobs/freightLayout";

export const SHOP: Rect = { x0: -40, x1: 40, z0: -100, z1: 6 };
export type Heading = "left" | "ahead" | "right";
const HEADINGS: ReadonlyArray<Heading> = ["left", "ahead", "right"];

export const CAR_START: Spot = { x: 0, z: -88 };
export const TABLE: Spot = { x: 0, z: -68 };
export const BAYS: Record<Exclude<Heading, "ahead">, Spot> = { left: { x: -28, z: -68 }, right: { x: 28, z: -68 } };
/** Where the winch for each bay is worked. */
export const WINCHES: Record<Exclude<Heading, "ahead">, Spot> = { left: { x: -20, z: -60 }, right: { x: 20, z: -60 } };
export const TABLE_LEVER: Spot = { x: 9, z: -76 };
export const BRAKE: Spot = { x: 6, z: -88 };
/** Beside the ramp, for a car that ran into a shutter. */
export const RAMP_WINCH: Spot = { x: 14, z: -56 };
export const LANES: ReadonlyArray<number> = [-7, 7];
export const RAMP_TOP: Spot = { x: 0, z: -56 };
export const FIRST_LANE_Z = -46;
/** Two rows of shutters, and the line behind them. */
export const ROWS: ReadonlyArray<number> = [-30, -14];
export const EXIT_Z = 2;
export const SHOP_START: Spot = { x: 10, z: -92 };

export const CAR_SPEED = 6.5;
export const WINCH_SPEED = 14;
/** How far along the car goes while it changes lanes. */
export const DRIFT = 5;
/** Each shutter stays up this long before the other one opens. */
export const SHUTTER_SECONDS = 5;
export const WARNING_SECONDS = 1.6;

/** Which lane is open in a row now. The second row is half a turn behind the first. */
export function openLane(row: number, seconds: number, first: number): number {
	return (math.floor((seconds + row * SHUTTER_SECONDS * 0.5) / SHUTTER_SECONDS) + first) % 2;
}

/** It is about to change over. */
export function closesSoon(row: number, seconds: number): boolean {
	const into = (seconds + row * SHUTTER_SECONDS * 0.5) % SHUTTER_SECONDS;
	return into > SHUTTER_SECONDS - WARNING_SECONDS;
}

export type Where = "top" | "table" | "bay" | "ramp" | "shutter" | "out";

/** Where the car stands, and what can be done about it. */
export class LastCar {
	public where: Where = "top";
	public heading: Heading;
	public lane = 0;
	/** On its way somewhere. Nobody can turn it now. */
	public rolling = false;
	/** Shutters it has run into, for the report. */
	public bumps = 0;

	constructor(first: Heading) {
		this.heading = first;
	}

	/** One notch round. */
	public turn(): Heading | undefined {
		if (this.where !== "table" || this.rolling) return undefined;
		this.heading = HEADINGS[(HEADINGS.indexOf(this.heading) + 1) % HEADINGS.size()];
		return this.heading;
	}

	/** Off the brake. */
	public release(): boolean {
		if (this.rolling || (this.where !== "top" && this.where !== "table")) return false;
		this.rolling = true;
		if (this.where === "table") this.where = this.heading === "ahead" ? "ramp" : "bay";
		else this.where = "table";
		return true;
	}

	public stopped(): void {
		this.rolling = false;
	}

	/** Back to the turntable, from anywhere it got stuck. */
	public winch(): boolean {
		if (this.rolling || (this.where !== "bay" && this.where !== "shutter")) return false;
		this.where = "table";
		this.rolling = true;
		return true;
	}

	public steer(): number | undefined {
		if (this.where !== "ramp" || !this.rolling) return undefined;
		this.lane = 1 - this.lane;
		return this.lane;
	}

	/** At a row of shutters. Returns whether it goes through. */
	public meets(open: number): boolean {
		if (this.lane === open) return true;
		this.where = "shutter";
		this.rolling = false;
		this.bumps += 1;
		return false;
	}

	public crosses(): void {
		this.where = "out";
		this.rolling = false;
	}
}

// ── The workshop ───────────────────────────────────────────────────────────

const shop = new Blocks();
shop.add("ShopFloor", "concrete", [SHOP.x0, SHOP.x1], [SHOP.z0, SHOP.z1 + 24], [-2, 0]);
shop.add("ShopWall", "brick", [SHOP.x0 - 2, SHOP.x0], [SHOP.z0, SHOP.z1 + 24], [0, 18]);
shop.add("ShopWall", "brick", [SHOP.x1, SHOP.x1 + 2], [SHOP.z0, SHOP.z1 + 24], [0, 18]);
shop.add("ShopWall", "brick", [SHOP.x0 - 2, SHOP.x1 + 2], [SHOP.z0 - 2, SHOP.z0], [0, 18]);
shop.add("ShopFront", "brick", [SHOP.x0 - 2, -14], [SHOP.z1 - 2, SHOP.z1], [0, 18]);
shop.add("ShopFront", "brick", [14, SHOP.x1 + 2], [SHOP.z1 - 2, SHOP.z1], [0, 18]);
shop.add("ShopFrontTop", "brick", [-14, 14], [SHOP.z1 - 2, SHOP.z1], [13, 18]);
shop.add("StreetEnd", "brick", [SHOP.x0, SHOP.x1], [SHOP.z1 + 22, SHOP.z1 + 24], [0, 12]);
// Low walls that keep the car in its lane, and leave room to run beside it.
for (const z of ROWS) {
	shop.add("ShutterPost", "stripe", [-1, 1], [z - 1, z + 1], [0, 12]);
	shop.add("ShutterPost", "stripe", [-15, -13], [z - 1, z + 1], [0, 12]);
	shop.add("ShutterPost", "stripe", [13, 15], [z - 1, z + 1], [0, 12]);
}
for (const x of [-40, 34]) shop.add("ToolBench", "garage", [x, x + 6], [-94, -84], [0, 3.4]);
export const SHOP_BLOCKS: ReadonlyArray<Block> = shop.all;
/** A closed shutter in one lane of one row. */
export function shutterBlock(row: number, lane: number): Block {
	const x = LANES[lane];
	return {
		name: "LaneShutter",
		look: "metal",
		x0: x - 6,
		x1: x + 6,
		y0: 0,
		y1: 11,
		z0: ROWS[row] - 0.5,
		z1: ROWS[row] + 0.5,
	};
}
