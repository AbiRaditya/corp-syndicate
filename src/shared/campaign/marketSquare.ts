/** Market Square while Celia decides who may cross, on the district's own streets. */

import { Block, Spot } from "shared/world/districtLayout";

type Round = readonly [Spot, Spot];

export const MARKET_START: Spot = { x: -84, z: -64 };

/** Shut across the way from the yard into the service lane. It opens from the lane's side. */
export const SERVICE_GATE: Block = {
	name: "ServiceGate",
	look: "metal",
	x0: -50,
	x1: -26,
	y0: 0,
	y1: 10,
	z0: -151.5,
	z1: -150.5,
};
export const GATE_LOCK: Spot = { x: -38, z: -147.5 };

/** The clinic's van: from the yard, through the gate, round the garage and up to the clinic. */
export const CONVOY: ReadonlyArray<Spot> = [
	{ x: -38, z: -170 },
	{ x: -38, z: -138 },
	{ x: -87, z: -138 },
	{ x: -87, z: -62 },
	{ x: -50, z: -60 },
];
export const CONVOY_SPEED = 9;
/** Someone has to be this close, and no rival closer than CONVOY_FEAR. */
export const CONVOY_COMPANY = 24;
export const CONVOY_FEAR = 14;
/** How far along it waits for the second paddle. */
export const HALFWAY = 119;
export const PADDLE: Spot = { x: -80, z: -88 };

/** Where it is after travelling this far, and which way it faces. */
export function convoyAt(travelled: number): { readonly at: Spot; readonly ahead: Spot; readonly arrived: boolean } {
	let left = travelled;
	let ahead: Spot = { x: 0, z: 1 };
	for (let i = 1; i < CONVOY.size(); i++) {
		const [from, to] = [CONVOY[i - 1], CONVOY[i]];
		const length = math.sqrt((to.x - from.x) ** 2 + (to.z - from.z) ** 2);
		ahead = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
		if (left < length)
			return { at: { x: from.x + ahead.x * left, z: from.z + ahead.z * left }, ahead, arrived: false };
		left -= length;
	}
	return { at: CONVOY[CONVOY.size() - 1], ahead, arrived: true };
}

// ── Who stands where ───────────────────────────────────────────────────────

export const CELIA_ROUNDS: Round = [
	{ x: -66, z: -138 },
	{ x: -44, z: -138 },
];
export const SENTRY_ROUNDS: ReadonlyArray<Round> = [
	[
		{ x: -87, z: -100 },
		{ x: -87, z: -130 },
	],
	[
		{ x: -30, z: -180 },
		{ x: -30, z: -162 },
	],
];
/** With the square full of carts, both of them have to watch the front. */
export const FRONT_POSTS: ReadonlyArray<Spot> = [
	{ x: 0, z: -72 },
	{ x: 6, z: -94 },
];
/** After the whistle, starting with Celia herself: behind the clinic, the forecourt and the back lane. */
export const TURNED_ROUNDS: ReadonlyArray<Round> = [
	[
		{ x: -84, z: -42 },
		{ x: -84, z: -30 },
	],
	[
		{ x: -28, z: -64 },
		{ x: -22, z: -70 },
	],
	[
		{ x: -60, z: -134 },
		{ x: -40, z: -134 },
	],
];

function cart(x: number, z: number, wide = 6.8): Block {
	return {
		name: "MarketCart",
		look: "stripe",
		x0: x - wide / 2,
		x1: x + wide / 2,
		y0: 0,
		y1: 6.5,
		z0: z - 1.2,
		z1: z + 1.2,
	};
}
export const SQUARE: ReadonlyArray<Block> = [cart(-6, -80), cart(7, -84)];
/** Between the van's way and the corner behind the clinic. The gap at the wall stays open. */
export const CORRIDOR: ReadonlyArray<Block> = [cart(-89, -51), cart(-82, -51), cart(-75, -51)];

// ── Looking around ─────────────────────────────────────────────────────────

export const SCOUT_SPOT: Spot = { x: -84, z: -56 };
/** From the yard round to the crossing where it gives up, and back a little. */
export const VAN_ROUND: ReadonlyArray<Spot> = [
	{ x: -38, z: -172 },
	{ x: -38, z: -138 },
	{ x: -87, z: -138 },
	{ x: -87, z: -100 },
	{ x: -87, z: -112 },
];
export const STUCK_AT = 2;
export const SCOUT_LOOKOUTS: ReadonlyArray<{ readonly at: Spot; readonly title: string }> = [
	{ at: { x: -93, z: -70 }, title: "AWNING" },
	{ at: { x: -70, z: -131 }, title: "TRAM STOP" },
	{ at: { x: -81, z: -118 }, title: "FLOWERS" },
];
