import { describe, expect, it } from "../framework";
import { FAMILIES_PER_SERVER, MIN_ROUTE_HEIGHT, MIN_ROUTE_WIDTH } from "shared/config/balance";
import { Block, Post, Rect, Spot } from "shared/world/districtLayout";
import {
	FACTORY_BLOCKS,
	FACTORY_BOUNDS,
	FACTORY_CAR,
	FACTORY_PASSAGES,
	FACTORY_PLACEMENTS,
	FACTORY_ROUTES,
	FACTORY_START,
	PAYROLL_CASE,
	PAYROLL_RIVALS,
	PICKUP_RIVALS,
	SHUTTER,
	VAULT_CASES,
} from "shared/world/factoryLayout";
import { Placement, PLACEMENTS, toWorld, worldBounds } from "shared/world/worldMap";

/** Half the width a loaded carrier needs. */
const CARRIER_RADIUS = 2;
/** Standing eye height, as crew see it. */
const EYE = 4.5;
const CLOSED: ReadonlyArray<Block> = [...FACTORY_BLOCKS, SHUTTER.block];
const COLUMNS = FACTORY_BOUNDS.x1 - FACTORY_BOUNDS.x0;
const ROWS = FACTORY_BOUNDS.z1 - FACTORY_BOUNDS.z0;

function overlaps(a: Rect, b: Rect): boolean {
	return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

const cellOf = (spot: Spot) =>
	math.floor(spot.z - FACTORY_BOUNDS.z0) * COLUMNS + math.floor(spot.x - FACTORY_BOUNDS.x0);
const spotOf = (cell: number): Spot => ({
	x: FACTORY_BOUNDS.x0 + (cell % COLUMNS) + 0.5,
	z: FACTORY_BOUNDS.z0 + math.floor(cell / COLUMNS) + 0.5,
});

/** Shortest way over a one-stud floor plan, or undefined. Anything between knee and head height blocks. */
function route(
	from: Spot,
	to: Spot,
	blocks: ReadonlyArray<Block>,
	closed: ReadonlyArray<Rect> = [],
): Array<Spot> | undefined {
	const blocked = new Array<boolean>(COLUMNS * ROWS, false);
	const fill = (rect: Rect, grow: number) => {
		const c0 = math.max(0, math.floor(rect.x0 - grow - FACTORY_BOUNDS.x0));
		const c1 = math.min(COLUMNS, math.ceil(rect.x1 + grow - FACTORY_BOUNDS.x0));
		const r0 = math.max(0, math.floor(rect.z0 - grow - FACTORY_BOUNDS.z0));
		const r1 = math.min(ROWS, math.ceil(rect.z1 + grow - FACTORY_BOUNDS.z0));
		for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) blocked[r * COLUMNS + c] = true;
	};
	for (const block of blocks) if (block.y0 < 5 && block.y1 > 1.5) fill(block, CARRIER_RADIUS);
	for (const rect of closed) fill(rect, 0);

	const start = cellOf(from);
	const goal = cellOf(to);
	if (blocked[start]) throw `(${from.x}, ${from.z}) is inside something solid`;
	const cameFrom = new Array<number>(COLUMNS * ROWS, -1);
	cameFrom[start] = start;
	const queue = [start];
	// A while loop on purpose: roblox-ts reads a for loop's limit once, but this queue grows.
	let head = 0;
	while (head < queue.size() && cameFrom[goal] === -1) {
		const at = queue[head];
		head++;
		const c = at % COLUMNS;
		const visit = (cell: number, ok: boolean) => {
			if (!ok || blocked[cell] || cameFrom[cell] !== -1) return;
			cameFrom[cell] = at;
			queue.push(cell);
		};
		visit(at - 1, c > 0);
		visit(at + 1, c < COLUMNS - 1);
		visit(at - COLUMNS, at >= COLUMNS);
		visit(at + COLUMNS, at < COLUMNS * (ROWS - 1));
	}
	if (cameFrom[goal] === -1) return undefined;
	const path = [spotOf(goal)];
	let cell = goal;
	while (cell !== start) {
		cell = cameFrom[cell];
		path.push(spotOf(cell));
	}
	return path;
}

