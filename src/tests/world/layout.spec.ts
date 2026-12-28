import { describe, expect, it } from "../framework";
import { MIN_ROUTE_HEIGHT, MIN_ROUTE_WIDTH } from "shared/config/balance";
import {
	ATTACK_START,
	CRATE_SPOTS,
	DISTRICT_BLOCKS,
	DISTRICT_BOUNDS,
	HOME,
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
import { PLACEMENTS, STRIP, stripBlocks, toWorld, worldBounds } from "shared/world/worldMap";

const CELL = 1;
/** Half the width a loaded carrier needs. */
const CARRIER_RADIUS = 2;

function overlaps(a: Rect, b: Rect): boolean {
	return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

/** Flood fill over the floor plan. Anything between knee and head height blocks. */
function reachable(from: Spot, closed: ReadonlyArray<Rect> = []): (spot: Spot) => boolean {
	const b = DISTRICT_BOUNDS;
	const columns = (b.x1 - b.x0) / CELL;
	const rows = (b.z1 - b.z0) / CELL;
	const blocked = new Array<boolean>(columns * rows, false);
	const fill = (rect: Rect, grow: number) => {
		const c0 = math.max(0, math.floor((rect.x0 - grow - b.x0) / CELL));
		const c1 = math.min(columns, math.ceil((rect.x1 + grow - b.x0) / CELL));
		const r0 = math.max(0, math.floor((rect.z0 - grow - b.z0) / CELL));
		const r1 = math.min(rows, math.ceil((rect.z1 + grow - b.z0) / CELL));
		for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) blocked[r * columns + c] = true;
	};
	for (const block of DISTRICT_BLOCKS) if (block.y0 < 5 && block.y1 > 1.5) fill(block, CARRIER_RADIUS);
	for (const rect of closed) fill(rect, 0);

	const indexOf = (spot: Spot) => math.floor((spot.z - b.z0) / CELL) * columns + math.floor((spot.x - b.x0) / CELL);
	const seen = new Array<boolean>(columns * rows, false);
	const queue = [indexOf(from)];
	if (blocked[queue[0]]) throw "start is inside a wall";
	seen[queue[0]] = true;
	// A while loop on purpose: roblox-ts reads a for loop's limit once, but this queue grows.
	let head = 0;
	while (head < queue.size()) {
		const at = queue[head];
		head++;
		const c = at % columns;
		const visit = (nextCell: number, ok: boolean) => {
			if (ok && !blocked[nextCell] && !seen[nextCell]) {
				seen[nextCell] = true;
				queue.push(nextCell);
			}
		};
		visit(at - 1, c > 0);
		visit(at + 1, c < columns - 1);
		visit(at - columns, at >= columns);
		visit(at + columns, at < columns * (rows - 1));
	}
	return (spot) => seen[indexOf(spot)];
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
		const solid = DISTRICT_BLOCKS.filter((block) => block.y0 < 3 && block.y1 > 1.5);
		const isTrap = (gap: number) => gap > 0.1 && gap < 5;
		const isOpen = (x: number, z: number) =>
			solid.every((block) => x < block.x0 || x > block.x1 || z < block.z0 || z > block.z1);
		for (const a of solid) {
			for (const b of solid) {
				const z = [math.max(a.z0, b.z0), math.min(a.z1, b.z1)];
				const x = [math.max(a.x0, b.x0), math.min(a.x1, b.x1)];
				const beside = z[1] - z[0] > 0.5 && isTrap(b.x0 - a.x1) && isOpen((a.x1 + b.x0) / 2, (z[0] + z[1]) / 2);
				const behind = x[1] - x[0] > 0.5 && isTrap(b.z0 - a.z1) && isOpen((x[0] + x[1]) / 2, (a.z1 + b.z0) / 2);
				if (beside || behind) throw `${a.name} and ${b.name} leave a gap people get stuck in`;
			}
		}
	});
});

describe("District routes", () => {
	it("reach every loot spot, both start points and the lookout stairs", () => {
		const canReach = reachable(ATTACK_START);
		for (const spot of [...allLoot, VAN_DROP, HOME, HOME_RESCUE, LOOKOUT_FOOT, WAREHOUSE_POST]) {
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

describe("World map", () => {
	it("gives every family its own ground", () => {
		const bounds = PLACEMENTS.map((placement) => worldBounds(placement));
		for (let i = 0; i < bounds.size(); i++) {
			expect(overlaps(bounds[i], STRIP)).toBe(false);
			for (let j = i + 1; j < bounds.size(); j++) expect(overlaps(bounds[i], bounds[j])).toBe(false);
		}
	});

	it("opens every district onto the Strip", () => {
		const walls = stripBlocks().filter((block) => block.y1 > 1.5);
		for (const placement of PLACEMENTS) {
			const entrance = toWorld(placement, { x: 0, z: 0 });
			const mouth: Rect = {
				x0: entrance.x - 20,
				x1: entrance.x + 20,
				z0: entrance.z - 3,
				z1: entrance.z + 3,
			};
			for (const block of walls) expect(overlaps(mouth, block)).toBe(false);
		}
	});
});
