import { describe, expect, it } from "../framework";
import { checkBends, checkGround, checkScenery, checkWay } from "../placeChecks";
import { distance } from "shared/carry/carryRules";
import {
	AWAY_SECONDS,
	gazeAt,
	inLamplight,
	Journey,
	Lever,
	LOOKS_SECONDS,
	otherLine,
	planPoints,
	WAGON_SECONDS,
} from "shared/jobs/pointsRules";
import {
	BOARDING,
	BOARDING_REACH,
	DOCK_X,
	LINE_BLOCKS,
	LINE_ONE_Z,
	LINE_START,
	LINE_TWO_Z,
	LOOKED_AT,
	PATROL,
	PLATFORM_CREW,
	PLATFORM_EXIT,
	RAIL_BOUNDS,
	RAIL_GIVE_UP,
	STATION,
	WAGON_FROM,
	WAGON_TO,
} from "shared/jobs/railLayout";
import { LINE_BOARDS, LINE_SCENERY, railcarPieces, wagonPieces } from "shared/jobs/railScenery";
import { between, join, pointAt, restOf, reversed, rounded } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";

const plan = (seed: number) => planPoints(new Rng(seed * 7919));

interface Ride {
	readonly seconds: number;
	readonly seen: boolean;
}

/** Ride to the end, pulling each lever as soon as it is wanted. A careful rider brakes for the lamp. */
function ride(trip: Journey, wanted: ReadonlyArray<Lever>, careful: boolean): Ride {
	const STEP = 0.1;
	trip.aboard = true;
	trip.rolling = true;
	let [along, seconds, sentAt] = [0, 0, math.huge];
	while (!trip.docked) {
		seconds += STEP;
		if (seconds > 200) throw "never gets there";
		const lever = trip.leverAt(along);
		if (lever !== undefined && wanted.includes(lever)) {
			const pulled = lever === "last" ? trip.last !== trip.plan.lit : lever !== "first" || trip.first === "fast";
			if (pulled) trip.pull(lever, along);
			if (lever === "wagon") sentAt = seconds;
		}
		const at = pointAt(trip.way(), along);
		const car = { x: at.X, z: at.Z };
		const gaze = gazeAt(trip.plan.phase, seconds);
		const speed = trip.speedAt(along);
		const soon = pointAt(trip.way(), along + speed * 0.4);
		const entering = !inLamplight(car) && inLamplight({ x: soon.X, z: soon.Z });
		// Two and a half dark seconds are enough to get through.
		const safe = [0, 0.5, 1, 1.5, 2, 2.5].every((t) => gazeAt(trip.plan.phase, seconds + t) !== "looking");
		const waits = trip.waitsAt();
		if (waits !== undefined && along >= waits) {
			// It stands there until the crossover is thrown, however long that takes.
			trip.rolling = false;
			expect(trip.offer(along)?.label).toBe("Throw the crossover to the platform");
			expect(trip.pull("crossover", along)).toBe(true);
			expect(trip.rolling).toBe(true);
		} else if (!(careful && entering && !safe)) along += speed * STEP;
		const hidden = seconds - sentAt >= WAGON_SECONDS;
		if (gaze === "looking" && !hidden && !trip.seen && inLamplight(car)) trip.spot();
		if (along >= lengthOf(trip.way())) trip.docked = true;
		for (const each of [trip.task(along), trip.offer(along)?.label ?? ""]) {
			if (each.size() > MOST_TEXT) throw `"${each}" is too long`;
		}
	}
	return { seconds, seen: trip.seen };
}

describe("Routes for things on rails", () => {
	const corner = [new Vector3(0, 0, 0), new Vector3(20, 0, 0), new Vector3(20, 0, 20)];
	it("round corners off without leaving the ends", () => {
		const way = rounded(corner, 10);
		expect(way[0]).toEqual(corner[0]);
		expect(way[way.size() - 1]).toEqual(corner[2]);
		checkBends("a corner", way);
		expect(lengthOf(way)).toBeLessThan(40);
	});

	it("can be cut anywhere and put back together", () => {
		const way = rounded(corner, 10);
		const length = lengthOf(way);
		for (let at = 0; at <= length; at += 3) {
			expect(lengthOf(restOf(way, at))).toBeCloseTo(length - at, 3);
			expect(lengthOf(between(way, at, at + 5))).toBeCloseTo(math.min(5, length - at), 3);
			expect(lengthOf(join(between(way, 0, at), restOf(way, at)))).toBeCloseTo(length, 3);
			expect(pointAt(reversed(way), length - at).sub(pointAt(way, at)).Magnitude).toBeLessThan(0.01);
		}
	});
});

