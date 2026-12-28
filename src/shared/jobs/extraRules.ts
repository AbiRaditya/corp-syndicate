/**
 * Paid in Full, "Extra edition": push the newspaper cart down Paper Row and
 * throw a bundle through two open shop windows, before Bell Street's man gets
 * there and winds the shutters down. A shutter that is down still has a flap
 * under the awning beside it.
 */

import { Rng } from "shared/rng";
import { HALL_Z, SHOP_Z } from "shared/jobs/paperLayout";
import { Side, SIDES, SIGN } from "shared/jobs/pressRules";
import { Spot } from "shared/world/districtLayout";

/** Which face of the street a shop is on. */
export type Face = "far" | "near";
const FACES: ReadonlyArray<Face> = ["far", "near"];
/** One in each half of the street, so there is always a first and a second. */
export interface Shop {
	readonly side: Side;
	readonly face: Face;
	readonly name: string;
}
const NAMES: Record<Side, Record<Face, string>> = {
	west: { far: "BAKERY", near: "TAILOR" },
	east: { far: "BARBER", near: "KEYS" },
};
export const SHOPS: ReadonlyArray<Shop> = SIDES.reduce((all, side) => {
	for (const face of FACES) all.push({ side, face, name: NAMES[side][face] });
	return all;
}, new Array<Shop>());

export const WINDOW_WIDTH = 10;
export const WINDOW_Y: readonly [number, number] = [3, 9.6];
/** Middle of the shop's window, on the wall. */
export function windowOf({ side, face }: Shop): Spot {
	return face === "far" ? { x: SIGN[side] * 54, z: SHOP_Z } : { x: SIGN[side] * 62, z: HALL_Z };
}
/** Out into the street from this shop. */
export function outOf({ face }: Shop): 1 | -1 {
	return face === "far" ? 1 : -1;
}
/** Under the awning beside it, further from the middle of the street. */
export function awningOf(shop: Shop): Spot {
	const { x, z } = windowOf(shop);
	return { x: x + SIGN[shop.side] * 12, z: z + outOf(shop) * 5 };
}
export const AWNING_REACH = 7;

export interface ExtraPlan {
	/** The shop that ordered papers, on each side. */
	readonly orders: Record<Side, Shop>;
	/** Where Bell Street's man goes first. Anyone can see him set off. */
	readonly first: Side;
}

export function planExtra(rng: Rng): ExtraPlan {
	const pick = (side: Side) => SHOPS.filter((shop) => shop.side === side)[rng.nextInteger(0, FACES.size() - 1)];
	return { orders: { west: pick("west"), east: pick("east") }, first: SIDES[rng.nextInteger(0, 1)] };
}

// ── Throwing ───────────────────────────────────────────────────────────────
/** A bundle flies straight across, so where the cart is decides where it lands. */
export const NEAREST_THROW = 3;
export const FURTHEST_THROW = 26;
/** Half the width that goes in, and how far to either side people can try at all. */
export const GOES_IN = 5.5;
const CAN_TRY = 13;

/** Whether someone here could throw at this window. */
export function canThrow(shop: Shop, here: Spot): boolean {
	const { x, z } = windowOf(shop);
	const out = (here.z - z) * outOf(shop);
	return out >= NEAREST_THROW && out <= FURTHEST_THROW && math.abs(here.x - x) <= CAN_TRY;
}
export function goesIn(shop: Shop, here: Spot): boolean {
	return math.abs(here.x - windowOf(shop).x) <= GOES_IN;
}

/** Up and across. A good one ends inside, a bad one on the pavement. */
export function flight(shop: Shop, here: Spot): ReadonlyArray<Vector3> {
	const { z } = windowOf(shop);
	const out = outOf(shop);
	const over = new Vector3(here.x, 9, (here.z + z) / 2);
	const start = new Vector3(here.x, 3.6, here.z);
	if (goesIn(shop, here)) return [start, over, new Vector3(here.x, 6, z + out * 0.4)];
	return [start, over, new Vector3(here.x, 5, z + out * 1.2), new Vector3(here.x, 0.7, z + out * 3)];
}
export const FLIGHT_SPEED = 40;

// ── How it goes ────────────────────────────────────────────────────────────
export type ShopState = "open" | "shut" | "served";

export class Edition {
	private readonly shops: Record<Side, ShopState> = { west: "open", east: "open" };

	constructor(public readonly plan: ExtraPlan) {}

	public stateOf(side: Side): ShopState {
		return this.shops[side];
	}

	/** Through the window. Nothing gets past a shutter. */
	public throwIn(side: Side): boolean {
		if (this.shops[side] !== "open") return false;
		this.shops[side] = "served";
		return true;
	}

	/** Through the flap, which only opens once the shutter is down. */
	public handIn(side: Side): boolean {
		if (this.shops[side] !== "shut") return false;
		this.shops[side] = "served";
		return true;
	}

	public shut(side: Side): boolean {
		if (this.shops[side] !== "open") return false;
		this.shops[side] = "shut";
		return true;
	}

	/** Sal's copy is the last one. */
	public isSoldOut(): boolean {
		return this.left().size() === 0;
	}

	public left(): ReadonlyArray<Side> {
		return SIDES.filter((side) => this.shops[side] !== "served");
	}

	/** Where the shutter man still has work, his first choice first. */
	public stillOpen(): ReadonlyArray<Side> {
		const { first } = this.plan;
		const order: ReadonlyArray<Side> = first === "west" ? ["west", "east"] : ["east", "west"];
		return order.filter((side) => this.shops[side] === "open");
	}
}

// ── Where people are ───────────────────────────────────────────────────────
export const EXTRA_START: Spot = { x: 0, z: -99 };
export const CART_SPOT: Spot = { x: 0, z: -105.5 };
export const CART_REACH = 7;
/** Ahead of the Boss who pushes it, and how low it is from the middle of his body. */
export const CART_AHEAD = 4.4;

export const SHUTTER_MAN_START: Spot = { x: 0, z: -121 };
export const SHUTTER_MAN_SPEED = 10;
/** With the cart on the move he starts too. Someone who only looks at it gets this long. */
export const STARTS_ANYWAY = 12;
/** Winding one down. */
export const WIND_SECONDS = 1.6;
/** A recruit this close to the window is in his way. */
export const BLOCK_REACH = 9;

const LANE_Z = -119;
/** In front of a window, where he turns the crank. */
export function crankSpot(shop: Shop): Spot {
	const { x, z } = windowOf(shop);
	return { x: x - SIGN[shop.side] * 7, z: z + outOf(shop) * 5 };
}
/** Down the middle of the street, clear of the fruit tables and everybody's way. */
export function walkTo(from: Spot, shop: Shop): ReadonlyArray<Spot> {
	const crank = crankSpot(shop);
	return [from, { x: from.x, z: LANE_Z }, { x: crank.x, z: LANE_Z }, crank];
}

// ── What is said ───────────────────────────────────────────────────────────
export function extraTask(run: Edition, pushing: boolean): string {
	if (!pushing) return "Take the newspaper cart";
	const left = run.left();
	if (left.size() === 0) return "Take the last copy to Sal";
	const shut = left.filter((side) => run.stateOf(side) === "shut");
	if (shut.size() === left.size()) return "It's shut. Hand the bundle in under the awning";
	return left.size() === 2 ? "Beat him to a window and throw a bundle in" : "One in! Now the other window";
}

/** What the shop's people say when it lands. */
export const SOLD_LINES: Record<Side, string> = {
	west: "Extra, extra! Straight through the window!",
	east: "Read all about it! Keep the change!",
};
