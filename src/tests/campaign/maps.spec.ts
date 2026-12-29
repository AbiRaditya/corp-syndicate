import { describe, expect, it } from "../framework";
import { distance } from "shared/carry/carryRules";
import {
	AT_THE_CLOCK,
	BRUNO_POST,
	CLOCK,
	DIRECT_WAY,
	FORECOURT,
	FORECOURT_CAR,
	GARAGE_LOCK,
	JUNCTIONS,
	KEYS_SPOT,
	LIFT_BLOCK,
	LIFT_SWITCH,
	LOOKOUTS,
	SCOUT_START,
	SENTRY_POST,
	SHOWDOWN_START,
	TRUCK_ROUTE,
} from "shared/campaign/garageRow";
import { silasGoes, SCREENS, SECOND_PAIR, FIRST_PAIR, LEDGER_SPOT } from "shared/campaign/lastStand";
import {
	CELIA_ROUNDS,
	CONVOY,
	convoyAt,
	CORRIDOR,
	FRONT_POSTS,
	GATE_LOCK,
	HALFWAY,
	MARKET_START,
	PADDLE,
	SENTRY_ROUNDS,
	SERVICE_GATE,
	SQUARE,
	TURNED_ROUNDS,
} from "shared/campaign/marketSquare";
import {
	DOCK_POSTS,
	DOCKS,
	EMPTY_DOCK,
	FREIGHT_START,
	OTIS_ROUNDS,
	REAL_CASES,
	SENTRY_DOCKS,
	trainFor,
	TRUCK,
} from "shared/campaign/freightYard";
import { CREW_SIGHT } from "shared/config/balance";
import { wayOut } from "shared/world/campaign";
import { DISTRICT_BLOCKS, GARAGE_SHUTTERS, Spot, VAN_DROP } from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

const shut = [...DISTRICT_BLOCKS, ...GARAGE_SHUTTERS];

