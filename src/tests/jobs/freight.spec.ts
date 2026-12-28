import { describe, expect, it } from "../framework";
import { reachable } from "../floorplan";
import { checkGround, checkScenery } from "../placeChecks";
import { distance } from "shared/carry/carryRules";
import {
	CraneTest,
	Lever,
	needleAt,
	otherSide,
	PAPER,
	planCrane,
	SHORT,
	swayOf,
	swayPath,
} from "shared/jobs/craneRules";
import {
	CRANE_BLOCKS,
	CRANE_Z,
	DECK,
	FREIGHT_BOUNDS,
	FREIGHT_GIVE_UP,
	FREIGHT_START,
	LEVER_REACH,
	LEVERS,
	PAD_SNAP,
	PAD_X,
	SIDES,
	SLIP_EXIT,
	STAND_X,
	SWING_FAR,
	SWING_NEAR,
	YARD,
} from "shared/jobs/freightLayout";
import {
	CRANE_BOARDS,
	CRANE_SCENERY,
	LOAD_HALF,
	loadPieces,
	YARD_BOARDS,
	YARD_SCENERY,
} from "shared/jobs/freightScenery";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";

const LEVER_IDS: ReadonlyArray<Lever> = ["left", "right", "pad"];
const loadParts = loadPieces("left", 3).size() + loadPieces("right", 2).size();

describe("Short Weight crane yard", () => {
	const spots = [LEVERS.left, LEVERS.right, LEVERS.pad, SLIP_EXIT, FREIGHT_GIVE_UP];

	it("can be walked from end to end, and not left", () => {
		checkGround(FREIGHT_BOUNDS, CRANE_BLOCKS, FREIGHT_START, spots);
	});

	it("keeps everyone out from under the loads", () => {
		const canReach = reachable(FREIGHT_BOUNDS, CRANE_BLOCKS, FREIGHT_START);
		for (let x = -60; x <= 60; x += 5) for (const z of [-74, -84, -110]) expect(canReach({ x, z })).toBe(false);
	});

	it("puts the first lever in sight, within a few steps", () => {
		expect(distance(FREIGHT_START, LEVERS.right)).toBeLessThanOrEqual(20);
		expect(distance(LEVERS.left, LEVERS.right)).toBeGreaterThan(LEVER_REACH * 2);
		expect(distance(LEVERS.right, LEVERS.pad)).toBeGreaterThan(LEVER_REACH * 2);
		// The way out is beside the last lever, and giving up is not.
		expect(distance(LEVERS.pad, SLIP_EXIT)).toBeLessThanOrEqual(6);
		for (const lever of LEVER_IDS) expect(distance(FREIGHT_GIVE_UP, LEVERS[lever])).toBeGreaterThan(30);
	});

	it("stays small enough for a phone and honest about what is solid", () => {
		// The car, two loads, springs, three switches, the crane's chain, needle, readout, frame and slip.
		const byHand = 30 + loadParts + 8 + 15 + 8 + 7;
		checkScenery(
			{ ...YARD, z0: -69 },
			CRANE_BLOCKS,
			[...YARD_SCENERY, ...CRANE_SCENERY],
			[...YARD_BOARDS, ...CRANE_BOARDS],
			byHand,
		);
	});
});

