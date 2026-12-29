/**
 * Keep the Lights On: a street in the dark, and one switchboard that still
 * works. Every caller can hear or see something, and never the name of a shop.
 */

import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Blocks } from "shared/jobs/freightLayout";
import { Rng } from "shared/rng";

export const STREET: Rect = { x0: -60, x1: 60, z0: -96, z1: 0 };
export const LIGHTS_START: Spot = { x: 0, z: -8 };

export type Shop = "barber" | "bakery" | "clockmaker" | "florist" | "tailor";
export const SHOPS: ReadonlyArray<Shop> = ["barber", "bakery", "clockmaker", "florist", "tailor"];

interface Clues {
	readonly sign: string;
	/** What a caller hears next door. */
	readonly heard: string;
	/** What the driver of the repair cart looks for. */
	readonly seen: string;
	/** What it looks like when they took a wrong turn. */
	readonly missing: string;
}

export const CLUES: Record<Shop, Clues> = {
	barber: {
		sign: "BARBER",
		heard: "Snip, snip, and somebody humming. It's pitch dark in here!",
		seen: "They said to turn at the pole with the stripes.",
		missing: "No stripes on this corner.",
	},
	bakery: {
		sign: "BAKERY",
		heard: "I hear an oven door, and oh, it smells of rolls.",
		seen: "They said to follow the smell of bread.",
		missing: "Nothing baking on this corner.",
	},
	clockmaker: {
		sign: "CLOCKS",
		heard: "Tick, tock, tick, cuckoo! Which one is right?",
		seen: "They said to turn where it's always ten past ten.",
		missing: "Nothing ticks on this corner.",
	},
	florist: {
		sign: "FLOWERS",
		heard: "Water dripping into a bucket, and I'm up to my knees in roses.",
		seen: "They said to turn where it blooms all year.",
		missing: "Not a petal on this corner.",
	},
	tailor: {
		sign: "TAILOR",
		heard: "A sewing machine, going like the clappers, and then silence.",
		seen: "They said to turn at the man without a head, in a very good suit.",
		missing: "No dummies in this window.",
	},
};

/** The sockets on the switchboard, one to a shop, in the order of SHOPS. */
export function socketOf(shop: Shop): Spot {
	return { x: (SHOPS.indexOf(shop) - 2) * 8, z: -20 };
}

/** Where the shops stand, across the dark street. */
export function windowOf(shop: Shop): Spot {
	return { x: (SHOPS.indexOf(shop) - 2) * 20, z: -78 };
}

export const CART_FROM: Spot = { x: -50, z: -46 };
export const CART_HOME: Spot = { x: 50, z: -46 };
export const CART_SPEED = 13;
/** Where the repair cart waits to be told, one stop for each turn. */
export const TURNS: ReadonlyArray<Spot> = [
	{ x: -30, z: -46 },
	{ x: 0, z: -46 },
	{ x: 30, z: -46 },
];

export interface LightsPlan {
	readonly calls: ReadonlyArray<Shop>;
	readonly turns: ReadonlyArray<Shop>;
}

function pick(rng: Rng, count: number): Array<Shop> {
	const left = [...SHOPS];
	const out = new Array<Shop>();
	for (let i = 0; i < count; i++) out.push(left.remove(rng.nextInteger(0, left.size() - 1))!);
	return out;
}

export function planLights(rng: Rng): LightsPlan {
	return { calls: pick(rng, 3), turns: pick(rng, TURNS.size()) };
}

export type Answer = "right" | "wrong" | "done";

export class Switchboard {
	/** Calls answered, then turns taken. */
	private step = 0;
	public mistakes = 0;

	constructor(private readonly plan: LightsPlan) {}

	public calling(): boolean {
		return this.step < this.plan.calls.size();
	}

	/** Which turn the cart is waiting at. */
	public turn(): number {
		return this.step - this.plan.calls.size();
	}

	/** Who has to be connected now. */
	public wanted(): Shop | undefined {
		const { calls, turns } = this.plan;
		return this.calling() ? calls[this.step] : turns[this.turn()];
	}

	public connect(shop: Shop): Answer {
		if (shop !== this.wanted()) {
			this.mistakes += 1;
			return "wrong";
		}
		this.step += 1;
		return this.wanted() === undefined ? "done" : "right";
	}
}

const street = new Blocks();
street.add("StreetGround", "asphalt", [STREET.x0, STREET.x1], [STREET.z0, STREET.z1], [-2, 0]);
street.add("StreetWall", "brick", [STREET.x0, STREET.x0 + 2], [STREET.z0, STREET.z1], [0, 20]);
street.add("StreetWall", "brick", [STREET.x1 - 2, STREET.x1], [STREET.z0, STREET.z1], [0, 20]);
street.add("StreetWall", "brick", [STREET.x0, STREET.x1], [STREET.z1 - 2, STREET.z1], [0, 20]);
street.add("ShopRow", "brick", [STREET.x0, STREET.x1], [STREET.z0, -80], [0, 20]);
street.add("Switchboard", "metal", [-21, 21], [-26, -24], [0, 5]);
export const STREET_BLOCKS: ReadonlyArray<Block> = street.all;
