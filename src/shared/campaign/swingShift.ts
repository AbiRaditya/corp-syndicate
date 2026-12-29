/**
 * Swing Shift: a platform hangs from a crane like a swing. Push it as it comes
 * through the middle and it goes higher. High enough, it reaches the two tool
 * carts that got stuck on either side.
 */

import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Blocks } from "shared/jobs/freightLayout";

export const CRANE_HALL: Rect = { x0: -52, x1: 52, z0: -80, z1: 0 };
export const SWING_START: Spot = { x: 8, z: -14 };
export const CONSOLE: Spot = { x: 0, z: -22 };
export const SWING_Z = -50;
/** Lowest point of the platform, over the repair track. */
export const HANG = 7;
export const REPAIR: Spot = { x: 0, z: SWING_Z };

export const SMALLEST = 7;
const BIGGEST = 34;
const PUSH = 7;
const SPOILED = 4;
/** Share of its reach that counts as the middle. */
const MIDDLE = 0.45;
/** Seconds from one side to the other, however far that is. */
export const LEG_SECONDS = 2.1;
/** Close enough for a cart to roll on. */
export const CATCH_REACH = 5;
const SET_DOWN_REACH = 6;

export interface ToolCart {
	readonly x: number;
	done: boolean;
}

export class SwingCrane {
	/** How far it goes to either side, from the next leg on. */
	public reach = SMALLEST;
	public readonly carts: ReadonlyArray<ToolCart> = [
		{ x: -23, done: false },
		{ x: 29, done: false },
	];
	/** The cart that is on it now. */
	public holding: ToolCart | undefined;
	public misses = 0;

	public canReach(cart: ToolCart): boolean {
		return this.reach >= math.abs(cart.x) - CATCH_REACH * 0.6;
	}

	/** Returns whether it was a good push. */
	public push(x: number): boolean {
		if (this.holding !== undefined) return false;
		const good = math.abs(x) <= this.reach * MIDDLE;
		this.reach = math.clamp(this.reach + (good ? PUSH : -SPOILED), SMALLEST, BIGGEST);
		return good;
	}

	/** Which cart it could take where it hangs now. */
	public within(x: number): ToolCart | undefined {
		if (this.holding !== undefined) return undefined;
		return this.carts.find((cart) => !cart.done && math.abs(cart.x - x) <= CATCH_REACH);
	}

	public catch(x: number): boolean {
		const cart = this.within(x);
		if (cart === undefined) {
			this.misses += 1;
			return false;
		}
		this.holding = cart;
		// With the weight on, it swings itself out.
		this.reach = SMALLEST + 3;
		return true;
	}

	public setDown(x: number): boolean {
		if (this.holding === undefined || math.abs(x) > SET_DOWN_REACH) return false;
		this.holding.done = true;
		this.holding = undefined;
		this.reach = SMALLEST;
		return true;
	}

	public isDone(): boolean {
		return this.carts.every((cart) => cart.done);
	}
}

/** One leg of the swing, from this side to that, on the arc it hangs in. */
export function legOf(from: number, to: number): ReadonlyArray<Vector3> {
	const out = new Array<Vector3>();
	const parts = 8;
	for (let i = 0; i <= parts; i++) {
		// Slow at the ends and quick through the middle.
		const share = (1 - math.cos((i / parts) * math.pi)) / 2;
		const x = from + (to - from) * share;
		out.push(new Vector3(x, HANG + (x * x) / 130, SWING_Z));
	}
	return out;
}

const hall = new Blocks();
hall.add("HallFloor", "concrete", [CRANE_HALL.x0, CRANE_HALL.x1], [CRANE_HALL.z0, CRANE_HALL.z1], [-2, 0]);
hall.add("HallWall", "brick", [CRANE_HALL.x0, CRANE_HALL.x0 + 2], [CRANE_HALL.z0, CRANE_HALL.z1], [0, 32]);
hall.add("HallWall", "brick", [CRANE_HALL.x1 - 2, CRANE_HALL.x1], [CRANE_HALL.z0, CRANE_HALL.z1], [0, 32]);
hall.add("HallWall", "brick", [CRANE_HALL.x0, CRANE_HALL.x1], [CRANE_HALL.z0, CRANE_HALL.z0 + 2], [0, 32]);
hall.add("HallWall", "brick", [CRANE_HALL.x0, CRANE_HALL.x1], [CRANE_HALL.z1 - 2, CRANE_HALL.z1], [0, 32]);
hall.add("PitRail", "metal", [CRANE_HALL.x0 + 2, CRANE_HALL.x1 - 2], [-31, -30], [0, 4]);
/** The two ledges the carts are stuck on. */
hall.add("StuckLedge", "stripe", [-32, -26], [SWING_Z - 5, SWING_Z + 5], [0, 9]);
hall.add("StuckLedge", "stripe", [32, 38], [SWING_Z - 5, SWING_Z + 5], [0, 11]);
hall.add("RepairTrack", "metal", [-5, 5], [-78, -40], [0, 1]);
export const HALL_BLOCKS: ReadonlyArray<Block> = hall.all;
