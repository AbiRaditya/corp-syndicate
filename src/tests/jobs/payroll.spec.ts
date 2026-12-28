import { describe, expect, it } from "../framework";
import { findTrap, overlaps, reachable } from "../floorplan";
import { SPRINT_SPEED, CARRY_SPEED } from "shared/config/balance";
import {
	BRANCH_SPEED,
	branch,
	CART_ROUTE,
	CART_SIZE,
	Ending,
	LANDINGS,
	LINE_SENTRIES,
	SWITCHES,
} from "shared/jobs/lineLayout";
import {
	CARTS_FROM,
	CARTS_TO,
	CART_GAP,
	CART_SPEED,
	CHECKERS,
	CHECKPOINTS,
	LANE_Z,
	LOOK_SECONDS,
	lookPattern,
	nextLane,
	pushedLane,
	SHIFT_START,
	SLIP,
	STAGGER,
	TENT,
	VIEW,
	watchedLane,
} from "shared/jobs/shiftLayout";
import { secondsFor } from "shared/jobs/track";
import {
	DOCK_ORDER,
	DOCKS,
	LAST_STOP,
	LEAVES_AFTER,
	planTruck,
	STRIPES,
	TRUCK_FROM,
	TRUCK_SIZE,
	TRUCK_SPEED,
} from "shared/jobs/truckLayout";
import { Rng } from "shared/rng";
import { Block, Rect, Spot } from "shared/world/districtLayout";
import {
	FACTORY_BLOCKS,
	FACTORY_BOUNDS,
	FACTORY_CAR,
	FACTORY_SECOND_EXIT,
	FACTORY_START,
	SHUTTER,
} from "shared/world/factoryLayout";

/** Real setups come from far apart, and neighbouring seeds start out much alike. */
const SPREAD = 4999;
const CLOSED: ReadonlyArray<Block> = [...FACTORY_BLOCKS, SHUTTER.block];
const canReach = reachable(FACTORY_BOUNDS, CLOSED, FACTORY_START);
const solid = FACTORY_BLOCKS.filter((block) => block.y1 > 1.5 && block.name !== "Car");

/** Does something this wide hit a wall on its way? Every studs of the route is tried. */
function hits(route: ReadonlyArray<Spot>, half: number, height: number): string | undefined {
	for (let i = 1; i < route.size(); i++) {
		const [a, b] = [route[i - 1], route[i]];
		const steps = math.ceil(math.max(math.abs(b.x - a.x), math.abs(b.z - a.z)));
		for (let step = 0; step <= steps; step++) {
			const x = a.x + ((b.x - a.x) * step) / steps;
			const z = a.z + ((b.z - a.z) * step) / steps;
			const body: Rect = { x0: x - half, x1: x + half, z0: z - half, z1: z + half };
			const wall = solid.find((block) => block.y0 < height && overlaps(body, block));
			if (wall !== undefined) return `${wall.name} at (${math.floor(x)}, ${math.floor(z)})`;
		}
	}
	return undefined;
}

function walk(route: ReadonlyArray<Spot>): number {
	let total = 0;
	for (let i = 1; i < route.size(); i++) {
		total += math.sqrt((route[i].x - route[i - 1].x) ** 2 + (route[i].z - route[i - 1].z) ** 2);
	}
	return total;
}

