import { describe, expect, it } from "../framework";
import { contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { between, BodyPose, HANDS_UP, reaction, SEATED } from "server/jobs/tuesday/poses";
import { SPRINT_SPEED, WALK_SPEED } from "shared/config/balance";
import {
	BACK_DOOR,
	CALL_REACH,
	COUNTER_END,
	COUNTER_FRONT,
	DINER_BLOCKS,
	DINER_BOUNDS,
	DINER_HEIGHT,
	DINER_START,
	DINER_TRIM,
	DOOR_SPOTS,
	DOORWAY,
	DROP,
	DROP_REACH,
	EASY_HATCH_SECONDS,
	FENCE_HEIGHT,
	FLIGHT_SPEED,
	flightToCounter,
	flightToHatch,
	HATCH,
	HATCH_REACH,
	HATCH_SECONDS,
	KITCHEN_DOOR,
	OVER_THE_FENCE,
	RUN_SPEED,
	RUN_TO_ALLEY,
	RUN_TO_HATCH,
	runToKitchen,
	RUSE_REACH,
	RUSE_SPOTS,
	SAL_SPOTS,
	SEAT_SPOTS,
	walkToDoor,
} from "shared/jobs/dinerLayout";
import { JOBS } from "shared/jobs/catalog";
import {
	COATS,
	isShowing,
	openingLine,
	otherSeat,
	planSting,
	reactionLine,
	Ruse,
	RUSE_LABELS,
	RUSES,
	SEATS,
	secondLook,
	Sting,
	StingPlan,
	taskFor,
	tellOf,
} from "shared/jobs/sting";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Rect, Spot } from "shared/world/districtLayout";

const MAX_PARTS = 230;
const MAX_LIGHTS = 9;
const FLAT = 0.4;
const EXIT_REACH = 6;

const seeds = new Array<number>();
for (let i = 1; i <= 200; i++) seeds.push(i * 4987);
const plans = seeds.map((seed) => planSting(new Rng(seed)));
const gap = (a: Spot, b: Spot) => math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
const flat = (spots: ReadonlyArray<Spot>) => spots.map(({ x, z }) => new Vector3(x, 0, z));
const walkable = (from: Spot, closed: ReadonlyArray<Rect> = []) => reachable(DINER_BOUNDS, DINER_BLOCKS, from, closed);

/** Somewhere to stand within reach of a spot that is itself behind a table or on a shelf. */
function standingNear(spot: Spot, reach: number, canReach: (spot: Spot) => boolean): boolean {
	for (let x = -reach; x <= reach; x++) {
		for (let z = -reach; z <= reach; z++) {
			const at = { x: spot.x + x, z: spot.z + z };
			if (gap(at, spot) <= reach - 0.5 && canReach(at)) return true;
		}
	}
	return false;
}

describe("Diner sting: the clue", () => {
	it("always points at one man, whichever scare is used", () => {
		for (const plan of plans) {
			for (const ruse of RUSES) {
				const matching = SEATS.filter((seat) => tellOf(plan, ruse, seat) === plan.stub);
				expect(matching).toEqual([plan.guilty]);
			}
		}
	});

	it("gives a different picture for each scare", () => {
		for (const plan of plans) {
			const innocent = otherSeat(plan.guilty);
			expect(tellOf(plan, "till", innocent) !== tellOf(plan, "boss", innocent)).toBe(true);
			expect(reactionLine(plan, "till") !== reactionLine(plan, "boss")).toBe(true);
		}
	});

	it("uses every setup, and the same one for the same seed", () => {
		const kinds = new Set<string>();
		for (const { guilty, stub, decoy } of plans) kinds.add(`${guilty} ${stub} ${decoy}`);
		expect(kinds.size()).toBe(8);
		for (const seed of seeds) expect(planSting(new Rng(seed))).toEqual(planSting(new Rng(seed)));
	});

	it("keeps showing for as long as anyone needs", () => {
		expect(isShowing(0)).toBe(true);
		expect(isShowing(5.9)).toBe(true);
		for (let from = 0; from < 120; from += 5) {
			let shown = 0;
			for (let i = 0; i < 60; i++) if (isShowing(from + i / 10)) shown += 1;
			expect(shown).toBeGreaterThanOrEqual(35);
		}
	});
});

