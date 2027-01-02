import { describe, expect, it } from "../framework";
import { asideOf, carBox, crosses, isOpen, overlap, rectBox, seenFrom } from "shared/chase/boxes";
import { Ground, Hunt, MANNERS, NERVE, You } from "shared/chase/hunt";
import { takeWheel } from "shared/chase/wheelman";
import { cornerAhead, lengthOf, nearestStreet, wayTo } from "shared/chase/streets";
import { clips, doorHeight, FALLS_SECONDS, LIES_SECONDS, spillDoes, TUMBLES_SECONDS } from "shared/chase/traps";
import {
	AHEAD,
	CAR_AT,
	CHASE_BOUNDS,
	CHASE_WALLS,
	DOOR_DROPS,
	DOOR_HEIGHT,
	DOOR_RISES,
	DOOR_STAYS,
	HOME,
	HUNTERS,
	SCRAP,
	STREETS,
	TOPPLES,
} from "shared/places/towyard";
import { Motion, STANDING_CAR } from "shared/sim/carMotion";
import { shoved } from "shared/sim/shove";
import { Rng } from "shared/rng";
import { playChase, TestCar } from "./world";

const SHUT = new Set<string>(["lot"]);

describe("Cars from above", () => {
	it("knows when two of them touch, and the short way out", () => {
		const one = carBox({ x: 0, z: 0 }, 0);
		expect(overlap(one, carBox({ x: 5.4, z: 0 }, 0))).toBe(undefined);
		const push = overlap(one, carBox({ x: 5, z: 2 }, 0))!;
		expect(push.x).toBe(-1);
		expect(push.depth).toBeCloseTo(0.2, 5);
		// Across the other one's nose they meet sooner than side by side.
		expect(overlap(one, carBox({ x: 0, z: -8 }, math.pi / 2)) !== undefined).toBe(true);
		expect(overlap(one, carBox({ x: 0, z: -8.4 }, math.pi / 2))).toBe(undefined);
	});

	it("sends whoever one comes down on to its nearest side, and never leaves them under it", () => {
		const under = { x0: -66.6, x1: -59.2, z0: -108.9, z1: -93.2 };
		const ways = asideOf(under, { x: -65, z: -105 }, 1.6);
		expect(ways[0].x).toBeCloseTo(-68.2);
		expect(ways[0].z).toBe(-105);
		expect(asideOf(under, { x: -62, z: -94 }, 1.6)[0].z).toBeCloseTo(-91.6);
		for (let x = under.x0; x <= under.x1; x += 0.7)
			for (let z = under.z0; z <= under.z1; z += 0.7)
				for (const { x: toX, z: toZ } of asideOf(under, { x, z }, 1.6)) {
					const clear =
						toX <= under.x0 - 1.5 ||
						toX >= under.x1 + 1.5 ||
						toZ <= under.z0 - 1.5 ||
						toZ >= under.z1 + 1.5;
					if (!clear) throw `still under it at ${toX}, ${toZ}`;
				}
	});

	it("tells ahead from behind and left from right", () => {
		const seen = seenFrom({ x: 0, z: 0 }, 0, { x: 3, z: -10 });
		expect(seen.front).toBeCloseTo(10, 5);
		expect(seen.right).toBeCloseTo(3, 5);
		const east = seenFrom({ x: 0, z: 0 }, -math.pi / 2, { x: 10, z: 3 });
		expect(east.front).toBeCloseTo(10, 5);
		expect(east.right).toBeCloseTo(3, 5);
	});

	it("sees through gaps and not through walls", () => {
		const wall = { x0: 5, x1: 7, z0: -10, z1: 10 };
		expect(crosses({ x: 0, z: 0 }, { x: 20, z: 0 }, wall)).toBe(true);
		expect(crosses({ x: 0, z: 0 }, { x: 4, z: 0 }, wall)).toBe(false);
		expect(crosses({ x: 0, z: 0 }, { x: 4, z: 0 }, wall, 2)).toBe(true);
		expect(isOpen({ x: 0, z: 11 }, { x: 20, z: 11 }, [wall])).toBe(true);
	});
});

