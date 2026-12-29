import { describe, expect, it } from "../framework";
import { checkGround } from "../placeChecks";
import {
	ANCHOR,
	CANOPIES,
	CRANKS,
	MARKET,
	MARKET_BLOCKS,
	RAIN_START,
	RIDE_FROM,
	RIDE_TO,
	ROOF,
} from "shared/campaign/beforeRain";
import { CORNERS, Corner, MarketCarts, pushedTo } from "shared/campaign/marketCarts";
import {
	CATWALK,
	CHALKBOARD,
	DEPOT,
	DOCKS,
	SIDINGS,
	sidingFor,
	SWITCH_LEVERS,
	trainFor,
	YARD_START,
} from "shared/campaign/freightYard";
import {
	CLUES,
	LIGHTS_START,
	planLights,
	SHOPS,
	socketOf,
	STREET,
	STREET_BLOCKS,
	Switchboard,
	TURNS,
} from "shared/campaign/lightsOn";
import { BLIND_CORNERS, LEDGER_SPOT, otherWay, RUNS, STAND_START, wayTaken } from "shared/campaign/lastStand";
import { CONSOLE, CRANE_HALL, HALL_BLOCKS, legOf, SMALLEST, SwingCrane, SWING_START } from "shared/campaign/swingShift";
import { SCOUT_LOOKOUTS, SCOUT_SPOT } from "shared/campaign/marketSquare";
import { DISTRICT_BLOCKS, GARAGE_SHUTTERS, Spot } from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";

const shut = [...DISTRICT_BLOCKS, ...GARAGE_SHUTTERS];