describe("Diner sting: how it goes", () => {
	const play = (plan: StingPlan, ruses: ReadonlyArray<Ruse>) => {
		const sting = new Sting(plan);
		for (const ruse of ruses) expect(sting.scare(ruse)).toBe(true);
		return sting;
	};
	const ways: ReadonlyArray<ReadonlyArray<Ruse>> = [["till"], ["boss"], ["till", "boss"], ["boss", "till"]];

	it("ends at once when the right man is called out", () => {
		for (const plan of plans) {
			for (const ruses of ways) {
				const sting = play(plan, ruses);
				expect(sting.callOut(plan.guilty)).toBe(true);
				expect(sting.phase).toBe("done");
				expect(sting.finish).toBe("called out");
			}
		}
	});

	it("turns a wrong name into a scramble that can be finished both ways", () => {
		for (const plan of plans) {
			for (const ruses of ways) {
				const quick = play(plan, ruses);
				expect(quick.callOut(otherSeat(plan.guilty))).toBe(true);
				expect(quick.phase).toBe("scramble");
				expect(quick.grab()).toBe(true);
				expect(quick.finish).toBe("hatch");
				expect(quick.snatch()).toBe(false);
				expect(quick.phase).toBe("done");

				const slow = play(plan, ruses);
				slow.callOut(otherSeat(plan.guilty));
				expect(slow.snatch()).toBe(true);
				expect(slow.grab()).toBe(true);
				expect(slow.finish).toBe("alley");
			}
		}
	});

	it("needs a scare before a name, each scare once, and one name only", () => {
		const sting = new Sting(plans[0]);
		expect(sting.callOut("west")).toBe(false);
		expect(sting.grab()).toBe(false);
		expect(sting.scare("till")).toBe(true);
		expect(sting.scare("till")).toBe(false);
		expect(sting.isOutOfScares()).toBe(false);
		expect(sting.scare("boss")).toBe(true);
		expect(sting.isOutOfScares()).toBe(true);
		sting.callOut(otherSeat(plans[0].guilty));
		expect(sting.callOut(plans[0].guilty)).toBe(false);
	});

	it("fits everything it says on the screen", () => {
		for (const plan of plans) {
			for (const phase of ["scare", "read", "scramble", "chase", "done"] as const) {
				const sting = new Sting(plan);
				for (const seat of SEATS) {
					sting.last = undefined;
					expect(secondLook(sting, seat, false).size()).toBeLessThanOrEqual(MOST_TEXT);
					for (const last of RUSES) {
						sting.last = last;
						for (const sharp of [true, false])
							expect(secondLook(sting, seat, sharp).size()).toBeLessThanOrEqual(MOST_TEXT);
					}
				}
				sting.phase = phase;
				expect(taskFor(sting).size()).toBeLessThanOrEqual(MOST_TEXT);
			}
			expect(openingLine(plan)).toContain(plan.stub);
		}
		for (const ruse of RUSES) expect(RUSE_LABELS[ruse].size()).toBeLessThanOrEqual(MOST_TEXT);
		for (const seat of SEATS) expect(`Call out the ${COATS[seat]}`.size()).toBeLessThanOrEqual(MOST_TEXT);
		expect(JOBS.tuesday.versions[0].released).toBe(true);
	});

	it("only ever says a man touches the stub's pocket when he does", () => {
		for (const plan of plans) {
			for (const last of RUSES) {
				const sting = new Sting(plan);
				sting.last = last;
				for (const seat of SEATS) {
					const names = secondLook(sting, seat, false).find(plan.stub, 1, true)[0] !== undefined;
					expect(names).toBe(seat === plan.guilty);
				}
			}
		}
	});
});

describe("Diner sting: hands", () => {
	/** From a standard R15 body: shoulder and elbow of the right arm, then the middle of the hand. */
	const handOf = (pose: BodyPose, side: 1 | -1) => {
		const [upper, lower] =
			side === 1 ? [pose.RightUpperArm, pose.RightLowerArm] : [pose.LeftUpperArm, pose.LeftLowerArm];
		const turn = (at: readonly [number, number, number] = [0, 0, 0]) =>
			CFrame.Angles(math.rad(at[0]), math.rad(at[1]), math.rad(at[2]));
		return new CFrame(side, 0.563, 0)
			.mul(turn(upper))
			.mul(new CFrame(side * 0.5, -0.728, 0))
			.mul(turn(lower))
			.mul(new CFrame(0, -0.885, 0)).Position;
	};

	it("cross the chest to the pocket they mean", () => {
		for (const ruse of RUSES) {
			for (const seat of SEATS) {
				for (const seated of [true, false]) {
					const orange = handOf(reaction(ruse, "orange", seat, seated), 1);
					const blue = handOf(reaction(ruse, "blue", seat, seated), -1);
					// He faces -z. Orange is on his left, which is -x.
					expect(orange.X).toBeLessThan(-0.1);
					expect(blue.X).toBeGreaterThan(0.1);
					for (const { Y, Z } of [orange, blue]) {
						expect(math.abs(Y)).toBeLessThan(0.6);
						expect(Z).toBeLessThan(-0.7);
					}
				}
			}
		}
	});

	it("go well above the head to surrender or wave, and nowhere near a pocket", () => {
		expect(handOf(HANDS_UP, 1).Y).toBeGreaterThan(1.8);
		expect(handOf(HANDS_UP, -1).Y).toBeGreaterThan(1.8);
		expect(handOf(reaction("till", "none", "west", true), 1).Y).toBeGreaterThan(1.8);
		for (const side of [1, -1] as const) {
			expect(handOf(reaction("boss", "none", "east", false), side).Y).toBeGreaterThan(1);
		}
	});

	it("move from one pose to the next without a jump", () => {
		const half = between(SEATED, HANDS_UP, 0.5);
		expect(half.RightUpperLeg).toEqual([45, 0, 0]);
		expect(between(SEATED, HANDS_UP, 1).RightUpperLeg).toEqual([0, 0, 0]);
	});
});