describe("The streets of the try-out", () => {
	const clearOf = (x: number, z: number, by: number) =>
		CHASE_WALLS.every((wall) => overlap({ at: { x, z }, yaw: 0, long: by, wide: by }, rectBox(wall)) === undefined);

	it("leaves every street as wide as it says", () => {
		for (const { from, to, width, dare } of STREETS.streets) {
			if (dare === true) continue;
			const walls = CHASE_WALLS.filter((wall) => wall !== CHASE_WALLS[0]);
			expect(isOpen(STREETS.corners[from], STREETS.corners[to], walls, width / 2 - 0.6)).toBe(true);
		}
		for (const spot of [CAR_AT, HOME, ...HUNTERS.map(({ at }) => at)])
			expect(clearOf(spot.x, spot.z, 2)).toBe(true);
		for (const { post } of TOPPLES) {
			expect(post.x > CHASE_BOUNDS.x0 && post.x < CHASE_BOUNDS.x1).toBe(true);
			expect(clearOf(post.x, post.z, 1)).toBe(true);
		}
	});

	it("finds the short way round, and not through what is shut", () => {
		const way = wayTo(STREETS, { x: -140, z: -60 }, { x: 0, z: -180 }, SHUT);
		expect(way.size()).toBe(4);
		expect(way[1]).toEqual(STREETS.corners.WA);
		const round = wayTo(STREETS, { x: -140, z: -60 }, { x: 0, z: -180 }, new Set<string>(["lot", "alley"]));
		expect(round.some((spot) => spot === STREETS.corners.WA && lengthOf(round) < lengthOf(way))).toBe(false);
		const over = wayTo(STREETS, { x: 70, z: -40 }, { x: 70, z: -280 }, SHUT);
		for (let i = 1; i < over.size(); i++) {
			expect(crosses(over[i - 1], over[i], SCRAP)).toBe(false);
		}
	});

	it("does not turn a car round for a few studs", () => {
		const at = { x: 0, z: -60 };
		const back = { x: 0, z: -20 };
		const straight = wayTo(STREETS, at, back, SHUT, { x: 0, z: 1 });
		expect(straight.size()).toBe(2);
		expect(cornerAhead(STREETS, at, { x: 0, z: -1 }, SHUT)).toBe("MA");
		expect(cornerAhead(STREETS, at, { x: 0, z: 1 }, SHUT)).toBe("S");
		expect(nearestStreet(STREETS, { x: 3, z: -60 }).street.id).toBe("middle south");
	});
});

describe("A knock from another car", () => {
	const fast: Motion = { ...STANDING_CAR, yaw: 1, speed: 34 };
	it("costs speed and a little line, and never the wheel", () => {
		for (const side of [-1, 0, 1]) {
			const after = shoved(fast, { side, takes: 0.2 });
			expect(after.yaw).toBe(fast.yaw);
			expect(after.speed).toBeCloseTo(34 * 0.8, 5);
			expect(math.abs(after.slide)).toBeLessThan(0.4);
		}
	});
	it("does not add up, however often it happens", () => {
		let motion = fast;
		for (let i = 0; i < 6; i++) motion = shoved(motion, { side: 1, takes: 1 });
		expect(math.abs(motion.slide)).toBeLessThan(0.5);
		expect(shoved(fast, { side: 0, takes: 1 }).speed).toBeGreaterThan(34 * 0.6);
	});
});

describe("Things left behind you", () => {
	const spill = { rect: { x0: -10, x1: 10, z0: -20, z1: 0 }, knockedAt: 10, met: new Set<number>() };
	it("stops whoever drives into it while it tumbles, and only slows down whoever comes later", () => {
		const car = carBox({ x: 0, z: -10 }, 0);
		expect(spillDoes(spill, car, 10)).toBe("nothing");
		expect(spillDoes(spill, car, 10 + FALLS_SECONDS + 0.1)).toBe("dazes");
		expect(spillDoes(spill, car, 10 + FALLS_SECONDS + TUMBLES_SECONDS + 0.1)).toBe("slows");
		expect(spillDoes(spill, car, 10 + LIES_SECONDS + 1)).toBe("nothing");
		expect(spillDoes(spill, carBox({ x: 0, z: 12 }, 0), 11)).toBe("nothing");
	});
	it("has to be touched", () => {
		expect(clips(carBox({ x: 0, z: 0 }, 0), { x: 3, z: 0 })).toBe(true);
		expect(clips(carBox({ x: 0, z: 0 }, 0), { x: 5, z: 0 })).toBe(false);
	});
	it("drops a door quickly, and winds it up again slowly", () => {
		const door = { full: DOOR_HEIGHT, drops: DOOR_DROPS, stays: DOOR_STAYS, rises: DOOR_RISES };
		expect(doorHeight(0, door)).toBe(DOOR_HEIGHT);
		expect(doorHeight(DOOR_DROPS + 1, door)).toBe(0);
		expect(doorHeight(DOOR_DROPS + DOOR_STAYS + DOOR_RISES / 2, door)).toBeCloseTo(DOOR_HEIGHT / 2, 5);
		expect(doorHeight(99, door)).toBe(DOOR_HEIGHT);
	});
});