/** Can someone standing at a see someone standing at b? */
function canSee(a: Spot, b: Spot, blocks: ReadonlyArray<Block>): boolean {
	return blocks.every((block) => {
		if (block.y0 > EYE || block.y1 < EYE) return true;
		let enter = 0;
		let leave = 1;
		const clip = (from: number, delta: number, low: number, high: number): boolean => {
			if (math.abs(delta) < 1e-6) return from >= low && from <= high;
			const t0 = (low - from) / delta;
			const t1 = (high - from) / delta;
			enter = math.max(enter, math.min(t0, t1));
			leave = math.min(leave, math.max(t0, t1));
			return enter <= leave;
		};
		return !(clip(a.x, b.x - a.x, block.x0, block.x1) && clip(a.z, b.z - a.z, block.z0, block.z1));
	});
}

const objectives: ReadonlyArray<Spot> = [PAYROLL_CASE, ...VAULT_CASES];
const rivals: ReadonlyArray<Post> = [...PAYROLL_RIVALS, ...PICKUP_RIVALS];

function expectRoutes(from: Spot, closed: ReadonlyArray<Rect>): void {
	for (const spot of objectives) {
		if (route(from, spot, CLOSED, closed) === undefined) throw `(${spot.x}, ${spot.z}) cannot be reached`;
	}
}

describe("Factory doorways", () => {
	it("are wide and tall enough for three people with a crate, with nothing in them", () => {
		for (const passage of FACTORY_PASSAGES) {
			expect(passage.width).toBeGreaterThanOrEqual(MIN_ROUTE_WIDTH);
			expect(passage.height).toBeGreaterThanOrEqual(MIN_ROUTE_HEIGHT);
			for (const block of FACTORY_BLOCKS) {
				if (block.y1 <= 1.5 || block.y0 >= passage.height) continue;
				if (overlaps(passage, block)) throw `${block.name} blocks ${passage.name}`;
			}
		}
	});
});