describe("Diner floor plan", () => {
	it("reaches every spot from the counter", () => {
		const canReach = walkable(DINER_START);
		for (const spot of [
			RUSE_SPOTS.till,
			RUSE_SPOTS.boss,
			...SEATS.map((seat) => DOOR_SPOTS[seat]),
			KITCHEN_DOOR,
			COUNTER_FRONT,
			COUNTER_END,
			DROP,
		]) {
			if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
		for (const seat of SEATS) expect(standingNear(SEAT_SPOTS[seat], CALL_REACH, canReach)).toBe(true);
		expect(standingNear(HATCH, HATCH_REACH, canReach)).toBe(true);
	});

	it("gets to the booths and back to the hatch round either end of the counter", () => {
		const west: Rect = { x0: -34, x1: -19, z0: -62, z1: -59 };
		const east: Rect = { x0: 19, x1: 34, z0: -62, z1: -59 };
		for (const closed of [west, east]) {
			const canReach = walkable(DINER_START, [closed]);
			for (const seat of SEATS) expect(standingNear(SEAT_SPOTS[seat], CALL_REACH, canReach)).toBe(true);
			expect(canReach(COUNTER_FRONT)).toBe(true);
		}
		expect(walkable(DINER_START, [west, east])(COUNTER_FRONT)).toBe(false);
	});

	it("needs no kitchen for the quick ways, and only the back door for the alley", () => {
		const front = walkable(DINER_START, [DOORWAY]);
		expect(standingNear(HATCH, HATCH_REACH, front)).toBe(true);
		expect(front(COUNTER_END)).toBe(true);
		expect(front({ x: 27, z: -90 })).toBe(false);
		expect(walkable(DINER_START, [BACK_DOOR])(DROP)).toBe(false);
		expect(standingNear(DROP, DROP_REACH, walkable({ x: 27, z: -104 }))).toBe(true);
	});

	it("has no way out and no gap people get stuck in", () => {
		const everywhere: Rect = { x0: -90, x1: 90, z0: -130, z1: 0 };
		const canReach = walkable(DINER_START);
		for (let x = everywhere.x0; x < everywhere.x1; x++) {
			for (const z of [-129, -118, -26, -1]) if (canReach({ x, z })) throw `out at (${x}, ${z})`;
		}
		for (let z = everywhere.z0; z < everywhere.z1; z++) {
			for (const x of [-89, -40, 50, 89]) if (canReach({ x, z })) throw `out at (${x}, ${z})`;
		}
		expect(findTrap(DINER_BLOCKS)).toBe(undefined);
	});

	it("is walled in higher than anyone can climb", () => {
		const jump = 7.2;
		for (const thing of DINER_BLOCKS) {
			if (thing.y1 > 6 || thing.z1 > -100) continue;
			expect(thing.y1 + jump).toBeLessThan(FENCE_HEIGHT);
		}
	});

	it("starts clear of Give up, with both scares a few steps away", () => {
		expect(gap(DINER_START, COUNTER_FRONT)).toBeGreaterThan(EXIT_REACH + 2);
		for (const ruse of RUSES) {
			expect(gap(DINER_START, RUSE_SPOTS[ruse])).toBeLessThan(12);
			expect(gap(RUSE_SPOTS[ruse], COUNTER_FRONT)).toBeGreaterThan(EXIT_REACH + 2);
		}
		expect(gap(RUSE_SPOTS.till, RUSE_SPOTS.boss)).toBeGreaterThan(RUSE_REACH * 2);
	});

	it("ends beside the last action", () => {
		for (const seat of SEATS) expect(gap(SEAT_SPOTS[seat], COUNTER_FRONT)).toBeLessThan(18);
		expect(gap(HATCH, COUNTER_END)).toBeLessThan(12);
		const fromAlley = [DROP, { x: 27, z: -101 }, KITCHEN_DOOR, COUNTER_END];
		expect((lengthOf(flat(fromAlley)) - EXIT_REACH - DROP_REACH) / SPRINT_SPEED).toBeLessThan(3);
	});

	it("keeps everyone clear of what is solid", () => {
		const spots = [
			DINER_START,
			RUSE_SPOTS.till,
			RUSE_SPOTS.boss,
			...SEATS.map((seat) => DOOR_SPOTS[seat]),
			SAL_SPOTS.start,
			SAL_SPOTS.front,
			SAL_SPOTS.end,
			DROP,
		];
		for (const { x, z } of spots) {
			const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
			for (const block of DINER_BLOCKS) {
				if (block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block)) throw `(${x}, ${z}) is in ${block.name}`;
			}
		}
	});
});

