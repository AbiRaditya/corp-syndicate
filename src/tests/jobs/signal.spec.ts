import { describe, expect, it } from "../framework";
import { checkBends, checkGround, checkScenery, checkWay } from "../placeChecks";
import { distance } from "shared/carry/carryRules";
import {
	CABIN,
	CABIN_CREW,
	CABIN_FLOOR,
	CABIN_SPOT,
	RAIL_BOUNDS,
	RAIL_GIVE_UP,
	SIGNAL_BLOCKS,
	SIGNAL_EXIT,
	SIGNAL_LEVERS,
	SIGNAL_REACH,
	SIGNAL_START,
	STATION,
} from "shared/jobs/railLayout";
import { enginePieces, railcarPieces, SIGNAL_BOARDS, SIGNAL_SCENERY, wagonPieces } from "shared/jobs/railScenery";
import { pointAt } from "shared/jobs/route";
import {
	CAR_HALF,
	CROSSINGS,
	halfOf,
	planSignals,
	SignalYard,
	stretchOf,
	TRAIN_IDS,
	TrainId,
	TRAINS,
} from "shared/jobs/signalRules";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";

const plan = (seed: number) => planSignals(new Rng(seed * 7919));

/** No two trains ever share a crossing. */
function checkApart(yard: SignalYard): void {
	for (const crossing of CROSSINGS) {
		if (TRAIN_IDS.filter((id) => yard.occupies(id, crossing)).size() > 1) throw "two trains on one crossing";
	}
	for (const id of TRAIN_IDS) {
		const { at } = yard.trains[id];
		const most = id === "clerk" ? TRAINS[id].length : TRAINS[id].length - halfOf(id);
		if (at < halfOf(id) - 0.01 || at > most + 0.01) throw `the ${id} is off its rails`;
	}
}

/** Give one train the green for a while. Returns how long it really took. */
function run(yard: SignalYard, id: TrainId, enough: () => boolean, most = 60): number {
	yard.grant(id);
	let seconds = 0;
	while (yard.green === id && !enough() && seconds < most) {
		seconds += 0.1;
		const { studs, why } = yard.ahead(id);
		if (studs <= 0.01) yard.stopped(why);
		else yard.moved(TRAINS[id].speed * 0.1);
		checkApart(yard);
		if (yard.task().size() > MOST_TEXT) throw `"${yard.task()}" is too long`;
	}
	return seconds;
}

/** Do what the line at the top of the screen says. */
function solve(yard: SignalYard): number {
	let seconds = 0;
	for (let i = 0; i < 12 && !yard.docked; i++) {
		const by = yard.inTheWay();
		if (by === undefined) seconds += run(yard, "clerk", () => false);
		else {
			const crossing = CROSSINGS.find((each) => each.on.clerk !== undefined && yard.occupies(by, each))!;
			seconds += run(yard, by, () => !yard.occupies(by, crossing));
		}
	}
	return seconds;
}

