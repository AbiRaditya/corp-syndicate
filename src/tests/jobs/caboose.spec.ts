import { describe, expect, it } from "../framework";
import { checkBends, checkGround, checkScenery, checkWay } from "../placeChecks";
import { DOCK_AT, GRADE_LENGTH, Runaway, slopeAt, TOP_SPEED } from "shared/jobs/cabooseRules";
import {
	CABOOSE_START,
	DOCK_X,
	GRADE,
	GRADE_BLOCKS,
	GRADE_GIVE_UP,
	LINE_ONE_Z,
	PLATFORM_CREW,
	PLATFORM_EXIT,
	RAIL_BOUNDS,
	STATION,
	TRESTLES,
} from "shared/jobs/railLayout";
import { caboosePieces, GRADE_BOARDS, GRADE_SCENERY } from "shared/jobs/railScenery";
import { pointAt } from "shared/jobs/route";
import { MOST_TEXT } from "shared/tags";

const STEP = 0.15;

/** Roll until it stands in the zone. `brake` says whether the brake is on. */
function roll(brake: (run: Runaway) => boolean, most = 400): { run: Runaway; seconds: number } {
	const run = new Runaway();
	let seconds = 0;
	while (!run.docked && seconds < most) {
		run.braking = brake(run);
		seconds += STEP;
		run.step(STEP, run.along + run.speed * STEP);
		if (run.task().size() > MOST_TEXT) throw `"${run.task()}" is too long`;
		if (math.abs(run.speed) > TOP_SPEED) throw "too fast";
	}
	return { run, seconds };
}

describe("Night Whistle grade yard", () => {
	it("can be walked from the start to the clerk, and not left", () => {
		checkGround(RAIL_BOUNDS, GRADE_BLOCKS, CABOOSE_START, [PLATFORM_EXIT, GRADE_GIVE_UP, ...PLATFORM_CREW]);
	});

	it("has a clear way down, on trestles that reach it", () => {
		checkWay(
			"the caboose",
			GRADE,
			4.4,
			GRADE_BLOCKS.filter((block) => block.name !== "Trestle"),
		);
		checkBends("the grade", GRADE);
		for (const { X, Y, Z } of TRESTLES) {
			let gap = math.huge;
			for (let along = 0; along < GRADE_LENGTH; along += 0.5) {
				gap = math.min(gap, pointAt(GRADE, along).sub(new Vector3(X, Y, Z)).Magnitude);
			}
			expect(gap).toBeLessThan(0.6);
		}
	});

	it("falls all the way to the platform and climbs beyond it", () => {
		const dock = pointAt(GRADE, DOCK_AT);
		expect(dock.X).toBeCloseTo(DOCK_X, 2);
		expect(dock.Z).toBeCloseTo(LINE_ONE_Z, 2);
		expect(dock.Y).toBeCloseTo(0, 2);
		for (let along = 1; along < GRADE_LENGTH; along += 2) {
			if (along < DOCK_AT - 1) expect(slopeAt(along) * 60).toBeGreaterThan(1);
			else if (along > DOCK_AT + 1) expect(slopeAt(along) * 60).toBeLessThan(-1);
		}
	});

	it("stays small enough for a phone and honest about what is solid", () => {
		checkScenery(STATION, GRADE_BLOCKS, GRADE_SCENERY, GRADE_BOARDS, 30 + caboosePieces().size() + 8, [
			// The bank under the low track is solid, and nobody walks through the trestles higher up.
			"TrackBed",
			"Rail",
			"Sleeper",
			"BrakeMark",
		]);
	});
});

describe("Night Whistle runaway", () => {
	it("stops in one go for somebody who brakes in time", () => {
		const { run, seconds } = roll((each) => each.braking || each.restsAt() >= DOCK_AT - 2);
		expect(run.docked).toBe(true);
		expect(run.missed).toBe(0);
		expect(seconds).toBeGreaterThan(12);
		expect(seconds).toBeLessThan(40);
	});

	it("gives half a second either way when braking", () => {
		for (const early of [-10, -6, 0, 6]) {
			const { run } = roll((each) => each.braking || each.restsAt() >= DOCK_AT + early);
			expect(run.docked).toBe(true);
			expect(run.missed).toBe(0);
		}
	});

	it("rolls back for another try when it goes past, and again after that", () => {
		// Asleep until it has been past twice, then awake.
		const { run, seconds } = roll((each) => each.missed >= 2 && (each.braking || each.inZone()));
		expect(run.missed).toBeGreaterThanOrEqual(2);
		expect(run.docked).toBe(true);
		expect(seconds).toBeLessThan(120);
	});

	it("never runs off either end, even without a hand on the brake", () => {
		const run = new Runaway();
		for (let i = 0; i < 2000 && !run.docked; i++) {
			run.step(STEP, run.along + run.speed * STEP);
			expect(run.along < GRADE_LENGTH - 2).toBe(true);
			expect(run.along >= 0).toBe(true);
		}
		expect(run.docked).toBe(true);
	});

	it("moves on again wherever it stopped too soon", () => {
		for (const stopAt of [20, 90, 160, 250, 300, 340]) {
			let stopped = false;
			const { run } = roll((each) => {
				if (each.speed === 0) stopped = true;
				if (!stopped) return each.along > stopAt;
				if (each.speed === 0) return false;
				return each.braking || (each.restsAt() - DOCK_AT) * math.sign(each.speed) >= -2;
			});
			if (!run.docked) throw `braking at ${stopAt} ends at ${run.along}, speed ${run.speed}, ${run.braking}`;
		}
	});
});