describe("Ride the line", () => {
	it("puts both switches and every landing within reach", () => {
		for (const spot of [SWITCHES.dock, SWITCHES.yard, LANDINGS.dock, LANDINGS.yard, LANDINGS.bin]) {
			if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
	});

	it("never leaves anyone waiting long for the case", () => {
		for (const ending of ["dock", "yard", "bin"] as ReadonlyArray<Ending>) {
			expect(secondsFor({ points: branch(ending), speed: BRANCH_SPEED })).toBeLessThan(12);
		}
	});

	it("rolls the freight cart between the sentries and the way out, touching nothing", () => {
		expect(hits(CART_ROUTE, CART_SIZE.Z / 2, CART_SIZE.Y)).toBe(undefined);
		for (const sentry of LINE_SENTRIES) expect(sentry.z).toBeLessThan(CART_ROUTE[0].z);
	});
});

describe("Shift change", () => {
	it("keeps the lanes free, and the start, the checkers and the car beside them", () => {
		for (const z of LANE_Z) {
			expect(
				hits(
					[
						{ x: CARTS_FROM, z },
						{ x: CARTS_TO, z },
					],
					2,
					5,
				),
			).toBe(undefined);
			for (const each of [SHIFT_START, FACTORY_CAR]) expect(math.abs(each.z - z)).toBeGreaterThan(-1);
		}
		for (const spot of [SHIFT_START, ...CHECKERS, { x: CARTS_TO + 5 - 4, z: LANE_Z[1] }])
			expect(canReach(spot)).toBe(true);
		expect(TENT.x).toBeGreaterThan(CARTS_TO);
		expect(findTrap(FACTORY_BLOCKS)).toBe(undefined);
	});

	it("staggers the lanes so a cart always fits between two others", () => {
		for (const a of STAGGER) {
			for (const b of STAGGER) {
				if (a === b) continue;
				const gap = math.abs(a - b) % CART_GAP;
				expect(math.min(gap, CART_GAP - gap)).toBeGreaterThanOrEqual(6);
			}
		}
	});

	it("always leaves a lane that nobody looks into while a cart goes by", () => {
		const passing = (VIEW * 2) / CART_SPEED;
		expect(passing).toBeLessThan(LOOK_SECONDS);
		for (let seed = 1; seed <= 200; seed++) {
			const pattern = lookPattern(new Rng(seed * SPREAD));
			for (let t = 0; t < 60; t += 0.5) {
				const watched = new Set([watchedLane(pattern, t), watchedLane(pattern, t + passing)]);
				expect(watched.size()).toBeLessThan(3);
				expect(nextLane(pattern, t) !== watchedLane(pattern, t)).toBe(true);
			}
		}
	});

	it("pushes away from the Boss, and never off the street", () => {
		expect(pushedLane(1, LANE_Z[1], LANE_Z[1] + 4)).toBe(0);
		expect(pushedLane(1, LANE_Z[1], LANE_Z[1] - 4)).toBe(2);
		expect(pushedLane(0, LANE_Z[0], LANE_Z[0] + 4)).toBe(undefined);
		expect(pushedLane(2, LANE_Z[2], LANE_Z[2] - 4)).toBe(undefined);
		// Both checkpoints come after there has been time to get there.
		for (const x of CHECKPOINTS) expect((x - CARTS_FROM - STAGGER[1]) / CART_SPEED).toBeGreaterThan(5);
		expect(SLIP).toBeLessThan(CART_GAP / 3);
	});
});

describe("Wrong truck", () => {
	it("has one stripe for every dock, and the truck always wears the right one", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 200; seed++) {
			const { board, dock, stripe } = planTruck(new Rng(seed * SPREAD));
			expect(new Set(board.map((each) => each.name)).size()).toBe(STRIPES.size());
			expect(board[DOCK_ORDER.indexOf(dock)].name).toBe(stripe.name);
			seen.add(`${dock}${stripe.name}`);
		}
		expect(seen.size()).toBe(9);
	});

	it("drives without touching a wall, there and back", () => {
		for (const dock of DOCK_ORDER) {
			const hit = hits([TRUCK_FROM, ...DOCKS[dock].route], TRUCK_SIZE.X / 2, TRUCK_SIZE.Y);
			if (hit !== undefined) throw `${dock}: ${hit}`;
		}
	});

	it("can be beaten to every dock on foot, but not by waiting to see", () => {
		const gate: Spot = { x: 0, z: -45 };
		const onFoot: Record<string, ReadonlyArray<Spot>> = {
			"loading bay": [FACTORY_START, gate, { x: 16, z: -70 }, DOCKS["loading bay"].case],
			stores: [FACTORY_START, gate, { x: -14, z: -70 }, DOCKS.stores.case],
			"side door": [
				FACTORY_START,
				gate,
				{ x: 0, z: -123 },
				{ x: -45, z: -135 },
				{ x: -58, z: -152 },
				DOCKS["side door"].case,
			],
		};
		for (const dock of DOCK_ORDER) {
			expect(canReach(DOCKS[dock].case)).toBe(true);
			const truck = LEAVES_AFTER + walk([TRUCK_FROM, ...DOCKS[dock].route]) / TRUCK_SPEED;
			const boss = walk(onFoot[dock]) / SPRINT_SPEED;
			if (boss + 3 > truck) throw `${dock}: ${boss} s on foot, ${truck} s by truck`;
			if (boss < truck - 14) throw `${dock}: ${truck - boss} s of waiting`;
		}
		expect(canReach({ x: LAST_STOP.x, z: LAST_STOP.z + 12 })).toBe(true);
	});

	it("never means a long carry back", () => {
		const back: ReadonlyArray<ReadonlyArray<Spot>> = [
			[DOCKS["loading bay"].case, { x: 16, z: -70 }, { x: 0, z: -45 }, FACTORY_CAR],
			[DOCKS.stores.case, { x: -14, z: -70 }, { x: 0, z: -45 }, FACTORY_CAR],
			[DOCKS["side door"].case, { x: -78, z: -45 }, FACTORY_SECOND_EXIT],
		];
		for (const route of back) expect(walk(route) / CARRY_SPEED).toBeLessThan(18);
	});
});
