import { describe, expect, it } from "../framework";
import { reachable } from "../floorplan";
import { checkGround, checkScenery } from "../placeChecks";
import { distance } from "shared/carry/carryRules";
import { WALK_SPEED } from "shared/config/balance";
import { FREIGHT_BOUNDS, FREIGHT_GIVE_UP, FREIGHT_START, YARD } from "shared/jobs/freightLayout";
import {
	cratePieces,
	dollyPieces,
	forkliftPieces,
	RIDE,
	STOCK_BOARDS,
	STOCK_SCENERY,
	YARD_BOARDS,
	YARD_SCENERY,
} from "shared/jobs/freightScenery";
import { pointAt } from "shared/jobs/route";
import {
	BRIDGE_AT,
	BRIDGE_X,
	BUMP,
	bumps,
	DOLLIES,
	DOLLY_GAP,
	DOLLY_SPEED,
	FORK_REACH,
	FORKLIFT,
	inTheOpen,
	LANE_Z,
	LOOP,
	LOOP_LENGTH,
	planStock,
	RETURN_Z,
	SCALE_REACH,
	SCALE_SPOT,
	setAside,
	startOf,
	Stock,
	STOCK_BLOCKS,
	STOCK_EXIT,
	STRIP_Z,
} from "shared/jobs/stockRules";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const spotAt = (dolly: number, seconds: number): Spot => {
	const at = pointAt(LOOP, (startOf(dolly) + seconds * DOLLY_SPEED) % LOOP_LENGTH);
	return { x: at.X, z: at.Z };
};
const LINE = [0, 1, 2, 3, 4, 5, 6, 7];
const dolliesAt = (seconds: number) =>
	LINE.map((dolly): Spot | false => {
		const at = spotAt(dolly, seconds);
		return inTheOpen(at) ? at : false;
	});

describe("Short Weight dolly yard", () => {
	it("can be driven from the forklift to every lane and to the scale, and not left", () => {
		const spots: Array<Spot> = [FORKLIFT, SCALE_SPOT, STOCK_EXIT, FREIGHT_GIVE_UP];
		for (let x = -44; x <= 54; x += 7) for (const z of [LANE_Z, STRIP_Z + 6, RETURN_Z]) spots.push({ x, z });
		checkGround(FREIGHT_BOUNDS, STOCK_BLOCKS, FREIGHT_START, spots);
	});

	it("keeps the dollies clear of everything solid once they are out of the shed", () => {
		const canReach = reachable(FREIGHT_BOUNDS, STOCK_BLOCKS, FREIGHT_START);
		for (let along = 0; along < LOOP_LENGTH; along += 2) {
			const at = pointAt(LOOP, along);
			if (at.X > -48 && !canReach({ x: at.X, z: at.Z })) throw `something is in the way at (${at.X}, ${at.Z})`;
		}
	});

	it("puts the forklift beside the start and the slip beside the scale", () => {
		expect(distance(FREIGHT_START, FORKLIFT)).toBeLessThanOrEqual(15);
		expect(distance(SCALE_SPOT, STOCK_EXIT)).toBeLessThanOrEqual(8);
		for (let i = 0; i < DOLLIES - 1; i++) {
			const { x, z } = setAside(i);
			expect(x > -62 && x < -8 && z < -112).toBe(true);
		}
	});

	it("stays small enough for a phone and honest about what is solid", () => {
		const dolly = dollyPieces().size() + cratePieces(1).size() + 2;
		checkScenery(
			{ ...YARD, z0: -112 },
			STOCK_BLOCKS,
			[...YARD_SCENERY, ...STOCK_SCENERY],
			[...YARD_BOARDS, ...STOCK_BOARDS],
			30 + dolly * DOLLIES + forkliftPieces().size() + 7,
		);
	});
});

