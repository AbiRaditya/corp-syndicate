import { describe, expect, it } from "../framework";
import { findTrap, overlaps, reachable } from "../floorplan";
import { WALK_SPEED } from "shared/config/balance";
import { JOBS } from "shared/jobs/catalog";
import {
	CLEARED,
	CORNER_REACH,
	CORNER_SPOTS,
	cornerOf,
	COUNTER_BLOCKS,
	COUNTER_ROOM,
	COUNTER_TRIM,
	endOf,
	FRONT_DOOR,
	handover,
	manSpot,
	MIDDLE,
	moveUp,
	SAL_WAITS,
	salWalks,
	SLIDE_SPEED,
	SLIDE_REACH,
	SLIDE_SPOTS,
	TAKE_REACH,
	WAYS_ROUND,
} from "shared/jobs/counterLayout";
import {
	CounterGame,
	CounterPlan,
	countStamps,
	gestureOf,
	planCounter,
	ROUND,
	slideLabel,
	soundsOf,
	Stop,
	taskFor,
	turnLabel,
} from "shared/jobs/counterRules";
import { DINER_BLOCKS, DINER_BOUNDS, DINER_START, DINER_TRIM } from "shared/jobs/dinerLayout";
import { otherSeat, SEATS } from "shared/jobs/sting";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Rect, Spot } from "shared/world/districtLayout";

const plans = new Array<CounterPlan>();
for (let i = 1; i <= 200; i++) plans.push(planCounter(new Rng(i * 4987)));
const STOPS: ReadonlyArray<Stop> = ["arm", "tail"];
const gap = (a: Spot, b: Spot) => math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
const flat = ({ X, Z }: Vector3): Spot => ({ x: X, z: Z });
const walkable = (closed: ReadonlyArray<Rect> = []) => reachable(DINER_BOUNDS, COUNTER_ROOM, DINER_START, closed);

function standingNear(spot: Spot, reach: number, canReach: (spot: Spot) => boolean): boolean {
	for (let x = -reach; x <= reach; x++) {
		for (let z = -reach; z <= reach; z++) {
			const at = { x: spot.x + x, z: spot.z + z };
			if (gap(at, spot) <= reach - 0.5 && canReach(at)) return true;
		}
	}
	return false;
}

describe("Behind the counter: the clue", () => {
	it("shows one man stamping twice in every round, and the other once", () => {
		for (const plan of plans) {
			for (const seat of SEATS) {
				let stamps = 0;
				let last = "";
				let other = "";
				for (let t = 0; t < ROUND; t += 0.05) {
					const gesture = gestureOf(plan, seat, t);
					if (gesture === "stamp" && last !== "stamp") stamps += 1;
					if (gesture !== "stamp" && gesture !== "rest") other = gesture;
					last = gesture;
				}
				expect(stamps).toBe(seat === plan.guilty ? 2 : 1);
				expect(other).toBe(seat === plan.guilty ? "pocket" : plan.habit);
				expect(soundsOf(plan, seat).find("again", 1, true)[0] !== undefined).toBe(seat === plan.guilty);
			}
		}
	});

	it("uses every setup, and the same one for the same seed", () => {
		const kinds = new Set<string>();
		for (const { guilty, habit } of plans) kinds.add(`${guilty} ${habit}`);
		expect(kinds.size()).toBe(4);
		expect(planCounter(new Rng(77))).toEqual(planCounter(new Rng(77)));
	});
});

describe("Behind the counter: the bill", () => {
	/** Send it down a counter and out at one of its two stops. */
	const send = (play: CounterGame, side: "west" | "east", stop: Stop) => {
		expect(play.slide(side)).toBe(true);
		if (play.plateOf(side) !== stop) expect(play.turn(side)).toBe(true);
		expect(play.passCorner()).toBe(stop);
		expect(play.turn(side)).toBe(false);
		return play.land();
	};

	it("is stamped at once when it is turned towards the right man", () => {
		for (const plan of plans) {
			const play = new CounterGame(plan);
			expect(send(play, plan.guilty, "arm")).toBe("caught");
			expect(play.pickUp()).toBe(false);
			expect(play.stamp()).toBe(true);
			expect(play.stamp()).toBe(false);
			expect(play.pickUp()).toBe(true);
			expect(play.phase).toBe("done");
		}
	});

	it("needs the corner: left alone it runs past him, and can be sent again", () => {
		for (const plan of plans) {
			const play = new CounterGame(plan);
			play.slide(plan.guilty);
			play.passCorner();
			expect(play.land()).toBe("missed");
			expect(play.pickUp()).toBe(true);
			expect(send(play, plan.guilty, "arm")).toBe("caught");
		}
	});

	it("comes back from the wrong man, and then the right one waits straight on", () => {
		for (const plan of plans) {
			const play = new CounterGame(plan);
			const wrong = otherSeat(plan.guilty);
			expect(send(play, wrong, "arm")).toBe("refused");
			expect(play.takeFright()).toBe(true);
			expect(play.takeFright()).toBe(false);
			play.comeBack();
			expect(send(play, wrong, "arm")).toBe("refused");
			play.comeBack();
			// Where he used to be there is nobody now.
			expect(send(play, plan.guilty, "arm")).toBe("missed");
			play.pickUp();
			expect(send(play, plan.guilty, "tail")).toBe("caught");
			play.stamp();
			play.pickUp();
			expect(play.phase).toBe("done");
		}
	});

	it("says what to do in lines that fit", () => {
		for (const plan of plans) {
			for (const seat of SEATS) {
				for (const sharp of [true, false]) {
					expect(countStamps(plan, seat, sharp).size()).toBeLessThanOrEqual(MOST_TEXT);
				}
				for (const phase of ["ready", "sliding", "refused", "lying", "waiting", "stamped", "done"] as const) {
					for (const guiltyAt of STOPS) {
						for (const stop of [undefined, ...STOPS]) {
							const play = new CounterGame(plan);
							[play.phase, play.side, play.guiltyAt, play.stop] = [phase, seat, guiltyAt, stop];
							const text = taskFor(play);
							if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
						}
					}
				}
			}
		}
		for (const seat of SEATS) expect(slideLabel(seat).size()).toBeLessThanOrEqual(MOST_TEXT);
		for (const stop of STOPS) expect(turnLabel(stop).size()).toBeLessThanOrEqual(MOST_TEXT);
		const version = JOBS.tuesday.versions.find((each) => each.id === "counter")!;
		expect(version.released && version.pitch !== "").toBe(true);
	});
});