describe("Short Weight crane test", () => {
	const act = (test: CraneTest, lever: Lever, x: number): string | undefined => {
		const offer = test.offer(lever, x);
		if (offer === undefined) return undefined;
		const { move, load } = offer;
		if (move === "lift") test.hung(load);
		else if (move === "set down") test.landed(load);
		else if (move === "swap") {
			test.landed(otherSide(load));
			test.hung(load);
		} else if (move === "swing") test.swinging = true;
		else test.drop(x);
		return move;
	};

	it("hides the short load on either side, the same way for the same setup", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 50; seed++) {
			const light = planCrane(new Rng(seed * 7919));
			expect(planCrane(new Rng(seed * 7919))).toBe(light);
			seen.add(light);
		}
		expect(seen.size()).toBe(2);
	});

	it("is over in three pulls for someone who reads the springs", () => {
		for (const light of SIDES) {
			const test = new CraneTest(light);
			expect(act(test, light, STAND_X[light])).toBe("lift");
			expect(act(test, "pad", STAND_X[light])).toBe("swing");
			expect(test.offer("pad", STAND_X[light])).toBe(undefined);
			expect(act(test, "pad", PAD_X)).toBe("let go");
			expect(test.isDone()).toBe(true);
			for (const lever of LEVER_IDS) expect(test.offer(lever, PAD_X)).toBe(undefined);
		}
	});

	it("rolls a full load away for good, so only the short one is left", () => {
		for (const light of SIDES) {
			const test = new CraneTest(light);
			const full = otherSide(light);
			act(test, full, 0);
			act(test, "pad", 0);
			act(test, "pad", PAD_X - PAD_SNAP);
			expect(test.places[full]).toBe("checked");
			expect(test.isDone()).toBe(false);
			expect(test.offer(full, 0)).toBe(undefined);
			expect(test.offer(light, 0)?.move).toBe("lift");
		}
	});

	it("catches every miss where the magnet can reach it, clear of the pad and of the other load", () => {
		for (let x = DECK[0]; x <= SWING_FAR; x++) {
			for (let y = DECK[0]; y <= 32; y += 4) {
				const test = new CraneTest("left");
				for (const [load, at] of [
					["right", y],
					["left", x],
				] as const) {
					act(test, load, 0);
					act(test, "pad", 0);
					act(test, "pad", at);
				}
				if (math.abs(x - PAD_X) <= PAD_SNAP) {
					expect(test.isDone()).toBe(true);
					continue;
				}
				const lies = test.deckX.left;
				expect(lies - LOAD_HALF).toBeGreaterThanOrEqual(DECK[0]);
				expect(lies + LOAD_HALF).toBeLessThanOrEqual(DECK[1] + 1);
				expect(math.abs(lies - PAD_X)).toBeGreaterThanOrEqual(PAD_SNAP + LOAD_HALF);
				expect(math.abs(lies - test.deckX.right)).toBeGreaterThanOrEqual(LOAD_HALF * 2);
				expect(test.offer("left", 0)?.move).toBe("lift");
			}
		}
	});

	it("can always still be won, whatever has been pulled before", () => {
		for (let seed = 1; seed <= 300; seed++) {
			const rng = new Rng(seed * 104729);
			const test = new CraneTest(planCrane(rng));
			for (let i = 0; i < 25 && !test.isDone(); i++) {
				act(test, LEVER_IDS[rng.nextInteger(0, 2)], rng.nextInteger(DECK[0], SWING_FAR));
				expect(test.task().size()).toBeLessThanOrEqual(MOST_TEXT);
				for (const lever of LEVER_IDS) {
					const label = test.offer(lever, 10)?.label ?? "";
					expect(label.size()).toBeLessThanOrEqual(MOST_TEXT);
				}
			}
			const { light } = test;
			if (test.swinging) act(test, "pad", 10);
			if (test.hanging() !== light && !test.isDone()) act(test, light, 0);
			if (!test.isDone()) {
				act(test, "pad", 0);
				act(test, "pad", PAD_X);
			}
			expect(test.isDone()).toBe(true);
		}
	});

	it("gives at least a second and a half over the pad on every slow pass", () => {
		expect((PAD_SNAP * 2) / 10).toBeGreaterThanOrEqual(1.5);
		expect(SWING_FAR).toBeGreaterThan(PAD_X + PAD_SNAP);
		expect(SWING_NEAR).toBeLessThan(PAD_X - PAD_SNAP);
	});

	it("shows the difference on the needle and in the sway", () => {
		expect(needleAt(PAPER)).toBe(60);
		expect(needleAt(SHORT)).toBe(0);
		expect(swayOf(SHORT)).toBeGreaterThan(swayOf(PAPER) * 3);
		const at = new Vector3(10, 17, CRANE_Z);
		const path = swayPath(at, swayOf(SHORT), 1);
		expect(path[0]).toEqual(at);
		expect(path[path.size() - 1].sub(at).Magnitude).toBeLessThan(0.01);
		for (const point of path) expect(point.Y).toBeGreaterThanOrEqual(at.Y);
	});
});
