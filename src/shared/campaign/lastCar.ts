/**
 * Last Car Out: a car without an engine rolls down the workshop with the Boss
 * at the wheel. Turn it at the turntable, let the brake go, and steer and brake
 * it past the shutters.
 */

import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Blocks } from "shared/jobs/freightLayout";

export const SHOP: Rect = { x0: -40, x1: 40, z0: -100, z1: 6 };
export type Heading = "left" | "ahead" | "right";
const HEADINGS: ReadonlyArray<Heading> = ["left", "ahead", "right"];

export const CAR_START: Spot = { x: 0, z: -88 };
export const TABLE: Spot = { x: 0, z: -68 };
export const BAYS: Record<Exclude<Heading, "ahead">, Spot> = { left: { x: -28, z: -68 }, right: { x: 28, z: -68 } };
/** Where Rosa works the plate and the winch. */
export const LEVERS: Spot = { x: 11, z: -76 };
export const LANES: ReadonlyArray<number> = [-7, 7];
/** Rails keep the car between the shutters from here on. */
export const RAILS_Z = -44;
/** Two rows of shutters, and the line behind them. */
export const ROWS: ReadonlyArray<number> = [-30, -14];
export const EXIT_Z = 2;
export const SHOP_START: Spot = { x: 10, z: -92 };

/** Studs a second it gains by itself, and the most it rolls. */
export const PULLS = 7;
export const ROLL_TOP = 15;
export const WINCH_SPEED = 16;
/** A shutter waits for a car whose middle is this close. */
export const UNDER = 7.5;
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

export type Where = "top" | "plate" | "bay" | "ramp" | "out";

const WAYS: Record<Heading, Spot> = { left: { x: -1, z: 0 }, ahead: { x: 0, z: 1 }, right: { x: 1, z: 0 } };

/** Where the car is, and what can be done about it. */
export class LastCar {
	public where: Where = "top";
	public heading: Heading = "ahead";
	/** Times it had to be winched back, for the report. */
	public winched = 0;

	/** The plate swings round as soon as there is weight on it. */
	constructor(private readonly swings: Exclude<Heading, "ahead">) {}

	/** The way its nose points, and the way the floor falls. */
	public way(): Spot {
		return WAYS[this.heading];
	}

	/** Has it just reached the plate, a bay or the street? */
	public passes({ x, z }: Spot): Where | undefined {
		if (this.where === "top" && z >= TABLE.z - 0.6) {
			this.where = "plate";
			this.heading = this.swings;
		} else if (this.where === "bay" && math.abs(x) >= BAYS.right.x - 0.6) {
			return "bay";
		} else if (this.where === "ramp" && z >= EXIT_Z) {
			this.where = "out";
		} else return undefined;
		return this.where;
	}

	/** One notch round. */
	public turn(): Heading | undefined {
		if (this.where !== "plate") return undefined;
		this.heading = HEADINGS[(HEADINGS.indexOf(this.heading) + 1) % HEADINGS.size()];
		return this.heading;
	}

	/** The brake has been let go on the plate. */
	public leaves(): void {
		if (this.where === "plate") this.where = this.heading === "ahead" ? "ramp" : "bay";
	}

	/** Back onto the plate, pointing the way it left. */
	public winch(): boolean {
		if (this.where !== "bay" && this.where !== "ramp") return false;
		this.where = "plate";
		this.winched += 1;
		return true;
	}
}

/** Whether a car here keeps this shutter from coming down. */
export function isUnder(row: number, lane: number, { x, z }: Spot): boolean {
	return math.abs(z - ROWS[row]) < UNDER && math.abs(x - LANES[lane]) < 8.5;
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
// Low rails keep the car between the shutters.
for (const x of [-16, 15]) shop.add("ShopRail", "stripe", [x, x + 1], [RAILS_Z, SHOP.z1 - 2], [0, 2.6]);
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
