import { describe, expect, it } from "../framework";
import { findTrap, overlaps, reachable as reachableIn } from "../floorplan";
import { MIN_ROUTE_HEIGHT, MIN_ROUTE_WIDTH } from "shared/config/balance";
import {
	ATTACK_START,
	CRATE_SPOTS,
	DISTRICT_BLOCKS,
	DISTRICT_BOUNDS,
	HOME,
	HOME_GATE,
	HOME_RESCUE,
	inFarBay,
	DOOR_POST,
	GARAGE_SHUTTERS,
	LOOKOUT_FOOT,
	LOOKOUT_POST,
	PASSAGES,
	Rect,
	ROUTE_AREAS,
	SAFE_SPOTS,
	Spot,
	STANDBY,
	TILL_SPOTS,
	VAN_DROP,
	WAREHOUSE_POST,
} from "shared/world/districtLayout";

function reachable(from: Spot, closed: ReadonlyArray<Rect> = []): (spot: Spot) => boolean {
	return reachableIn(DISTRICT_BOUNDS, DISTRICT_BLOCKS, from, closed);
}

const crates = CRATE_SPOTS;
const allLoot: ReadonlyArray<Spot> = [...SAFE_SPOTS, TILL_SPOTS.garage, TILL_SPOTS["pool hall"], ...CRATE_SPOTS];

/** Is the straight line between two points, in three dimensions, free of walls? */
function canSee(a: readonly [number, number, number], b: readonly [number, number, number]): boolean {
	return DISTRICT_BLOCKS.every((block) => {
		let enter = 0;
		let leave = 1;
		const low = [block.x0, block.y0, block.z0];
		const high = [block.x1, block.y1, block.z1];
		for (let i = 0; i < 3; i++) {
			const delta = b[i] - a[i];
			if (math.abs(delta) < 1e-6) {
				if (a[i] < low[i] || a[i] > high[i]) return true;
				continue;
			}
			const t0 = (low[i] - a[i]) / delta;
			const t1 = (high[i] - a[i]) / delta;
			enter = math.max(enter, math.min(t0, t1));
			leave = math.min(leave, math.max(t0, t1));
		}
		return enter > leave;
	});
}

describe("District openings", () => {
	it("are wide and tall enough for three people with a crate", () => {
		for (const passage of PASSAGES) {
			expect(passage.width).toBeGreaterThanOrEqual(MIN_ROUTE_WIDTH);
			expect(passage.height).toBeGreaterThanOrEqual(MIN_ROUTE_HEIGHT);
		}
	});

	it("have nothing standing in them", () => {
		for (const passage of PASSAGES) {
			for (const block of DISTRICT_BLOCKS) {
				if (block.y1 <= 1.5 || block.y0 >= passage.height) continue;
				if (overlaps(passage, block)) throw `${block.name} blocks ${passage.name}`;
			}
		}
	});
});

describe("District cover", () => {
	it("leaves no gap that is too narrow to walk through but wide enough to get stuck in", () => {
		expect(findTrap(DISTRICT_BLOCKS)).toBe(undefined);
	});
});

describe("District routes", () => {
	it("reach every loot spot, both start points and the lookout stairs", () => {
		const canReach = reachable(ATTACK_START);
		for (const spot of [...allLoot, VAN_DROP, HOME, HOME_GATE, HOME_RESCUE, LOOKOUT_FOOT, WAREHOUSE_POST]) {
			if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
	});

	it("reach the crates in the other loading bay and the guard posts there", () => {
		const canReach = reachable(ATTACK_START);
		for (const spot of [...CRATE_SPOTS, WAREHOUSE_POST].map(inFarBay)) expect(canReach(spot)).toBe(true);
		expect(canReach(DOOR_POST)).toBe(true);
	});

	it("go round by the lane while the garage is still shut", () => {
		const shut = [ROUTE_AREAS.mainRoad, ...GARAGE_SHUTTERS];
		const canReach = reachable(VAN_DROP, shut);
		for (const spot of crates) expect(canReach(spot)).toBe(true);
		expect(canReach(TILL_SPOTS.garage)).toBe(false);
	});

	it("still reach the warehouse with the main road closed", () => {
		const canReach = reachable(VAN_DROP, [ROUTE_AREAS.mainRoad]);
		for (const spot of crates) expect(canReach(spot)).toBe(true);
	});

	it("still reach the warehouse by the lane when the garage is shut", () => {
		const canReach = reachable(VAN_DROP, [ROUTE_AREAS.mainRoad, ROUTE_AREAS.garageInside]);
		for (const spot of crates) expect(canReach(spot)).toBe(true);
	});

	it("let a crew cut through the garage instead of the lane bend", () => {
		const canReach = reachable(VAN_DROP, [ROUTE_AREAS.mainRoad, ROUTE_AREAS.laneBend]);
		for (const spot of crates) expect(canReach(spot)).toBe(true);
	});

	it("notice when every way is closed", () => {
		const closed = [ROUTE_AREAS.mainRoad, ROUTE_AREAS.garageInside, ROUTE_AREAS.laneBend];
		// The pool hall's back door is the last way round, so close the hall too.
		const canReach = reachable(VAN_DROP, [...closed, { x0: 30, x1: 86, z0: -137, z1: -76 }]);
		for (const spot of crates) expect(canReach(spot)).toBe(false);
	});

	it("keep the memorial garden off the way to any loot, but open to visitors", () => {
		const withoutGarden = reachable(VAN_DROP, [ROUTE_AREAS.garden]);
		for (const spot of allLoot) expect(withoutGarden(spot)).toBe(true);
		for (const spot of STANDBY) expect(reachable(HOME)(spot)).toBe(true);
	});
});

describe("Lines of sight", () => {
	const eyes = [LOOKOUT_POST.x, LOOKOUT_POST.y + 4.5, LOOKOUT_POST.z] as const;

	it("let the lookout watch the main road but not the garage exit", () => {
		expect(canSee(eyes, [0, 3, -40])).toBe(true);
		expect(canSee(eyes, [0, 3, -140])).toBe(true);
		for (const x of [-56, -50, -44]) expect(canSee(eyes, [x, 3, -130])).toBe(false);
	});

	it("hide the first steps out of both start points", () => {
		expect(canSee(eyes, [ATTACK_START.x, 3, ATTACK_START.z])).toBe(false);
		expect(canSee(eyes, [HOME.x, 3, HOME.z])).toBe(false);
		expect(canSee([0, 3, -140], [HOME.x, 3, HOME.z])).toBe(false);
	});
});