describe("Factory floor plan", () => {
	it("leaves no gap that is too narrow to walk through but wide enough to get stuck in", () => {
		const solid = CLOSED.filter((block) => block.y0 < 3 && block.y1 > 1.5);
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

	it("keeps every spot and rival post clear of solids and inside the level", () => {
		for (const spot of [FACTORY_START, FACTORY_CAR, SHUTTER.beside, ...objectives, ...rivals]) {
			const body: Rect = { x0: spot.x - 2, x1: spot.x + 2, z0: spot.z - 2, z1: spot.z + 2 };
			for (const block of CLOSED) {
				if (block.y0 < 5 && block.y1 > 0.2 && overlaps(body, block)) {
					throw `(${spot.x}, ${spot.z}) is inside ${block.name}`;
				}
			}
			expect(spot.x > FACTORY_BOUNDS.x0 && spot.x < FACTORY_BOUNDS.x1).toBe(true);
			expect(spot.z > FACTORY_BOUNDS.z0 && spot.z < FACTORY_BOUNDS.z1).toBe(true);
		}
	});
});

describe("Factory routes", () => {
	it("reach everything from the start with the shutter closed", () => {
		for (const spot of [FACTORY_CAR, SHUTTER.beside, ...objectives, ...rivals]) {
			if (route(FACTORY_START, spot, CLOSED) === undefined) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
	});

	it("reach every case by the yard alone and by the alley alone", () => {
		expectRoutes(FACTORY_CAR, [FACTORY_ROUTES.alley]);
		expectRoutes(FACTORY_CAR, [FACTORY_ROUTES.yard]);
	});

	it("notice when both ways are closed", () => {
		const closed = [FACTORY_ROUTES.alley, FACTORY_ROUTES.yard];
		for (const spot of objectives) expect(route(FACTORY_CAR, spot, CLOSED, closed)).toBeUndefined();
	});

	it("reach the vault by its front door alone and by its back door alone", () => {
		expectRoutes(FACTORY_CAR, [FACTORY_ROUTES.backLane]);
		expectRoutes(FACTORY_CAR, [FACTORY_ROUTES.vaultFront]);
		const closed = [FACTORY_ROUTES.backLane, FACTORY_ROUTES.vaultFront];
		for (const spot of VAULT_CASES) expect(route(FACTORY_CAR, spot, CLOSED, closed)).toBeUndefined();
	});

	it("get shorter through the yard once the shutter is gone", () => {
		const before = route(FACTORY_CAR, PAYROLL_CASE, CLOSED, [FACTORY_ROUTES.alley])!.size();
		const after = route(FACTORY_CAR, PAYROLL_CASE, FACTORY_BLOCKS, [FACTORY_ROUTES.alley])!.size();
		expect(before - after).toBeGreaterThanOrEqual(50);
	});
});

describe("Factory lines of sight", () => {
	it("hide the start and the car from every rival, shutter open or closed", () => {
		for (const post of rivals) {
			for (const spot of [FACTORY_START, FACTORY_CAR]) {
				if (canSee(post, spot, FACTORY_BLOCKS)) throw `(${post.x}, ${post.z}) sees (${spot.x}, ${spot.z})`;
			}
		}
	});

	it("let the yard guard watch the crossing, but not a Fixer at the shutter", () => {
		expect(canSee(PAYROLL_RIVALS[0], { x: 0, z: -56 }, CLOSED)).toBe(true);
		expect(canSee(PAYROLL_RIVALS[0], { x: 30, z: -100 }, CLOSED)).toBe(true);
		expect(canSee(PAYROLL_RIVALS[0], SHUTTER.beside, CLOSED)).toBe(false);
	});

	it("give the alley route far more cover than the yard route", () => {
		const seenShare = (closed: Rect, watchers: ReadonlyArray<Post>) => {
			const path = route(FACTORY_START, PAYROLL_CASE, CLOSED, [closed])!;
			const seen = path.filter((spot) => watchers.some((post) => canSee(post, spot, CLOSED)));
			return seen.size() / path.size();
		};
		// Only the few steps across the street, past the open main gate, can be seen at all.
		expect(seenShare(FACTORY_ROUTES.yard, [PAYROLL_RIVALS[0]])).toBeLessThanOrEqual(0.1);
		expect(seenShare(FACTORY_ROUTES.yard, PAYROLL_RIVALS)).toBeLessThanOrEqual(0.1);
		expect(seenShare(FACTORY_ROUTES.alley, [PAYROLL_RIVALS[0]])).toBeGreaterThanOrEqual(0.25);
	});
});

describe("Factory placements", () => {
	const boundsOf = (placement: Placement): Rect => {
		const a = toWorld(placement, { x: FACTORY_BOUNDS.x0, z: FACTORY_BOUNDS.z0 });
		const b = toWorld(placement, { x: FACTORY_BOUNDS.x1, z: FACTORY_BOUNDS.z1 });
		return { x0: math.min(a.x, b.x), x1: math.max(a.x, b.x), z0: math.min(a.z, b.z), z1: math.max(a.z, b.z) };
	};
	/** Studs between the nearest edges. */
	const apart = (a: Rect, b: Rect) => {
		const x = math.max(0, a.x0 - b.x1, b.x0 - a.x1);
		const z = math.max(0, a.z0 - b.z1, b.z0 - a.z1);
		return math.sqrt(x * x + z * z);
	};

	it("give every family its own, far from the city and each other", () => {
		const factories = FACTORY_PLACEMENTS.map((placement) => boundsOf(placement));
		expect(factories.size()).toBe(FAMILIES_PER_SERVER);
		for (let i = 0; i < factories.size(); i++) {
			for (const placement of PLACEMENTS) {
				expect(apart(factories[i], worldBounds(placement))).toBeGreaterThanOrEqual(700);
			}
			for (let j = i + 1; j < factories.size(); j++) {
				expect(apart(factories[i], factories[j])).toBeGreaterThanOrEqual(500);
			}
		}
	});
});