describe("Short Weight dollies", () => {
	it("show the light load early, but not before anyone is ready", () => {
		for (let seed = 1; seed <= 100; seed++) {
			const plan = planStock(new Rng(seed * 7919));
			expect(planStock(new Rng(seed * 7919))).toEqual(plan);
			expect(new Set<number>(plan.numbers).size()).toBe(DOLLIES);
			const seconds = ((BRIDGE_AT - startOf(plan.light) + LOOP_LENGTH) % LOOP_LENGTH) / DOLLY_SPEED;
			expect(seconds).toBeGreaterThan(4);
			expect(seconds).toBeLessThan(17);
		}
		expect(RIDE.short).toBeGreaterThan(RIDE.full);
	});

	it("leave gaps wide enough to cross at a walk", () => {
		const crossing = (BUMP.across * 2) / WALK_SPEED;
		const open = (DOLLY_GAP - BUMP.along * 2) / DOLLY_SPEED;
		expect(open).toBeGreaterThan(crossing + 1);
		// Whatever moment a Boss picks up a load, a safe crossing of either lane starts soon.
		for (const z of [LANE_Z, RETURN_Z]) {
			for (let begin = 0; begin < 36; begin++) {
				let found = false;
				for (let wait = 0; wait <= 5 && !found; wait += 0.25) {
					found = true;
					for (let t = 0; t <= crossing; t += 0.1) {
						const here = { x: 6, z: z + BUMP.across - t * WALK_SPEED };
						const near = dolliesAt(begin + wait + t);
						if (near.some((at) => at !== false && bumps(at, here))) found = false;
					}
				}
				expect(found).toBe(true);
			}
		}
	});

	it("can be blocked from either side of a lane and from the strip", () => {
		const stock = new Stock({ numbers: [1, 2, 3, 4, 5, 6, 7, 8], light: 2 });
		stock.driving = true;
		const at = { x: 10, z: LANE_Z };
		const only = LINE.map((dolly): Spot | false => (dolly === 2 ? at : false));
		for (const dz of [FORK_REACH - 1, -(FORK_REACH - 1)]) {
			expect(stock.offer({ x: 10, z: LANE_Z + dz }, only)?.label).toBe("Block load 3 with the forks");
		}
		expect(distance({ x: 0, z: LANE_Z }, { x: 0, z: STRIP_Z })).toBeLessThan(FORK_REACH + 4);
		expect(BRIDGE_X).toBeLessThan(FORKLIFT.x);
	});
});

describe("Short Weight forklift", () => {
	it("wins with the light load and sets full ones aside", () => {
		for (let seed = 1; seed <= 60; seed++) {
			const stock = new Stock(planStock(new Rng(seed * 104729)));
			const { light } = stock.plan;
			stock.driving = true;
			stock.fork(0);
			expect(stock.offer(SCALE_SPOT, dolliesAt(0))?.kind).toBe("weigh");
			expect(stock.weigh()).toBe(false);
			expect(stock.places[0]).toBe("aside");
			stock.fork(light);
			expect(stock.weigh()).toBe(true);
			expect(stock.isDone()).toBe(true);
			expect(stock.offer(SCALE_SPOT, dolliesAt(0))).toBe(undefined);
		}
	});

	it("never loses a load, whatever is forked, swapped, spilled or weighed", () => {
		for (let seed = 1; seed <= 200; seed++) {
			const rng = new Rng(seed * 15485863);
			const stock = new Stock(planStock(rng));
			const { light } = stock.plan;
			stock.driving = true;
			for (let i = 0; i < 40 && !stock.isDone(); i++) {
				const pick = rng.nextInteger(0, 9);
				if (pick < DOLLIES) stock.fork(pick);
				else if (pick === 8) {
					const x = stock.spill(rng.nextInteger(-60, 60));
					if (x !== undefined) expect(x >= -30 && x <= 40).toBe(true);
				} else {
					const [first] = [...stock.spilledAt];
					if (first !== undefined && stock.carried() === undefined) stock.pickUp(first[0]);
					else stock.weigh();
				}
				expect(stock.task().size()).toBeLessThanOrEqual(MOST_TEXT);
				const counts = { line: 0, forks: 0 };
				for (const place of stock.places) {
					if (place === "line") counts.line += 1;
					if (place === "forks") counts.forks += 1;
				}
				expect(counts.forks).toBeLessThanOrEqual(1);
				expect(stock.riding.filter((load) => load !== -1).size()).toBe(counts.line);
				const lying = [...stock.spilledAt];
				for (const [a, ax] of lying) {
					for (const [b, bx] of lying) if (a !== b) expect(math.abs(ax - bx)).toBeGreaterThanOrEqual(6);
				}
			}
			// Finish it from wherever things are.
			if (!stock.isDone()) {
				if (stock.places[light] === "strip") {
					if (stock.carried() !== undefined) stock.weigh();
					stock.pickUp(light);
				} else if (stock.places[light] === "line") stock.fork(stock.riding.indexOf(light));
				expect(stock.weigh()).toBe(true);
			}
		}
	});

	it("says everything in lines that fit", () => {
		for (let seed = 1; seed <= 20; seed++) {
			const stock = new Stock(planStock(new Rng(seed)));
			for (let dolly = 0; dolly < DOLLIES; dolly++) {
				stock.read(dolly);
				expect(stock.task().size()).toBeLessThanOrEqual(MOST_TEXT);
			}
			expect(stock.offer(FORKLIFT, dolliesAt(0))?.kind).toBe("climb on");
			stock.driving = true;
			expect(stock.task().size()).toBeLessThanOrEqual(MOST_TEXT);
			stock.fork(1);
			for (let seconds = 0; seconds < 35; seconds++) {
				for (const z of [LANE_Z + 6, STRIP_Z, RETURN_Z - 5]) {
					const label = stock.offer({ x: 0, z }, dolliesAt(seconds))?.label ?? "";
					expect(label.size()).toBeLessThanOrEqual(MOST_TEXT);
				}
			}
		}
		expect(SCALE_REACH).toBeGreaterThan(6);
	});
});