function reaches(map: RouteMap, from: Spot, spots: ReadonlyArray<Spot>): void {
	for (const spot of spots) if (!map.connects(from, spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
}

describe("Garage Row", () => {
	const down = new RouteMap([...shut, ...FORECOURT, FORECOURT_CAR, LIFT_BLOCK]);
	const up = new RouteMap([...shut, ...FORECOURT, FORECOURT_CAR]);

	it("lets a Boss and the rivals get everywhere they have to be", () => {
		reaches(down, SHOWDOWN_START, [KEYS_SPOT, GARAGE_LOCK, BRUNO_POST, SENTRY_POST, DIRECT_WAY, AT_THE_CLOCK]);
		reaches(down, SCOUT_START, [CLOCK, LIFT_SWITCH, ...LOOKOUTS.map((each) => each.at)]);
		reaches(
			down,
			SCOUT_START,
			JUNCTIONS.map((each) => each.box),
		);
	});

	it("opens a way back that never comes near the man in the forecourt", () => {
		const direct = down.length(KEYS_SPOT, GARAGE_LOCK)!;
		const aisle = up.length(KEYS_SPOT, GARAGE_LOCK)!;
		expect(aisle).toBeLessThan(direct + 6);
		// With the open forecourt closed off, only the lift still lets anyone through.
		const guarded = [{ x0: -80, x1: -62, z0: -66, z1: -50 }];
		const around = (map: ReadonlyArray<(typeof shut)[number]>) =>
			new RouteMap(map, [...guarded, { x0: -98, x1: -76, z0: -100, z1: -90 }]).connects(KEYS_SPOT, GARAGE_LOCK);
		expect(around([...shut, ...FORECOURT])).toBe(true);
		expect(around([...shut, ...FORECOURT, LIFT_BLOCK])).toBe(false);
	});

	it("sends Bruno out of sight of his booth when the bell rings", () => {
		expect(distance(AT_THE_CLOCK, KEYS_SPOT)).toBeGreaterThan(24);
		expect(distance(BRUNO_POST, KEYS_SPOT)).toBeLessThan(CREW_SIGHT);
	});

	it("drives the tow truck past every booth on open ground", () => {
		for (let i = 1; i < TRUCK_ROUTE.size(); i++) {
			const straight = distance(TRUCK_ROUTE[i - 1], TRUCK_ROUTE[i]);
			expect(new RouteMap([...shut, ...FORECOURT]).length(TRUCK_ROUTE[i - 1], TRUCK_ROUTE[i])!).toBeLessThan(
				straight + 8,
			);
		}
	});
});

describe("Market Square", () => {
	it("can be crossed with either layout of the carts", () => {
		for (const carts of [SQUARE, CORRIDOR]) {
			const map = new RouteMap([...shut, SERVICE_GATE, ...carts]);
			reaches(map, MARKET_START, [GATE_LOCK, PADDLE, ...FRONT_POSTS, ...CELIA_ROUNDS, ...SENTRY_ROUNDS[1]]);
			for (const [from, to] of TURNED_ROUNDS) reaches(map, MARKET_START, [from, to]);
		}
	});

	it("drives the clinic's van on open ground, all the way", () => {
		const map = new RouteMap([...shut, ...CORRIDOR]);
		for (let i = 1; i < CONVOY.size(); i++) {
			const straight = distance(CONVOY[i - 1], CONVOY[i]);
			expect(map.length(CONVOY[i - 1], CONVOY[i])!).toBeLessThan(straight + 6);
		}
		expect(convoyAt(0).at).toEqual(CONVOY[0]);
		expect(convoyAt(32).at).toEqual(CONVOY[1]);
		expect(convoyAt(10).arrived).toBe(false);
		expect(convoyAt(9999).arrived).toBe(true);
	});

	it("puts the second paddle beside the place where the van waits", () => {
		const { at } = convoyAt(HALFWAY);
		expect(distance(at, PADDLE)).toBeLessThan(16);
		expect(distance(at, PADDLE)).toBeGreaterThan(5);
	});
});

describe("The Freight Yard", () => {
	it("has two docks with something on them, and one without", () => {
		expect(DOCKS.filter((each) => each.holds !== undefined).size()).toBe(2);
		expect(distance(EMPTY_DOCK, DOCKS[1].at)).toBeGreaterThan(40);
	});

	it("can be worked with or without the trolley, which makes every trip shorter", () => {
		const closed = new RouteMap([...shut, ...trainFor(false)]);
		const bridged = new RouteMap([...shut, ...trainFor(true)]);
		for (const map of [closed, bridged]) {
			reaches(map, FREIGHT_START, [...REAL_CASES, ...DOCK_POSTS, ...SENTRY_DOCKS, ...OTIS_ROUNDS, EMPTY_DOCK]);
		}
		for (const spot of REAL_CASES) {
			expect(bridged.length(spot, TRUCK)!).toBeLessThan(closed.length(spot, TRUCK)! - 8);
		}
	});
});

describe("Silas", () => {
	const road = { x: 0, z: -90 };
	const lane = { x: -60, z: -136 };

	it("goes where fewer guards are standing", () => {
		expect(silasGoes([road])).toBe("lane");
		expect(silasGoes([lane])).toBe("road");
		expect(silasGoes([lane, lane, road])).toBe("road");
	});

	it("takes the lane when it's even, and the safe when nobody is left", () => {
		expect(silasGoes([road, lane])).toBe("lane");
		expect(silasGoes([])).toBe("safe");
	});

	it("can get to every place he may choose", () => {
		const map = new RouteMap(shut);
		reaches(map, FIRST_PAIR[0], [LEDGER_SPOT, VAN_DROP, SCREENS.road, SCREENS.lane, SCREENS.safe]);
		reaches(map, SECOND_PAIR[0], [LEDGER_SPOT, SCREENS.lane]);
	});
});

describe("Ways out", () => {
	it("tells the three of them apart", () => {
		expect(wayOut({ x: -50, z: -100 })).toContain("garage");
		expect(wayOut({ x: -87, z: -100 })).toContain("lane");
		expect(wayOut({ x: 0, z: -110 })).toContain("road");
		expect(wayOut({ x: 0, z: -190 })).toBeUndefined();
	});
});
