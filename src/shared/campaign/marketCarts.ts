/**
 * Turn the market around: two loaded carts and the aisles between them. A push
 * sends a cart away from whoever pushes it, as far as the next corner.
 */

import { Spot } from "shared/world/districtLayout";

export type Corner =
	| "aisle end"
	| "aisle"
	| "bend"
	| "corner"
	| "lane near"
	| "lane far"
	| "front"
	| "gate"
	| "square near"
	| "square far";

export const CORNERS: Record<Corner, Spot> = {
	"aisle end": { x: -87, z: -132 },
	aisle: { x: -87, z: -112 },
	bend: { x: -87, z: -84 },
	corner: { x: -87, z: -62 },
	"lane near": { x: -87, z: -51 },
	"lane far": { x: -76, z: -51 },
	front: { x: -58, z: -62 },
	gate: { x: -28, z: -62 },
	"square near": { x: -6, z: -64 },
	"square far": { x: 4, z: -80 },
};
const AISLES: ReadonlyArray<readonly [Corner, Corner]> = [
	["aisle end", "aisle"],
	["aisle", "bend"],
	["bend", "corner"],
	["corner", "lane near"],
	["lane near", "lane far"],
	["corner", "front"],
	["front", "gate"],
	["gate", "square near"],
	["square near", "square far"],
];
export const CART_STARTS: readonly [Corner, Corner] = ["aisle", "aisle end"];
const LAYOUTS: Record<string, readonly [Corner, Corner]> = {
	square: ["square near", "square far"],
	corridor: ["lane near", "lane far"],
};
/** How squarely somebody has to stand behind it. */
const BEHIND = 0.55;

function nextTo(corner: Corner): Array<Corner> {
	const out = new Array<Corner>();
	for (const [a, b] of AISLES) {
		if (a === corner) out.push(b);
		else if (b === corner) out.push(a);
	}
	return out;
}

/** Which way it is from one spot to the other, and how far. */
function between(from: Spot, to: Spot): [number, number, number] {
	const [x, z] = [to.x - from.x, to.z - from.z];
	const far = math.sqrt(x * x + z * z);
	return [x / math.max(far, 1e-3), z / math.max(far, 1e-3), far];
}

/** Where a push from here would send a cart standing at `corner`. */
export function pushedTo(corner: Corner, from: Spot): Corner | undefined {
	const at = CORNERS[corner];
	const [wayX, wayZ, far] = between(from, at);
	if (far < 0.5) return undefined;
	let best: Corner | undefined;
	let closest = BEHIND;
	for (const other of nextTo(corner)) {
		const [toX, toZ] = between(at, CORNERS[other]);
		const along = wayX * toX + wayZ * toZ;
		if (along <= closest) continue;
		closest = along;
		best = other;
	}
	return best;
}

export class MarketCarts {
	public readonly at: [Corner, Corner] = [CART_STARTS[0], CART_STARTS[1]];

	/** Returns where it goes, or undefined when it can't. */
	public push(cart: 0 | 1, from: Spot): Corner | undefined {
		const to = pushedTo(this.at[cart], from);
		if (to === undefined || this.at[1 - cart] === to) return undefined;
		this.at[cart] = to;
		return to;
	}

	/** Which layout they form now, if any. */
	public layout(): string | undefined {
		for (const [name, places] of pairs(LAYOUTS)) {
			if (places.every((each) => this.at.includes(each))) return name;
		}
		return undefined;
	}
}