describe("Behind the counter: the room", () => {
	it("reaches every place the bill can end up, round either side", () => {
		for (const closed of [[], [WAYS_ROUND.west], [WAYS_ROUND.east]]) {
			const canReach = walkable(closed);
			for (const seat of SEATS) {
				expect(canReach(SLIDE_SPOTS[seat])).toBe(true);
				expect(canReach(CORNER_SPOTS[seat])).toBe(true);
				for (const stop of STOPS) {
					expect(standingNear(flat(endOf(seat, stop)), TAKE_REACH, canReach)).toBe(true);
					if (!canReach(handover(seat, stop))) throw `no way to Sal beside the ${seat} ${stop}`;
				}
			}
			expect(canReach(FRONT_DOOR)).toBe(true);
		}
		expect(walkable([WAYS_ROUND.west, WAYS_ROUND.east])(FRONT_DOOR)).toBe(false);
	});

	it("leaves no gap people get stuck in, and nobody inside a counter", () => {
		expect(findTrap(COUNTER_ROOM)).toBe(undefined);
		const spots = [DINER_START, SAL_WAITS, FRONT_DOOR];
		for (const seat of SEATS) {
			spots.push(SLIDE_SPOTS[seat], CORNER_SPOTS[seat]);
			for (const stop of STOPS) spots.push(manSpot(seat, stop), handover(seat, stop));
		}
		for (const { x, z } of spots) {
			const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
			const hit = COUNTER_ROOM.find((block) => block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block));
			if (hit !== undefined) throw `(${x}, ${z}) is in ${hit.name}`;
		}
	});

	it("never walks anyone through a counter", () => {
		const check = (route: ReadonlyArray<Spot>) => {
			for (let i = 1; i < route.size(); i++) {
				for (let step = 0; step <= 40; step++) {
					const x = route[i - 1].x + ((route[i].x - route[i - 1].x) * step) / 40;
					const z = route[i - 1].z + ((route[i].z - route[i - 1].z) * step) / 40;
					const body: Rect = { x0: x - 0.8, x1: x + 0.8, z0: z - 0.8, z1: z + 0.8 };
					const hit = COUNTER_ROOM.find((block) => block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block));
					if (hit !== undefined) throw `(${x}, ${z}) runs into ${hit.name}`;
				}
			}
		};
		for (const seat of SEATS) {
			check(moveUp(seat));
			for (const stop of STOPS) check(salWalks(seat, stop));
		}
	});

	it("gives anyone time to be at the corner before the bill", () => {
		for (const seat of SEATS) {
			const slides = cornerOf(seat).sub(MIDDLE).Magnitude / SLIDE_SPEED;
			// From as far away as it can be slid.
			const far = gap(SLIDE_SPOTS[seat], CORNER_SPOTS[seat]) + SLIDE_REACH - CORNER_REACH;
			expect(slides).toBeGreaterThan(far / WALK_SPEED + 1);
		}
	});

	it("keeps giving up away from the work, and ends beside it", () => {
		for (const seat of SEATS) {
			expect(gap(FRONT_DOOR, SLIDE_SPOTS[seat])).toBeGreaterThan(20);
			for (const stop of STOPS) {
				expect(gap(FRONT_DOOR, flat(endOf(seat, stop)))).toBeGreaterThan(16);
				expect(gap(handover(seat, stop), flat(endOf(seat, stop)))).toBeLessThan(12);
			}
		}
	});

	it("puts everything it moves on a counter, and stays small", () => {
		for (const seat of SEATS) {
			for (const at of [MIDDLE, cornerOf(seat), endOf(seat, "arm"), endOf(seat, "tail")]) {
				const under = COUNTER_ROOM.some(
					(b) => b.y1 === 3.6 && at.X > b.x0 && at.X < b.x1 && at.Z > b.z0 && at.Z < b.z1,
				);
				if (!under) throw `nothing under (${at.X}, ${at.Z})`;
			}
		}
		const names = new Set<string>([...DINER_BLOCKS, ...DINER_TRIM].map((each) => each.name));
		for (const name of CLEARED) if (!names.has(name)) throw `there is no ${name} to clear away`;
		expect(DINER_BLOCKS.size() + DINER_TRIM.size() + COUNTER_BLOCKS.size() + COUNTER_TRIM.size()).toBeLessThan(280);
	});
});
