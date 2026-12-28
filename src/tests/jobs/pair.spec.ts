import { describe, expect, it } from "../framework";
import { contains, reachable } from "../floorplan";
import {
	across,
	BASIN_BLOCKS,
	BASIN_BOUNDS,
	BASIN_TRIM,
	bellSpot,
	cartSpot,
	caseHome,
	catchBay,
	CONVOY_START,
	Dock,
	DOCKS,
	EXIT,
	giveUpOf,
	hatchOf,
	LANES,
	plugOf,
	relayFence,
	relayGate,
	relayLever,
	ROAD_BLOCKS,
	ROAD_TRIM,
	ROWS,
	slideSpot,
	startOf,
	wheelSpot,
} from "shared/jobs/basinLayout";
import { JOBS } from "shared/jobs/catalog";
import { Gap, planConvoy, planRelay, Relay } from "shared/jobs/pairRules";
import { Rng } from "shared/rng";

describe("The freight basin", () => {
	it("is the same on both sides, and closed all round", () => {
		for (const block of BASIN_BLOCKS) expect(contains(BASIN_BOUNDS, block)).toBe(true);
		expect(BASIN_BLOCKS.size() + BASIN_TRIM.size()).toBeLessThan(330);
		for (const dock of DOCKS) {
			const open = reachable(BASIN_BOUNDS, BASIN_BLOCKS, startOf(dock));
			for (const spot of [caseHome, cartSpot, wheelSpot, catchBay, hatchOf, bellSpot, giveUpOf, slideSpot]) {
				expect(open(spot(dock))).toBe(true);
				// The long way round always works too.
				expect(open(spot(across(dock)))).toBe(true);
			}
			expect(open(EXIT)).toBe(true);
		}
	});

	it("keeps the two buttons at the water apart", () => {
		const far = (a: { x: number; z: number }, b: { x: number; z: number }) =>
			math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
		expect(far(cartSpot("west"), wheelSpot("west"))).toBeGreaterThan(14);
		expect(far(cartSpot("west"), bellSpot("west"))).toBeGreaterThan(14);
	});

	it("locks one family in until somebody comes for them", () => {
		for (const stuck of DOCKS) {
			const shut = [...BASIN_BLOCKS, ...relayFence(stuck), relayGate(stuck)];
			const inside = reachable(BASIN_BOUNDS, shut, startOf(stuck));
			expect(inside(slideSpot(stuck))).toBe(true);
			expect(inside(EXIT)).toBe(false);
			expect(inside(relayLever(stuck))).toBe(false);
			expect(reachable(BASIN_BOUNDS, shut, startOf(across(stuck)))(relayLever(stuck))).toBe(true);
			const open = [...BASIN_BLOCKS, ...relayFence(stuck)];
			expect(reachable(BASIN_BOUNDS, open, startOf(stuck))(EXIT)).toBe(true);
		}
	});
});

describe("Across the gap", () => {
	const play = (gap: Gap, from: Dock) => {
		if (gap.leans === from) gap.turn();
		expect(gap.load(from)).toBe(true);
		expect(gap.send(from)).toBe(from);
		expect(gap.turn()).toBe(false);
		gap.arrive(from);
		expect(gap.secure(from)).toBe(true);
	};

	it("takes both cases over, one direction at a time", () => {
		for (let seed = 1; seed <= 20; seed++) {
			const gap = new Gap(new Rng(seed));
			play(gap, "west");
			expect(gap.secured()).toBe(1);
			play(gap, "east");
			expect(gap.secured()).toBe(2);
			for (const dock of DOCKS) expect(gap.task(dock)).toContain("Meet");
		}
	});

	it("never rolls uphill, and never takes a case at its own family's hatch", () => {
		const gap = new Gap(new Rng(1));
		if (gap.leans === "east") gap.turn();
		gap.load("west");
		expect(gap.send("west")).toBeUndefined();
		expect(gap.secure("west")).toBe(false);
		expect(gap.canSend("east")).toBe(false);
	});

	it("also works for a family that walks all the way round", () => {
		const gap = new Gap(new Rng(4));
		gap.carriedTo("west", "east");
		expect(gap.secure("west")).toBe(true);
	});

	it("says something useful in every state, short enough for the screen", () => {
		const gap = new Gap(new Rng(2));
		const look = () => {
			for (const dock of DOCKS) expect(gap.task(dock).size()).toBeLessThan(51);
		};
		look();
		gap.load("west");
		look();
		if (gap.leans === "west") gap.turn();
		gap.send("west");
		look();
		gap.arrive("west");
		look();
		gap.secure("west");
		look();
	});
});

describe("The relay and the convoy", () => {
	it("pass one case, run both, and let the partner out", () => {
		const relay = new Relay(planRelay(new Rng(3)));
		const { stuck } = relay;
		expect(relay.pass()).toBe(true);
		expect(relay.pass()).toBe(false);
		relay.land();
		for (const id of DOCKS) relay.state[id] = "secured";
		expect(relay.task(across(stuck))).toContain("gate");
		relay.gateOpen = true;
		for (const dock of DOCKS) expect(relay.task(dock)).toContain("cars");
	});

	it("always leave exactly one way through each wall that a push can open", () => {
		for (let seed = 1; seed <= 20; seed++) {
			const plan = planConvoy(new Rng(seed));
			expect(plan.size()).toBe(ROWS.size());
			const plugs = ROWS.map((_, row) => LANES.map((lane) => plugOf(row, lane, plan[row] !== lane))).reduce(
				(all, each) => [...all, ...each],
				new Array<(typeof ROAD_BLOCKS)[number]>(),
			);
			const solid = plugs.filter((each) => each.name === "Concrete");
			expect(solid.size()).toBe(ROWS.size());
			expect(reachable(BASIN_BOUNDS, [...ROAD_BLOCKS, ...solid], CONVOY_START.west)(EXIT)).toBe(true);
			// On foot there is always the path along the wall.
			expect(reachable(BASIN_BOUNDS, [...ROAD_BLOCKS, ...plugs], CONVOY_START.east)(EXIT)).toBe(true);
		}
		expect(ROAD_BLOCKS.size() + ROAD_TRIM.size()).toBeLessThan(200);
	});

	it("pay each family in full", () => {
		expect(JOBS["two cars"].pay).toEqual({ cash: 500, crates: 2 });
		expect(JOBS["two cars"].coop).toBe(true);
	});
});