describe("Diner sting: the race for the hatch", () => {
	const starts = [...SEATS.map((seat) => SEAT_SPOTS[seat]), ...SEATS.map((seat) => DOOR_SPOTS[seat])];

	it("never runs a man through a wall or a table", () => {
		const check = (route: ReadonlyArray<Spot>) => {
			for (let i = 1; i < route.size(); i++) {
				const steps = math.ceil(gap(route[i - 1], route[i])) + 1;
				for (let step = 0; step <= steps; step++) {
					const share = step / steps;
					const x = route[i - 1].x + (route[i].x - route[i - 1].x) * share;
					const z = route[i - 1].z + (route[i].z - route[i - 1].z) * share;
					const body: Rect = { x0: x - 0.8, x1: x + 0.8, z0: z - 0.8, z1: z + 0.8 };
					for (const block of DINER_BLOCKS) {
						// Getting up out of his own booth.
						if (i === 1 && block.name.sub(1, 5) === "Booth") continue;
						if (block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block)) {
							throw `(${x}, ${z}) runs into ${block.name}`;
						}
					}
				}
			}
		};
		for (const from of starts) check(runToKitchen(from));
		for (const seat of SEATS) check(walkToDoor(seat));
		check(RUN_TO_HATCH);
		check(RUN_TO_ALLEY);
	});

	it("joins up, so nobody jumps from one place to another", () => {
		for (const from of starts) expect(runToKitchen(from)[5]).toEqual(RUN_TO_HATCH[0]);
		expect(RUN_TO_HATCH[RUN_TO_HATCH.size() - 1]).toEqual(RUN_TO_ALLEY[0]);
		expect(RUN_TO_ALLEY[RUN_TO_ALLEY.size() - 1]).toEqual(DROP);
		expect([OVER_THE_FENCE[0].X, OVER_THE_FENCE[0].Z]).toEqual([DROP.x, DROP.z]);
	});

	it("can be won on foot from either booth, with the receipt in plain sight first", () => {
		expect(EASY_HATCH_SECONDS).toBeGreaterThan(HATCH_SECONDS);
		for (const from of starts) {
			const run = lengthOf(flat([...runToKitchen(from), ...RUN_TO_HATCH])) / RUN_SPEED;
			expect(run).toBeLessThan(HATCH_SECONDS);
			expect(lengthOf(flightToHatch(from)) / FLIGHT_SPEED).toBeLessThan(3);
			expect(lengthOf(flightToCounter(from)) / FLIGHT_SPEED).toBeLessThan(3);
		}
		// From in front of the west booth, round the near end of the counter.
		const slowest = [
			{ x: -14, z: -55 },
			{ x: -22, z: -58 },
			{ x: -22, z: -64 },
			{ x: 8, z: -73 },
		];
		expect(lengthOf(flat(slowest)) / WALK_SPEED + 2).toBeLessThan(HATCH_SECONDS);
	});
});

describe("Diner scenery", () => {
	it("stays small enough for phones, with nothing inside out", () => {
		const parts = DINER_TRIM.size() + DINER_BLOCKS.size();
		if (parts > MAX_PARTS) throw `${parts} parts in the diner`;
		expect(DINER_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(MAX_LIGHTS);
		for (const piece of [...DINER_TRIM, ...DINER_BLOCKS]) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
		}
	});

	it("never looks solid where people can walk through it", () => {
		const inside: ReadonlyArray<Rect> = [
			{ x0: -34, x1: 34, z0: -78, z1: -30 },
			{ x0: -4, x1: 34, z0: -98, z1: -80 },
			{ x0: -4, x1: 44, z0: -114, z1: -100 },
		];
		for (const piece of DINER_TRIM) {
			if (piece.y1 <= FLAT || piece.y0 >= 8 || !inside.some((room) => overlaps(room, piece))) continue;
			if (!DINER_BLOCKS.some((block) => block.y1 > 1 && contains(grow(block, 1), piece))) {
				throw `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
			}
		}
	});

	it("leaves the camera room under the ceiling", () => {
		expect(DINER_HEIGHT).toBeGreaterThanOrEqual(14);
	});
});