describe("Night Whistle switches yard", () => {
	const ways = () => {
		const out = new Array<readonly [string, ReadonlyArray<Vector3>]>();
		for (const first of ["fast", "branch"] as const) {
			for (const last of ["one", "two"] as const) {
				for (const lit of ["one", "two"] as const) {
					const trip = new Journey({ lit, last, phase: 0 });
					trip.first = first;
					out.push([`${first} to ${last}, lamp on ${lit}`, trip.way()]);
				}
			}
		}
		return out;
	};

	it("can be walked from the start to the clerk and to the platform, and not left", () => {
		checkGround(RAIL_BOUNDS, LINE_BLOCKS, LINE_START, [BOARDING, RAIL_GIVE_UP, PLATFORM_EXIT, ...PLATFORM_CREW]);
		expect(distance(LINE_START, BOARDING)).toBeLessThanOrEqual(15);
		expect(distance(BOARDING, RAIL_GIVE_UP)).toBeGreaterThan(BOARDING_REACH + 10);
	});

	it("has nothing standing on any line, and no sharp bends", () => {
		for (const [name, way] of ways()) {
			// As wide as the running board.
			checkWay(name, way, 6.2, LINE_BLOCKS);
			checkBends(name, way);
		}
		const track = [new Vector3(WAGON_FROM.x, 0, WAGON_FROM.z), new Vector3(WAGON_TO.x, 0, WAGON_TO.z)];
		checkWay("the wagon", track, 4, LINE_BLOCKS);
	});

	it("ends every line at the lit platform", () => {
		for (const [name, way] of ways()) {
			const stop = way[way.size() - 1];
			expect(stop.X).toBeCloseTo(DOCK_X, 3);
			const lit = name.sub(-3) === "one" ? LINE_ONE_Z : LINE_TWO_Z;
			expect(stop.Z).toBeCloseTo(lit, 3);
		}
	});

	it("puts the wagon between the patrol and the line", () => {
		expect(WAGON_TO.z).toBe(PATROL.z);
		expect(WAGON_TO.x).toBeGreaterThan(LOOKED_AT.x1);
		expect(WAGON_TO.x).toBeLessThan(PATROL.x);
	});

	it("stays small enough for a phone and honest about what is solid", () => {
		const rolling = railcarPieces().size() + wagonPieces("canvas").size() + 6;
		// The car, two people, both switches, glowing rails, platform lamps, the lantern and the book.
		checkScenery(STATION, LINE_BLOCKS, LINE_SCENERY, LINE_BOARDS, 30 + rolling + 8 + 20 + 7 + 6);
	});
});

describe("Night Whistle switches", () => {
	it("plays the same setup the same way, with the lamp and the switch either way", () => {
		const seen = new Set<string>();
		for (let seed = 1; seed <= 100; seed++) {
			expect(plan(seed)).toEqual(plan(seed));
			seen.add(`${plan(seed).lit} ${plan(seed).last}`);
		}
		expect(seen.size()).toBe(4);
	});

	it("gets there on every line, whatever is thrown or left alone", () => {
		for (let seed = 1; seed <= 40; seed++) {
			for (const wanted of [
				[],
				["first"],
				["first", "wagon"],
				["last"],
				["first", "wagon", "last"],
			] as ReadonlyArray<ReadonlyArray<Lever>>) {
				for (const careful of [true, false]) {
					const { seconds } = ride(new Journey(plan(seed)), wanted, careful);
					expect(seconds).toBeLessThan(60);
				}
			}
		}
	});

	it("lets a careful rider past the lamp on the fast line, and hides everyone on the branch", () => {
		let careless = 0;
		for (let seed = 1; seed <= 40; seed++) {
			expect(ride(new Journey(plan(seed)), ["last"], true).seen).toBe(false);
			expect(ride(new Journey(plan(seed)), ["first", "wagon", "last"], false).seen).toBe(false);
			if (ride(new Journey(plan(seed)), ["last"], false).seen) careless += 1;
		}
		expect(careless).toBeGreaterThan(10);
	});

	it("is quickest for whoever reads the lamp", () => {
		for (let seed = 1; seed <= 20; seed++) {
			const clean = ride(new Journey(plan(seed)), ["last"], true).seconds;
			const missed = new Journey({ ...plan(seed), last: otherLine(plan(seed).lit) });
			expect(ride(missed, [], true).seconds).toBeGreaterThan(clean + 5);
		}
	});

	it("only offers levers beside the car, and the brake everywhere else", () => {
		const trip = new Journey({ lit: "one", last: "two", phase: 0 });
		expect(trip.offer(0)).toBe(undefined);
		trip.aboard = true;
		expect(trip.offer(0)?.kind).toBe("roll");
		trip.rolling = true;
		expect(trip.offer(1)?.label).toBe("Throw the switch: branch line");
		const { first, joined, last } = trip.marks();
		expect(trip.offer(first + 1)?.label).toBe("Brake");
		expect(trip.offer(joined + 1)?.label).toBe("Brake");
		expect(trip.offer(last - 5)?.label).toBe("Throw the switch: line one");
		expect(trip.pull("first", last - 5)).toBe(false);
		trip.spot();
		expect(trip.offer(last - 5)?.label).toBe("Brake");
		// Long enough to press, even on a phone.
		expect(first / trip.speedAt(0)).toBeGreaterThan(3);
		expect(30 / trip.speedAt(last - 5)).toBeGreaterThan(2.5);
	});

	it("keeps the crossover within reach for the whole way round the end", () => {
		for (const lit of ["one", "two"] as const) {
			const trip = new Journey({ lit, last: otherLine(lit), phase: 0 });
			trip.aboard = true;
			trip.rolling = true;
			const waits = trip.waitsAt()!;
			expect(trip.leverAt(waits)).toBe("crossover");
			expect(trip.leverAt(waits - 40)).toBe("crossover");
			const { X } = pointAt(trip.way(), waits);
			expect(X).toBeLessThan(-56);
			trip.pull("crossover", waits);
			expect(trip.waitsAt()).toBe(undefined);
		}
	});

	it("warns before the patrol looks", () => {
		const round = LOOKS_SECONDS + AWAY_SECONDS;
		for (let t = 0; t < round * 2; t += 0.1) {
			if (gazeAt(0, t) !== "looking" && gazeAt(0, t + 0.5) === "looking") expect(gazeAt(0, t)).toBe("turning");
		}
	});
});
