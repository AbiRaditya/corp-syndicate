/**
 * Before the Rain: three roofs over a market, with nothing between them until
 * somebody stretches the canvas. The last canopy has ideas of its own.
 */

import { Block, Rect, Spot } from "shared/world/districtLayout";
import { Blocks } from "shared/jobs/freightLayout";

export const MARKET: Rect = { x0: -64, x1: 64, z0: -90, z1: -6 };
export const ROOF = 9;
export const RAIN_START: Spot = { x: -50, z: -18 };
/** Where the wind-up for each canopy stands. */
export const CRANKS: ReadonlyArray<Spot> = [
	{ x: -34, z: -46 },
	{ x: 0, z: -40 },
	{ x: 40, z: -46 },
];
/** The delivery platform goes to and fro between the second roof and the third. */
export const PLATFORM: readonly [Spot, Spot] = [
	{ x: 14, z: -50 },
	{ x: 26, z: -50 },
];
export const PLATFORM_SPEED = 4;
export const RIDE_FROM: Spot = { x: 8.5, z: -50 };
export const RIDE_TO: Spot = { x: 32, z: -50 };
/** Close enough to step on. */
export const STEP_ON = 3.5;
/** Where the gust takes the last canopy, over the street. */
export const GUST: ReadonlyArray<Spot> = [
	{ x: 40, z: -34 },
	{ x: 20, z: -24 },
	{ x: -8, z: -30 },
	{ x: -20, z: -20 },
	{ x: 6, z: -16 },
	{ x: 34, z: -22 },
];
export const GUST_SPEED = 9;
export const ANCHOR: Spot = { x: 44, z: -26 };

const market = new Blocks();
market.add("MarketGround", "concrete", [MARKET.x0, MARKET.x1], [MARKET.z0, MARKET.z1], [-2, 0]);
market.add("MarketWall", "brick", [MARKET.x0, MARKET.x0 + 2], [MARKET.z0, MARKET.z1], [0, 24]);
market.add("MarketWall", "brick", [MARKET.x1 - 2, MARKET.x1], [MARKET.z0, MARKET.z1], [0, 24]);
market.add("MarketWall", "brick", [MARKET.x0, MARKET.x1], [MARKET.z0, MARKET.z0 + 2], [0, 24]);
market.add("MarketWall", "brick", [MARKET.x0, MARKET.x1], [MARKET.z1 - 2, MARKET.z1], [0, 24]);
/** The three market halls. Everyone walks on top of them. */
const HALLS: ReadonlyArray<readonly [number, number]> = [
	[-50, -30],
	[-10, 10],
	[30, 50],
];
for (const [x0, x1] of HALLS) market.add("MarketHall", "brick", [x0, x1], [-60, -36], [0, ROOF]);
// The long way from the second hall to the third, round the back.
market.add("Balcony", "metal", [4, 10], [-74, -60], [ROOF - 1, ROOF]);
market.add("Balcony", "metal", [10, 36], [-74, -68], [ROOF - 1, ROOF]);
market.add("Balcony", "metal", [30, 36], [-68, -60], [ROOF - 1, ROOF]);
const STEPS = 9;
for (let i = 0; i < STEPS; i++) {
	market.add(
		"MarketStep",
		"concrete",
		[-46, -38],
		[-36 + (STEPS - 1 - i) * 1.4, -36 + (STEPS - i) * 1.4],
		[0, i + 1],
	);
}
export const MARKET_BLOCKS: ReadonlyArray<Block> = market.all;

/** The canopy a crank stretches. The first one is a bridge, the second shelters the street. */
export const CANOPIES: ReadonlyArray<Block> = [
	{ name: "Canopy", look: "stripe", x0: -30.5, x1: -9.5, y0: ROOF - 0.6, y1: ROOF - 0.05, z0: -54, z1: -42 },
	{ name: "Canopy", look: "stripe", x0: -10, x1: 10, y0: ROOF + 2.2, y1: ROOF + 2.6, z0: -36, z1: -26 },
	{ name: "Canopy", look: "stripe", x0: 30, x1: 50, y0: ROOF + 2.2, y1: ROOF + 2.6, z0: -36, z1: -26 },
];