describe("Two cars after you", () => {
	const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

	it("gives a beginner a fight, and always an end", () => {
		let [rams, charges, close] = [0, 0, 0];
		for (const seed of SEEDS) {
			const report = playChase("beginner", seed * 7);
			expect(report.ending === "time").toBe(false);
			expect(report.seconds).toBeLessThan(110);
			// Never more than a knock every few seconds.
			expect(report.rams).toBeLessThan(2 + report.seconds / 8);
			rams += report.rams;
			charges += report.charges;
			close += report.close;
		}
		expect(charges).toBeGreaterThan(SEEDS.size());
		// Most of the time somebody is near, and most charges can be seen coming.
		expect(close / SEEDS.size()).toBeGreaterThan(0.4);
		expect(rams).toBeLessThan(charges);
	});

	it("is lost sooner by somebody who uses the streets", () => {
		let [good, slow] = [0, 0];
		for (const seed of SEEDS) {
			const report = playChase("good", seed * 7);
			expect(report.ending).toBe("lost them");
			good += report.seconds;
			slow += playChase("beginner", seed * 7).seconds;
		}
		expect(good).toBeLessThan(slow);
	});

	it("never stands about, and never drives through you", () => {
		for (const seed of SEEDS) {
			const report = playChase("beginner", seed * 11);
			expect(report.stuck).toBeLessThan(3);
			expect(report.mixed).toBeLessThan(0.5);
		}
	});

	it("stops for anybody on foot, however fast it comes", () => {
		for (const aside of [0, 2, -3]) {
			for (const most of [20, 38, 54]) {
				const car = new TestCar({ x: 0, z: -40 }, { x: 0, z: -1 });
				const person = { x: aside, z: -140 };
				let nearest = math.huge;
				for (let tick = 0; tick < 60 * 8; tick++) {
					const sight = {
						now: tick / 60,
						at: car.at,
						motion: car.motion,
						real: car.real,
						hazards: [{ at: person, wide: 4, pace: 0 }],
						walls: CHASE_WALLS,
					};
					car.top = most;
					// Somebody in the way of a narrow alley, so there is no way round either.
					const errand = { way: [car.at, { x: 0, z: -260 }], most };
					if (tick % 3 === 0) {
						const { pedals, trouble } = takeWheel(
							sight,
							errand,
							{ ...MANNERS.rammer, side: 0 },
							car.trouble,
						);
						car.pedals = pedals;
						car.trouble = trouble;
					}
					car.move(CHASE_WALLS, []);
					const inWay = overlap(car.box(), { at: person, yaw: 0, long: 1, wide: 1 });
					if (inWay !== undefined) nearest = -inWay.depth;
				}
				expect(nearest).toBeGreaterThan(0);
			}
		}
	});

	const hunt = (ground: Partial<Ground> = {}) => {
		const you: You = { at: CAR_AT, yaw: math.atan2(-AHEAD.x, -AHEAD.z), speed: 0, slide: 0 };
		const full: Ground = { map: STREETS, walls: CHASE_WALLS, shut: SHUT, hazards: [], ...ground };
		return { you, hunt: new Hunt(full, ["rammer"], you, 0, new Rng(3)) };
	};
	const beside = (you: You) => ({
		at: { x: you.at.x - 15, z: you.at.z },
		motion: { ...STANDING_CAR, yaw: you.yaw },
		real: 0,
		impact: 0,
	});

	it("gets everybody out once you have stood boxed in for a few seconds, and keeps its distance until then", () => {
		const { you, hunt: one } = hunt();
		let out: number | undefined;
		for (let now = 0; now < 6 && out === undefined; now += 0.05) {
			const { orders, events } = one.step(now, you, [beside(you)]);
			if (now > 0.1) expect(orders[0].errand.most).toBeLessThan(6);
			if (events.some(({ kind }) => kind === "out")) out = now;
		}
		expect(out !== undefined && out > 2 && out < 4).toBe(true);
	});

	it("loses nerve with every trick that works on it, and then has had enough", () => {
		const { you, hunt: one } = hunt();
		const moving = { ...you, speed: 30 };
		one.step(0, moving, [beside(you)]);
		let now = 1;
		for (let trick = 1; trick <= NERVE; trick++) {
			one.impress("jump", now);
			// Twice in a moment counts once.
			one.impress("jump", now + 0.1);
			expect(one.nerveOf(0)).toBe(NERVE - trick);
			now += 5;
			one.step(now, moving, [beside(you)]);
		}
		expect(one.isOver()).toBe(true);
	});
});
