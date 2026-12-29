import { describe, expect, it } from "../framework";
import { contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { distance } from "shared/carry/carryRules";
import { CARRY_SPEED, LOAD_SECONDS, PICKUP_SECONDS, SPRINT_SPEED, VAN_REACH, WALK_SPEED } from "shared/config/balance";
import {
	atGate,
	BACK_DOOR,
	BETWEEN,
	BETWEEN_REACH,
	CHUTE_LANDS,
	CHUTE_ROUTE,
	CHUTE_TOP,
	DOWN_START,
	MARK_SNAP,
	ROLL_REACH,
	SHAFT_TOP,
	UP_HERE,
	UP_THERE,
	FRONT_DOOR,
	HIS_MARK,
	NICO_DEALS,
	NICO_WAITS,
	OUR_MARK,
	ROLLS_OFF,
	BELOW_LIFT,
	besideCase,
	CAR_LOAD,
	DESK_A,
	DESK_B,
	GALLERY,
	GARAGE_BLOCKS,
	GARAGE_BOUNDS,
	GARAGE_START,
	GARAGE_TRIM,
	GIVE_UP,
	LANDING,
	LIFT_SPEED,
	NICO_START,
	onPad,
	PAD,
	PARKED,
	RAMP,
	RAMP_FOOT,
	sideOf,
	SPILLS,
	STUCK,
	STUCK_POSTS,
	STUCK_X,
	THEIR_CAR_X,
	THEIR_LOAD,
	TOLL_CASE,
	TOLL_STAND,
	upperFloor,
	UPSTAIRS,
	VINCE_START,
	WALK_THROUGH,
	wayTo,
	headFor,
	WELL,
} from "shared/jobs/crossLayout";
import {
	CAR_SPEED,
	CAR_WAITS,
	CaseAt,
	COUNT_SECONDS,
	counterTask,
	Deal,
	DealPhase,
	downTask,
	Landing,
	planLifts,
	RIDE_SECONDS,
	ROOF,
	toleranceFor,
	TwoLifts,
	GRAB_SECONDS,
	LOOK_SECONDS,
	paceFor,
	placesTask,
	planPlaces,
	RIVAL_LOAD_SECONDS,
	SETS_OFF_AFTER,
} from "shared/jobs/crossRules";
import { JOBS } from "shared/jobs/catalog";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Block, Rect, Spot } from "shared/world/districtLayout";

const MAX_LIGHTS = 10;
const FLAT = 0.4;
const HEAD = 7;
const GIVE_UP_REACH = 8;
const PLACES: ReadonlyArray<CaseAt> = ["free", "us", "them", "ours", "trunk", "away"];
const BOTH_WAYS: ReadonlyArray<boolean> = [true, false];

const seeds = new Array<number>();
for (let i = 1; i <= 200; i++) seeds.push(i * 4999);

const EARLY: ReadonlyArray<Block> = [...GARAGE_BLOCKS, PARKED];
const LATE: ReadonlyArray<Block> = [...GARAGE_BLOCKS, STUCK];
/** Nobody walks through the ramp from below. Up it is another matter. */
const onFoot = (blocks: ReadonlyArray<Block>, from: Spot, closed: ReadonlyArray<Rect> = []) =>
	reachable(GARAGE_BOUNDS, blocks, from, [RAMP, ...closed]);

function walk(route: ReadonlyArray<Spot>): number {
	let total = 0;
	for (let i = 1; i < route.size(); i++) total += distance(route[i - 1], route[i]);
	return total;
}
/** What somebody touches who walks these straight lines. */
function bumps(route: ReadonlyArray<Spot>, blocks: ReadonlyArray<Block>): string | undefined {
	for (let i = 1; i < route.size(); i++) {
		const steps = math.ceil(distance(route[i - 1], route[i])) + 1;
		for (let step = 0; step <= steps; step++) {
			const x = route[i - 1].x + ((route[i].x - route[i - 1].x) * step) / steps;
			const z = route[i - 1].z + ((route[i].z - route[i - 1].z) * step) / steps;
			const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
			const hit = blocks.find((block) => block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block));
			if (hit !== undefined) return `${hit.name} at (${math.floor(x)}, ${math.floor(z)})`;
			if (overlaps(body, RAMP)) return `the ramp at (${math.floor(x)}, ${math.floor(z)})`;
		}
	}
	return undefined;
}
function fits(text: string): void {
	if (text.size() > MOST_TEXT) throw `too long: ${text}`;
}