function reaches(map: RouteMap, from: Spot, spots: ReadonlyArray<Spot>): void {
	for (const spot of spots) if (!map.connects(from, spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
}

/** Stand on the far side of a cart and push it to the next corner. */
function pushOn(carts: MarketCarts, cart: 0 | 1, to: Corner): Corner | undefined {
	const [at, goal] = [CORNERS[carts.at[cart]], CORNERS[to]];
	return carts.push(cart, { x: at.x - (goal.x - at.x) * 0.1, z: at.z - (goal.z - at.z) * 0.1 });
}

describe("Turn the market around", () => {
	it("can be pushed into either layout", () => {
		const ways: ReadonlyArray<readonly [string, ReadonlyArray<Corner>, ReadonlyArray<Corner>]> = [
			["corridor", ["bend", "corner", "lane near", "lane far"], ["aisle", "bend", "corner", "lane near"]],
			[
				"square",
				["bend", "corner", "front", "gate", "square near", "square far"],
				["aisle", "bend", "corner", "front", "gate", "square near"],
			],
		];
		for (const [layout, first, second] of ways) {
			const carts = new MarketCarts();
			for (const corner of first) expect(pushOn(carts, 0, corner)).toBe(corner);
			expect(carts.layout()).toBeUndefined();
			for (const corner of second) expect(pushOn(carts, 1, corner)).toBe(corner);
			expect(carts.layout()).toBe(layout);
		}
	});

	it("never pushes one cart into the other, or sideways", () => {
		const carts = new MarketCarts();
		expect(pushOn(carts, 1, "aisle")).toBeUndefined();
		expect(pushedTo("aisle", { x: CORNERS.aisle.x - 5, z: CORNERS.aisle.z })).toBeUndefined();
	});

	it("only sends carts where the way is clear", () => {
		const map = new RouteMap(shut);
		reaches(
			map,
			{ x: -87, z: -140 },
			SCOUT_LOOKOUTS.map((each) => each.at),
		);
		reaches(map, SCOUT_SPOT, [CORNERS["lane far"], CORNERS["square far"], CORNERS.gate, CORNERS["aisle end"]]);
	});
});

describe("Before the Rain", () => {
	it("has cranks on the roofs, an anchor in the street and a long way round", () => {
		checkGround(MARKET, MARKET_BLOCKS, RAIN_START, [ANCHOR]);
		const under = (at: Spot) =>
			MARKET_BLOCKS.some((b) => b.y1 === ROOF && at.x > b.x0 && at.x < b.x1 && at.z > b.z0 && at.z < b.z1);
		for (const at of [...CRANKS, RIDE_FROM, RIDE_TO]) expect(under(at)).toBe(true);
		const [first] = CANOPIES;
		expect(first.y1).toBeLessThanOrEqual(ROOF);
		expect([first.x0 < -30, first.x1 > -10]).toEqual([true, true]);
	});
});

describe("Swing Shift", () => {
	it("goes higher with good pushes and lower with bad ones", () => {
		const crane = new SwingCrane();
		expect(crane.push(0)).toBe(true);
		const { reach } = crane;
		expect(crane.push(reach)).toBe(false);
		expect(crane.reach).toBeLessThan(reach);
	});

	it("can bring both carts down, however often somebody misses", () => {
		const crane = new SwingCrane();
		for (const cart of crane.carts) {
			let pushes = 0;
			while (!crane.canReach(cart) && pushes < 20) {
				crane.push(0);
				pushes += 1;
			}
			expect(pushes).toBeLessThan(6);
			expect(crane.catch(0)).toBe(false);
			const top = legOf(-crane.reach, crane.reach)[cart.x < 0 ? 0 : 8].X;
			expect(crane.catch(math.sign(top) * math.min(math.abs(top), math.abs(cart.x)))).toBe(true);
			expect(crane.push(0)).toBe(false);
			expect(crane.setDown(12)).toBe(false);
			expect(crane.setDown(1)).toBe(true);
			expect(crane.reach).toBe(SMALLEST);
		}
		expect(crane.isDone()).toBe(true);
		expect(crane.misses).toBe(2);
	});

	it("has a hall with everything within reach", () => {
		checkGround(CRANE_HALL, HALL_BLOCKS, SWING_START, [CONSOLE]);
	});
});

describe("Rewrite the dispatch", () => {
	it("sends the trolley where the switches point", () => {
		expect(sidingFor([true, true])).toBe("wash");
		expect(sidingFor([false, true])).toBe("bridge");
		expect(sidingFor([false, false])).toBe("lamp");
	});

	it("keeps every lever, dock and siding within reach", () => {
		const map = new RouteMap([...shut, ...trainFor(false)]);
		const spots = [
			CHALKBOARD,
			CATWALK,
			DEPOT,
			SIDINGS.lamp,
			SIDINGS.wash,
			...SWITCH_LEVERS,
			...DOCKS.map((d) => d.at),
		];
		reaches(map, YARD_START, spots);
	});
});

describe("Keep the Lights On", () => {
	it("plans three calls and three turns, each with a shop of its own", () => {
		for (let seed = 1; seed < 30; seed++) {
			const { calls, turns } = planLights(new Rng(seed));
			expect([new Set(calls).size(), new Set(turns).size()]).toEqual([3, TURNS.size()]);
		}
	});

	it("goes on only with the right shop, and never gets stuck", () => {
		const plan = planLights(new Rng(4));
		const board = new Switchboard(plan);
		for (const shop of [...plan.calls, ...plan.turns]) {
			const other = SHOPS.find((each) => each !== shop)!;
			expect(board.connect(other)).toBe("wrong");
			expect(board.wanted()).toBe(shop);
			board.connect(shop);
		}
		expect(board.wanted()).toBeUndefined();
		expect(board.mistakes).toBe(6);
	});

	it("never names a shop in its own clue", () => {
		for (const shop of SHOPS) {
			const { heard, seen, sign } = CLUES[shop];
			for (const line of [heard, seen]) expect(line.lower().find(sign.lower(), 1, true)[0]).toBeUndefined();
			expect(`Connect ${sign}`.size()).toBeLessThanOrEqual(MOST_TEXT);
		}
	});

	it("has every socket within reach", () => {
		checkGround(STREET, STREET_BLOCKS, LIGHTS_START, SHOPS.map(socketOf));
	});
});

describe("Scout your own streets", () => {
	it("tells which way somebody went, and leads the runner the other way", () => {
		expect(wayTaken({ x: 46, z: -106 })).toBeUndefined();
		expect(wayTaken({ x: 20, z: -100 })).toBe("road");
		expect(wayTaken({ x: 66, z: -144 })).toBe("lane");
		expect(otherWay("road")).toBe("lane");
	});

	it("runs both ways on open ground", () => {
		const map = new RouteMap(shut);
		for (const way of ["road", "lane"] as const)
			reaches(map, STAND_START, [...RUNS[way], BLIND_CORNERS[way], LEDGER_SPOT]);
	});
});