describe("Night Whistle signal yard", () => {
	it("keeps the ground inside the walls", () => {
		checkGround(RAIL_BOUNDS, SIGNAL_BLOCKS, SIGNAL_START, [RAIL_GIVE_UP]);
	});

	it("has stairs up to the cabin, and rails where there is a drop onto the tracks", () => {
		const steps = SIGNAL_BLOCKS.filter((block) => block.name === "CabinStep");
		expect(steps[0].x0).toBe(CABIN.x1);
		expect(steps[0].y1).toBe(CABIN_FLOOR);
		for (let i = 1; i < steps.size(); i++) {
			expect(steps[i].x0).toBe(steps[i - 1].x1);
			expect(steps[i - 1].y1 - steps[i].y1).toBeLessThanOrEqual(1);
		}
		expect(steps[steps.size() - 1].y1).toBeLessThanOrEqual(1);
		expect(SIGNAL_START.x).toBeGreaterThan(steps[steps.size() - 1].x1);
		// Nobody jumps over the wall from up there either.
		const wall = SIGNAL_BLOCKS.find((block) => block.name === "SouthWall")!;
		expect(wall.y1).toBeGreaterThan(CABIN_FLOOR + 8);
	});

	it("puts every lever a few steps from the next, and the book beside them", () => {
		for (const spot of [CABIN_SPOT, SIGNAL_EXIT, ...CABIN_CREW, ...TRAIN_IDS.map((id) => SIGNAL_LEVERS[id])]) {
			expect(spot.x > CABIN.x0 + 2 && spot.x < CABIN.x1 - 2).toBe(true);
			expect(spot.z > CABIN.z0 + 2 && spot.z < CABIN.z1 - 2).toBe(true);
		}
		expect(distance(SIGNAL_LEVERS.clerk, SIGNAL_LEVERS.express)).toBeGreaterThan(SIGNAL_REACH * 2);
		expect(distance(SIGNAL_LEVERS.express, SIGNAL_LEVERS.freight)).toBeGreaterThan(SIGNAL_REACH * 2);
		expect(distance(SIGNAL_EXIT, SIGNAL_LEVERS.clerk)).toBeLessThanOrEqual(15);
	});

	it("has nothing standing on any line, and no sharp bends", () => {
		for (const id of TRAIN_IDS) {
			checkWay(TRAINS[id].name, TRAINS[id].way, id === "clerk" ? 6.2 : 4, SIGNAL_BLOCKS);
			checkBends(TRAINS[id].name, TRAINS[id].way);
		}
	});

	it("knows where the lines cross", () => {
		for (const { spot, on } of CROSSINGS) {
			for (const id of TRAIN_IDS) {
				const at = on[id];
				if (at === undefined) continue;
				const point = pointAt(TRAINS[id].way, at);
				expect(distance({ x: point.X, z: point.Z }, spot)).toBeLessThan(0.1);
			}
		}
	});

	it("stays small enough for a phone and honest about what is solid", () => {
		const engines = enginePieces("tealDark", "neonTeal").size() + 1;
		const wagons = wagonPieces("teal").size() + 1;
		const rolling = railcarPieces().size() + 3 + engines * 4 + wagons * 3;
		checkScenery(STATION, SIGNAL_BLOCKS, SIGNAL_SCENERY, SIGNAL_BOARDS, 30 + rolling + 12 + 3 + 3);
	});
});

describe("Night Whistle signals", () => {
	it("starts with somebody in the clerk's way, never twice on one crossing", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 300; seed++) {
			const yard = plan(seed);
			expect(plan(seed).trains).toEqual(yard.trains);
			checkApart(yard);
			const by = yard.inTheWay();
			expect(by !== undefined).toBe(true);
			seen.add(`${by} ${yard.trains.express.way} ${yard.trains.freight.way}`);
		}
		expect(seen.size()).toBe(8);
	});

	it("is solved by doing what the screen says, in about a minute", () => {
		for (let seed = 1; seed <= 300; seed++) {
			const yard = plan(seed);
			const seconds = solve(yard);
			expect(yard.docked).toBe(true);
			expect(seconds).toBeGreaterThan(15);
			expect(seconds).toBeLessThan(75);
			expect(yard.pulls).toBeLessThanOrEqual(6);
		}
	});

	it("never locks up, whatever was pulled before", () => {
		for (let seed = 1; seed <= 200; seed++) {
			const rng = new Rng(seed * 104729);
			const yard = planSignals(rng);
			for (let i = 0; i < 15 && !yard.docked; i++) {
				const id = TRAIN_IDS[rng.nextInteger(0, 2)];
				let left = rng.nextInteger(2, 60);
				yard.green = undefined;
				run(yard, id, () => {
					left -= 1;
					return left < 0;
				});
			}
			solve(yard);
			expect(yard.docked).toBe(true);
		}
	});

	it("brakes short of a taken crossing and lets go of the green", () => {
		const yard = plan(3);
		run(yard, "clerk", () => false);
		expect(yard.docked).toBe(false);
		expect(yard.nearMisses).toBe(1);
		expect(yard.green).toBe(undefined);
		expect(yard.grant("clerk")).toBe(true);
		expect(yard.grant("clerk")).toBe(false);
	});

	it("moves every car of a train the same way and keeps them apart", () => {
		for (const id of TRAIN_IDS) {
			const { cars, length } = TRAINS[id];
			for (const way of [1, -1] as const) {
				const at = length / 2;
				for (const car of cars) {
					const path = stretchOf(id, car, { at, way }, 20);
					expect(lengthOf(path)).toBeCloseTo(20, 2);
					expect(path[0].sub(pointAt(TRAINS[id].way, at + car)).Magnitude).toBeLessThan(0.05);
				}
			}
			for (let i = 1; i < cars.size(); i++) expect(cars[i] - cars[i - 1]).toBeGreaterThan(CAR_HALF * 2);
		}
	});
});