describe("Parking garage", () => {
	const OURS = [besideCase(DESK_A, GARAGE_START), CAR_LOAD, GIVE_UP, PAD, BELOW_LIFT];
	const THEIRS = [NICO_START, VINCE_START, THEIR_LOAD, TOLL_STAND, RAMP_FOOT];

	it("reaches every spot on the ground, all the way round the well", () => {
		const early = onFoot(EARLY, GARAGE_START);
		for (const spot of [...OURS, ...THEIRS]) if (!early(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		const late = onFoot(LATE, GARAGE_START);
		for (const spot of [...OURS, RAMP_FOOT, BACK_DOOR, FRONT_DOOR, ...SPILLS, ...STUCK_POSTS]) {
			if (!late(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached once their car is stuck`;
		}
	});

	it("reaches the north from our deck by the gallery alone, and the other way round", () => {
		// Somebody blocks the south side of the well.
		const south: Rect = { x0: -2, x1: 2, z0: -36, z1: -8 };
		const west = onFoot(EARLY, GARAGE_START, [south]);
		for (const spot of OURS) if (!west(spot)) throw `(${spot.x}, ${spot.z}) needs the south side`;
		expect(west(TOLL_STAND)).toBe(false);
		// From the foot of the ramp, everything else.
		const north = onFoot(EARLY, RAMP_FOOT, [south]);
		for (const spot of THEIRS) if (!north(spot)) throw `(${spot.x}, ${spot.z}) needs our deck`;
		expect(north(PAD)).toBe(false);
	});

	it("carries the gallery from the lift to the foot of the ramp without a step", () => {
		expect(upperFloor(LANDING)).toBe(UPSTAIRS);
		for (let z = GALLERY.z1; z > RAMP.z0; z -= 0.5) {
			const step = upperFloor({ x: -22, z }) - upperFloor({ x: -22, z: z - 0.5 });
			if (step < -1e-3 || step > 0.3) throw `a step of ${step} at ${z}`;
		}
		expect(upperFloor(RAMP_FOOT)).toBe(0);
		// Gentle enough to walk: under 30 degrees.
		expect(UPSTAIRS / (RAMP.z1 - RAMP.z0)).toBeLessThan(math.tan(math.rad(30)));
		// Room for a camera and a raised arm under the gallery and the decks.
		for (const block of GARAGE_BLOCKS) if (block.y1 === UPSTAIRS) expect(block.y0).toBeGreaterThan(10);
	});

	it("lets go of whoever rides the lift outside the spot that starts it", () => {
		expect(onPad(PAD)).toBe(true);
		expect(atGate(LANDING, 1.2)).toBe(false);
		expect(atGate({ x: -26.5, z: PAD.z })).toBe(true);
		for (const spot of [GARAGE_START, DESK_A, CAR_LOAD, GIVE_UP, BELOW_LIFT]) expect(onPad(spot, 1.5)).toBe(false);
		// Straight ahead from the start, and quicker than any way round.
		expect(math.abs(GARAGE_START.x - PAD.x)).toBeLessThan(6);
	});

	it("has no way out and no gap people get stuck in", () => {
		for (const blocks of [EARLY, LATE]) {
			const canReach = onFoot(blocks, GARAGE_START);
			for (let x = -90; x < 90; x++)
				for (const z of [-149, -131, -7, -2]) if (canReach({ x, z })) throw `out at (${x}, ${z})`;
			for (let z = -150; z < 0; z++)
				for (const x of [-89, -65, -50, 77, 89]) {
					if (x === -50 && z > WELL.z0) continue;
					if (canReach({ x, z })) throw `out at (${x}, ${z})`;
				}
			for (let x = WELL.x0 + 1; x < WELL.x1; x++) if (canReach({ x, z: -60 })) throw `into the well at ${x}`;
			expect(findTrap(blocks)).toBe(undefined);
		}
	});

	it("leads the other crew round the well without a wall in the way", () => {
		const [deskA, deskB] = [besideCase(DESK_A, GARAGE_START), besideCase(DESK_B, GARAGE_START)];
		const early = [
			deskA,
			deskB,
			NICO_START,
			VINCE_START,
			THEIR_LOAD,
			TOLL_STAND,
			RAMP_FOOT,
			BELOW_LIFT,
			CAR_LOAD,
			CHUTE_LANDS,
			BACK_DOOR,
			FRONT_DOOR,
			ROLLS_OFF,
			NICO_WAITS,
			NICO_DEALS,
			HIS_MARK,
			OUR_MARK,
			...seeds.filter((_, i) => i < 12).map((seed) => planPlaces(new Rng(seed)).looksFrom),
		];
		for (const from of early) {
			for (const to of early) {
				const hit = bumps([from, ...wayTo(from, to)], EARLY);
				if (hit !== undefined) throw `(${from.x}, ${from.z}) to (${to.x}, ${to.z}): ${hit}`;
			}
		}
		// Walked for real, a step at a time, from one errand to the next: nobody may pace up and down.
		for (const start of early) {
			let at: Spot = start;
			let turned: Spot | undefined;
			for (const to of early) {
				let steps = 0;
				while (distance(at, to) > 2.2) {
					steps += 1;
					if (steps > 150)
						throw `never got from (${start.x}, ${start.z}) to (${to.x}, ${to.z}), at (${at.x}, ${at.z})`;
					const head = headFor(at, to, turned);
					turned = head.turned;
					const far = distance(at, head.at);
					const share = math.min(1, 3.2 / math.max(far, 0.01));
					at = { x: at.x + (head.at.x - at.x) * share, z: at.z + (head.at.z - at.z) * share };
				}
			}
		}
		for (const from of [deskA, deskB, TOLL_STAND]) {
			for (const to of [...STUCK_POSTS, ...SPILLS]) {
				const hit = bumps([from, ...wayTo(from, to)], LATE);
				if (hit !== undefined) throw `(${from.x}, ${from.z}) to (${to.x}, ${to.z}): ${hit}`;
			}
		}
		expect(sideOf(GARAGE_START)).toBe(0);
		expect(sideOf(NICO_START)).toBe(0);
		expect(sideOf(TOLL_STAND)).toBe(2);
	});

	it("stands them where they can reach a case, and not inside something", () => {
		for (const at of [DESK_A, DESK_B, TOLL_CASE, ...SPILLS]) {
			for (const from of [GARAGE_START, NICO_START, VINCE_START]) {
				const spot = besideCase(at, from);
				expect(distance(at, spot)).toBeLessThan(3.6);
				if (!onFoot(EARLY, GARAGE_START)(spot)) throw `(${spot.x}, ${spot.z}) is no place to stand`;
			}
		}
	});

	it("keeps Give up away from everything else", () => {
		for (const spot of [GARAGE_START, DESK_A, PAD, CAR_LOAD]) {
			expect(distance(spot, GIVE_UP)).toBeGreaterThan(GIVE_UP_REACH);
		}
		// Up on the gallery, nobody loads the car or gives up through the floor.
		for (const spot of [CAR_LOAD, GIVE_UP]) expect(GALLERY.x0 - spot.x).toBeGreaterThan(VAN_REACH + 4);
	});

	it("is small enough for phones, with nothing inside out", () => {
		// Two cars, two brokers, the lift, the arm, the ramp and what one call adds.
		const parts = GARAGE_BLOCKS.size() + GARAGE_TRIM.size() + 26 + 44 + 30;
		if (parts > 380) throw `${parts} parts in the garage`;
		// Each case brings one of its own.
		expect(GARAGE_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(MAX_LIGHTS - 2);
		for (const piece of [...GARAGE_TRIM, ...GARAGE_BLOCKS]) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
		}
	});

	it("never looks solid where people can walk through it", () => {
		const inside: Rect = { x0: -64, x1: 76, z0: -130, z1: -8 };
		for (const piece of GARAGE_TRIM) {
			if (piece.y1 <= FLAT || piece.y0 >= HEAD || !overlaps(inside, piece)) continue;
			if (WALK_THROUGH.includes(piece.name)) continue;
			if (!GARAGE_BLOCKS.some((block) => block.y1 > 1 && contains(grow(block, 1), piece))) {
				throw `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
			}
		}
	});
});

describe("Trade places", () => {
	const ride = UPSTAIRS / LIFT_SPEED + 0.7;
	const upstairs = walk([LANDING, { x: -22, z: -48 }, RAMP_FOOT]);
	const toCounter = distance(RAMP_FOOT, TOLL_CASE) - 6;
	const looks = seeds.map((seed) => planPlaces(new Rng(seed)).looksFrom);
	/** From the moment he sets off until the case stands on the counter. */
	const nicoAt = (looksFrom: Spot) =>
		walk([NICO_START, ...wayTo(NICO_START, looksFrom), ...wayTo(looksFrom, TOLL_STAND)]) / CARRY_SPEED +
		LOOK_SECONDS;
	const take = (distance(GARAGE_START, DESK_A) - 6) / WALK_SPEED + PICKUP_SECONDS;
	const stash = (distance(DESK_A, CAR_LOAD) - VAN_REACH) / CARRY_SPEED + LOAD_SECONDS;

	it("leaves time to stash the first case and still beat Nico's coins", () => {
		for (const easy of BOTH_WAYS) {
			const { paying } = paceFor(easy);
			for (const at of looks) {
				const sprint =
					stash + distance(CAR_LOAD, PAD) / SPRINT_SPEED + ride + (upstairs + toCounter) / SPRINT_SPEED;
				// He sets off when you take the case, and you need a second to take his.
				expect(sprint + PICKUP_SECONDS).toBeLessThan(nicoAt(at) + paying - 3);
				// Even at a walk, alone or on a first try.
				const stroll =
					stash + distance(CAR_LOAD, PAD) / WALK_SPEED + ride + (upstairs + toCounter) / WALK_SPEED;
				if (easy) expect(stroll + PICKUP_SECONDS).toBeLessThan(nicoAt(at) + paying);
			}
		}
		expect(take).toBeLessThan(3);
	});

	it("lets whoever keeps carrying be there first as well", () => {
		const carried = distance(DESK_A, PAD) / CARRY_SPEED + ride + (upstairs + toCounter) / CARRY_SPEED;
		for (const at of looks) expect(carried).toBeLessThan(nicoAt(at) + paceFor(false).paying);
	});

	it("makes the lift worth it: the way round only ever ends up behind him", () => {
		const round = walk([GARAGE_START, ...wayTo(GARAGE_START, TOLL_STAND)]);
		const over = distance(GARAGE_START, PAD) + upstairs + toCounter + ride * SPRINT_SPEED;
		expect(over).toBeLessThan(round);
		// The same on the way home, where nobody can sprint.
		const home = walk([TOLL_CASE, ...wayTo(TOLL_CASE, CAR_LOAD)]) / CARRY_SPEED;
		expect(toCounter / CARRY_SPEED + upstairs / CARRY_SPEED + ride + 2).toBeLessThan(home);
	});

	it("gives everything back at the toll arm soon after he gets away", () => {
		const { paying } = paceFor(true);
		const slowest =
			SETS_OFF_AFTER +
			math.max(...looks.map(nicoAt)) +
			paying +
			GRAB_SECONDS +
			distance(TOLL_STAND, THEIR_LOAD) / CARRY_SPEED +
			RIVAL_LOAD_SECONDS +
			CAR_WAITS +
			(THEIR_CAR_X - STUCK_X) / CAR_SPEED;
		expect(slowest).toBeLessThan(60);
		// From there it is up the ramp and home.
		for (const spot of SPILLS) expect(distance(spot, RAMP_FOOT)).toBeLessThan(20);
		// The spills are behind the car and not under it.
		for (const spot of SPILLS) expect(spot.x - STUCK.x1).toBeGreaterThan(4);
	});

	it("does not always play out the same, and repeats itself on a retry", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			const plan = planPlaces(new Rng(seed));
			kinds.add(`${plan.looksFrom.z}${plan.wave}`);
			expect(planPlaces(new Rng(seed))).toEqual(plan);
		}
		expect(kinds.size()).toBe(9);
	});

	it("always has something to say that fits on the screen", () => {
		for (const first of PLACES) {
			for (const second of PLACES) {
				for (const atToll of BOTH_WAYS) {
					for (const stuck of BOTH_WAYS) {
						for (const started of BOTH_WAYS) fits(placesTask({ first, second, atToll, stuck, started }));
					}
				}
			}
		}
		for (const { looksFrom } of seeds.map((seed) => planPlaces(new Rng(seed)))) {
			// Right by the rail, in the open.
			expect(looksFrom.x - WELL.x1).toBeLessThan(6);
		}
		expect(JOBS["double cross"].versions[0].released).toBe(true);
	});
});

describe("Going down", () => {
	/** Ride from 0 on and press at these moments. */
	const run = (seed: number, easy: boolean, presses: ReadonlyArray<number>) => {
		const lifts = new TwoLifts(planLifts(new Rng(seed)), toleranceFor(easy));
		lifts.start(0);
		let landed: Landing | undefined;
		let at = 0;
		for (let step = 0; step <= 600 && landed === undefined; step++) {
			const now = step / 20;
			if (at < presses.size() && now >= presses[at]) {
				lifts.reverse(now);
				at += 1;
			}
			lifts.settle(now);
			landed = lifts.landing(now);
		}
		return landed;
	};
	/** When the platform meets the light. */
	const meets = (seed: number) => {
		const lifts = new TwoLifts(planLifts(new Rng(seed)), 1);
		lifts.start(0);
		for (let step = 0; step < RIDE_SECONDS * 100; step++) {
			if (lifts.height(step / 100) >= lifts.light(step / 100)) return step / 100;
		}
		throw "they never meet";
	};
	const some = seeds.filter((_, i) => i < 30);

	it("lands both together for whoever turns it round at the light, with room for slow thumbs", () => {
		for (const seed of some) {
			const best = meets(seed);
			// Time to look up first, and time to watch it come down.
			expect(best).toBeGreaterThan(2);
			expect(best).toBeLessThan(RIDE_SECONDS - 3);
			for (const late of [-0.5, 0, 0.5]) expect(run(seed, false, [best + late])).toBe("together");
			for (const late of [-0.8, 0.8]) expect(run(seed, true, [best + late])).toBe("together");
		}
	});

	it("forgives a bad press that is put right", () => {
		for (const seed of some) {
			const best = meets(seed);
			expect(run(seed, true, [0.5])).toBe("early");
			let saved = false;
			// Too soon, back up, and down again.
			for (let third = 1.6; third < RIDE_SECONDS; third += 0.1) {
				if (run(seed, false, [0.5, 1.5, third]) === "together") saved = true;
			}
			expect(saved).toBe(true);
			expect(best).toBeGreaterThan(0.5);
		}
	});

	it("always ends one way or another, and every miss comes out at the back", () => {
		const seen = new Set<string>();
		for (const seed of some) {
			for (const presses of [[], [0.2], [8.5], [1, 2, 3, 4], [4], [8.9]] as ReadonlyArray<
				ReadonlyArray<number>
			>) {
				const landed = run(seed, false, presses);
				if (landed === undefined) throw `never lands with ${presses.size()} presses`;
				seen.add(landed);
			}
			expect(run(seed, false, [])).toBe("late");
		}
		expect(seen.size()).toBe(3);
		expect(sideOf(BACK_DOOR)).toBe(2);
		expect(sideOf(FRONT_DOOR)).toBe(0);
	});

	it("shows the truth with its light: from there down, it lands with you", () => {
		for (const seed of some) {
			const lifts = new TwoLifts(planLifts(new Rng(seed)), 1);
			lifts.start(0);
			for (const now of [2, 4, 6, 8]) {
				const light = lifts.light(now);
				if (light < ROOF) expect(math.abs(now + light / lifts.plan.drop - RIDE_SECONDS)).toBeLessThan(1e-3);
			}
			expect(ROOF).toBeLessThan(SHAFT_TOP);
		}
	});

	it("starts upstairs with everything in reach, and drops the cases beside the car", () => {
		for (const at of [UP_HERE, UP_THERE, DOWN_START, LANDING]) expect(upperFloor(at)).toBe(UPSTAIRS);
		expect(distance(DOWN_START, UP_HERE)).toBeLessThan(12);
		expect(distance(UP_HERE, UP_THERE)).toBeGreaterThan(ROLL_REACH * 2);
		for (const at of [ROLLS_OFF, FRONT_DOOR]) {
			expect(distance(at, CAR_LOAD)).toBeLessThan(20);
			if (!onFoot(EARLY, GARAGE_START)(at)) throw `(${at.x}, ${at.z}) is inside something`;
		}
		const ground = onFoot(EARLY, DOWN_START);
		for (const spot of [PAD, CAR_LOAD, BACK_DOOR, NICO_WAITS]) {
			if (!ground(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
		// Over the ramp is much shorter than round the well.
		const over = distance(PAD, LANDING) + walk([LANDING, RAMP_FOOT, { x: -34, z: -115 }, BACK_DOOR]);
		expect(over * 1.5).toBeLessThan(walk([PAD, ...wayTo(PAD, BACK_DOOR)]));
	});

	it("always has something to say that fits on the screen", () => {
		const landings: ReadonlyArray<Landing | undefined> = [undefined, "together", "early", "late"];
		for (const first of PLACES) {
			for (const second of PLACES) {
				for (const landed of landings) {
					for (const a of BOTH_WAYS) {
						for (const b of BOTH_WAYS) {
							const base = {
								toLoad: a ? 1 : 0,
								riding: a,
								goingUp: b,
								landed,
								below: b,
								first,
								second,
								stuck: a,
							};
							fits(downTask({ ...base, before: false }));
							for (const toLoad of [0, 1, 2]) fits(downTask({ ...base, toLoad, before: true }));
						}
					}
				}
			}
		}
		expect(JOBS["double cross"].versions[1].released).toBe(true);
	});
});

describe("Counteroffer", () => {
	it("swaps only after he has counted", () => {
		const deal = new Deal();
		expect(deal.swap(0)).toBe(false);
		expect(deal.lay(10)).toBe(true);
		expect(deal.lay(11)).toBe(false);
		expect(deal.swap(10 + COUNT_SECONDS - 0.1)).toBe(false);
		// Too late to send him anywhere.
		expect(deal.tell()).toBe(false);
		expect(deal.swap(10 + COUNT_SECONDS)).toBe(true);
		expect(deal.phase).toBe("swapped");
		// What is done is done.
		expect(deal.breakOff()).toBe(false);
	});

	it("can be called off at any time before that, once", () => {
		const open = new Deal();
		expect(open.breakOff()).toBe(true);
		expect(open.breakOff()).toBe(false);
		for (const later of [open.lay(1), open.tell(), open.swap(99)]) expect(later).toBe(false);
		const laid = new Deal();
		laid.lay(1);
		expect(laid.breakOff()).toBe(true);
		expect(laid.swap(99)).toBe(false);
		const told = new Deal();
		expect(told.tell()).toBe(true);
		expect(told.lay(5)).toBe(false);
		expect(told.breakOff()).toBe(true);
	});

	it("keeps the marks apart, and whoever stands between them in reach of both", () => {
		expect(distance(HIS_MARK, OUR_MARK)).toBeGreaterThan(12);
		for (const mark of [HIS_MARK, OUR_MARK]) {
			expect(distance(mark, BETWEEN)).toBeLessThan(MARK_SNAP / 2 + 0.1);
			expect(distance(mark, BETWEEN)).toBeGreaterThan(BETWEEN_REACH + 2);
		}
		const ground = onFoot(EARLY, GARAGE_START);
		for (const spot of [HIS_MARK, OUR_MARK, BETWEEN, NICO_DEALS, CHUTE_LANDS]) {
			if (!ground(spot)) throw `(${spot.x}, ${spot.z}) is inside something`;
		}
		// From the foot of the ramp the first mark is right there.
		expect(distance(RAMP_FOOT, HIS_MARK)).toBeLessThan(8);
		expect(distance(RAMP_FOOT, BETWEEN)).toBeLessThan(MARK_SNAP);
	});

	it("drops a case from the gallery beside the car, over everyone's head", () => {
		expect(upperFloor(CHUTE_TOP)).toBe(UPSTAIRS);
		const [top, low] = CHUTE_ROUTE;
		expect(low.Y).toBeGreaterThan(HEAD + 1);
		expect(top.Y).toBeGreaterThan(low.Y);
		expect(distance(CHUTE_LANDS, CAR_LOAD)).toBeLessThan(VAN_REACH);
		// From the gate nobody loads the chute by accident.
		expect(distance(CHUTE_TOP, LANDING)).toBeGreaterThan(VAN_REACH + 4);
	});

	it("keeps Nico away long enough to take your own case and be gone", () => {
		const away = walk([OUR_MARK, ...wayTo(OUR_MARK, CHUTE_LANDS)]) / SPRINT_SPEED;
		// Yours is right where he stood, and the ramp is just behind it.
		const gone = PICKUP_SECONDS + distance(OUR_MARK, RAMP_FOOT) / CARRY_SPEED;
		expect(gone * 2).toBeLessThan(away);
	});

	it("always has something to say that fits on the screen", () => {
		const phases: ReadonlyArray<DealPhase> = ["open", "laid", "swapped", "told", "off"];
		const pairsOf: ReadonlyArray<CaseAt | undefined> = [undefined, ...PLACES];
		for (const phase of phases) {
			for (const mine of PLACES) {
				for (const his of PLACES) {
					for (const both of pairsOf) {
						for (const a of BOTH_WAYS) {
							for (const b of BOTH_WAYS)
								fits(counterTask({ phase, mine, his, both, sent: a, atMark: b, stuck: a }));
						}
					}
				}
			}
		}
		expect(JOBS["double cross"].versions[2].released).toBe(true);
	});
});
