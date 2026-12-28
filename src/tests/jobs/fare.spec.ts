import { describe, expect, it } from "../framework";
import { CARRIER_RADIUS, contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { distance } from "shared/carry/carryRules";
import { SPRINT_SPEED, WALK_SPEED } from "shared/config/balance";
import {
	alongRide,
	BOARDS,
	CAB_START,
	cabRoute,
	COUNTER_HEIGHT,
	curbOf,
	doorsOf,
	FARE_BLOCKS,
	FARE_BOUNDS,
	FARE_GIVE_UP,
	FARE_START,
	LEDGE_HEIGHT,
	rearWindow,
	rideAt,
	RIDE_REACH,
	RIDES,
	ROOF_HEIGHT,
	ROOF_ROWS,
	scoutSpot,
	SIDES,
	STOP_IDS,
	StopId,
	stopPointedAt,
	stopSeenFrom,
	watchAreas,
	within,
} from "shared/jobs/fareLayout";
import {
	cabSpeed,
	CLUES,
	COLLECTOR_PACE,
	doorToMark,
	DRIVE_SECONDS,
	FareState,
	GETTING_OUT_SECONDS,
	HANDOFF_SECONDS,
	inTheGlass,
	otherStop,
	planFare,
	SCOUT_LINES,
	SET_OFF,
	taskFor,
	WAITS_SECONDS,
} from "shared/jobs/fareRules";
import { CLOCK_HANDS, FARE_SCENERY, FARE_SIGNS } from "shared/jobs/fareScenery";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Block, Rect, Spot } from "shared/world/districtLayout";

const LANE: Rect = { x0: -10, x1: 10, z0: -96, z1: -48 };
const GRAVITY = 196.2;
const JUMP = 7.2;
/** The cab, the Boss's car, chains, doors' own parts and the rear window. */
const DRAWN_BY_HAND = 50;

const mirrored = (stop: StopId, x: number, z: number): Spot => ({ x: SIDES[stop] * x, z });
const solidAt = (at: Spot, feet: number, radius = 0): Block | undefined =>
	FARE_BLOCKS.find(
		(block) =>
			block.y1 > feet + 0.6 &&
			block.y0 < feet + 5 &&
			at.x > block.x0 - radius &&
			at.x < block.x1 + radius &&
			at.z > block.z0 - radius &&
			at.z < block.z1 + radius,
	);
/** The highest thing somebody at this height would land on. */
const floorUnder = (at: Spot, feet: number): number => {
	let floor = -math.huge;
	for (const block of FARE_BLOCKS) {
		if (within(block, at) && block.y1 <= feet + 0.6) floor = math.max(floor, block.y1);
	}
	return floor;
};

/** Studs along a way on foot. Throws when something is in it that nobody could vault. */
function walk(way: ReadonlyArray<Spot>, vaults: boolean, feet = 0): number {
	let total = 0;
	for (let i = 1; i < way.size(); i++) {
		const [from, to] = [way[i - 1], way[i]];
		const gap = distance(from, to);
		total += gap;
		for (let step = 0; step <= math.ceil(gap); step++) {
			const share = step / math.ceil(gap);
			const at = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
			const hit = solidAt(at, feet, 1);
			if (hit === undefined || (vaults && hit.y1 <= COUNTER_HEIGHT)) continue;
			throw `${hit.name} is in the way at (${at.x}, ${at.z})`;
		}
	}
	return total;
}

type RouteName = "roofs" | "awnings" | "street";
/** Seconds from the start until the handoff can be watched, without a mistake. */
function secondsTo(stop: StopId, route: RouteName, speed: number): number {
	const { yard, ledge } = watchAreas(stop);
	if (route === "street") {
		const way = [FARE_START, { x: 6, z: -60 }, { x: 6, z: -75 }, { x: -6, z: -86 }, { x: -6, z: -97 }];
		const rest = [mirrored(stop, 46, -122), mirrored(stop, 46, -134), mirrored(stop, 40, yard.z1)];
		return walk([...way, ...rest], false) / speed;
	}
	if (route === "awnings") {
		// Over both counters, then off the awning onto the ledge.
		const awning = RIDES.find((ride) => ride.key === `awning ${stop}`)!;
		const lane = walk([FARE_START, { x: 0, z: -99 }, awning.from], true);
		const above = walk([awning.to, { x: awning.to.x, z: ledge.z1 }], false, LEDGE_HEIGHT);
		return (lane + above) / speed + awning.seconds;
	}
	const line = RIDES.find((ride) => ride.key === `line ${stop}`)!;
	const toStairs = walk([FARE_START, { x: -30, z: -23 }], false);
	const climb = math.sqrt(25 * 25 + ROOF_HEIGHT * ROOF_HEIGHT);
	const over = [{ x: -30, z: -49 }];
	if (stop === "fish") over.push({ x: -10, z: -54 }, { x: 10, z: -54 });
	over.push(line.from);
	const roofs = walk(over, false, ROOF_HEIGHT);
	const above = walk([line.to, { x: line.to.x, z: ledge.z1 }], false, LEDGE_HEIGHT);
	return (toStairs + climb + roofs + above) / speed + line.seconds;
}
const ROUTES: ReadonlyArray<RouteName> = ["roofs", "awnings", "street"];

describe("Last Fare block", () => {
	const onFoot = reachable(FARE_BOUNDS, FARE_BLOCKS, FARE_START);
	const goals = (stop: StopId): ReadonlyArray<Spot> => [
		curbOf(stop),
		rearWindow(stop),
		scoutSpot(stop),
		...doorsOf(stop).map((door) => door.beside),
		RIDES.find((ride) => ride.key === `awning ${stop}`)!.from,
	];

	it("fits the place it is given", () => {
		for (const block of FARE_BLOCKS) if (!contains(FARE_BOUNDS, block)) throw `${block.name} sticks out`;
	});

	it("can be finished on the street alone, without a jump", () => {
		const stairs: Rect = { x0: -36, x1: -24, z0: -48, z1: -24 };
		const noStairs = reachable(FARE_BOUNDS, FARE_BLOCKS, FARE_START, [stairs]);
		for (const stop of STOP_IDS) {
			for (const spot of goals(stop)) if (!noStairs(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
		expect(onFoot(FARE_GIVE_UP)).toBe(true);
	});

	it("can be finished over the roofs with the lane closed", () => {
		const closed = reachable(FARE_BOUNDS, FARE_BLOCKS, FARE_START, [LANE]);
		expect(closed({ x: -30, z: -22 })).toBe(true);
		for (const stop of STOP_IDS) {
			expect(closed(curbOf(stop))).toBe(false);
			// Stairs, roofs and line are all clear, and from the ledge it is one step down to the yard.
			secondsTo(stop, "roofs", SPRINT_SPEED);
			const yard = reachable(FARE_BOUNDS, FARE_BLOCKS, mirrored(stop, 47, -170), [LANE]);
			for (const spot of goals(stop)) expect(yard(spot)).toBe(true);
		}
	});

	it("has stairs anyone can climb", () => {
		const steps = FARE_BLOCKS.filter((block) => block.name === "Stair");
		let last = 0;
		for (const step of steps) {
			expect(step.y1 - last).toBeLessThanOrEqual(1);
			last = step.y1;
		}
		expect(last).toBe(ROOF_HEIGHT);
		expect(steps[steps.size() - 1].z0).toBe(ROOF_ROWS[0][1]);
	});

	it("has gaps between roofs that can be jumped without running, and room to land", () => {
		const reach = WALK_SPEED * 2 * math.sqrt((2 * JUMP) / GRAVITY);
		for (let i = 0; i < ROOF_ROWS.size(); i++) {
			const [z0, z1] = ROOF_ROWS[i];
			expect(z1 - z0).toBeGreaterThanOrEqual(10);
			if (i > 0) expect(ROOF_ROWS[i - 1][0] - z1).toBeLessThan(reach);
		}
		const bridge = FARE_BLOCKS.find((block) => block.name === "Bridge")!;
		expect(bridge.z1 - bridge.z0).toBeGreaterThanOrEqual(10);
		expect(bridge.y1).toBe(ROOF_HEIGHT);
	});

	it("puts everyone who falls between roofs back on a street that leads on", () => {
		for (let x = -67; x <= 67; x += 4) {
			for (const z of [-63, -81, -107]) if (!onFoot({ x, z })) throw `nobody gets out of (${x}, ${z})`;
		}
	});

	it("has no way out, on the ground or from the roofs", () => {
		const wide: Rect = { x0: -120, x1: 120, z0: -250, z1: 30 };
		const canReach = reachable(wide, FARE_BLOCKS, FARE_START);
		for (let x = wide.x0 + 1; x < wide.x1; x += 4) {
			for (const z of [wide.z0 + 1, wide.z1 - 2]) expect(canReach({ x, z })).toBe(false);
		}
		for (let z = wide.z0 + 1; z < wide.z1; z += 4) {
			for (const x of [wide.x0 + 1, wide.x1 - 2]) expect(canReach({ x, z })).toBe(false);
		}
		for (const stop of STOP_IDS) for (const { x, z } of cabRoute(stop)) expect(canReach({ x, z })).toBe(false);
		// Flood over the tops as well: whoever is up there can jump 8 high and must never get past the houses or railings.
		const step = 1;
		const key = (at: Spot, floor: number) => `${at.x} ${at.z} ${floor}`;
		const first = { x: -30.5, z: -54.5 };
		const queue: Array<{ at: Spot; floor: number }> = [{ at: first, floor: ROOF_HEIGHT }];
		const seen = new Set<string>([key(first, ROOF_HEIGHT)]);
		let head = 0;
		while (head < queue.size()) {
			const { at, floor } = queue[head];
			head++;
			for (const [dx, dz] of [
				[step, 0],
				[-step, 0],
				[0, step],
				[0, -step],
			]) {
				const to = { x: at.x + dx, z: at.z + dz };
				if (solidAt(to, floor + 8) !== undefined) continue;
				const under = floorUnder(to, floor + 8);
				const id = key(to, under);
				if (seen.has(id)) continue;
				seen.add(id);
				const road = to.z < -191 || to.x > 71 || (to.x > 14 && to.z > -47 && to.z < -30);
				if (under < 0 || under > 20 || road) throw `(${to.x}, ${to.z}) at ${under} is off the block`;
				queue.push({ at: to, floor: under });
			}
		}
		expect(queue.size()).toBeGreaterThan(1000);
	});

	it("leaves no gap people get stuck in", () => {
		expect(findTrap(FARE_BLOCKS)).toBe(undefined);
	});

	it("keeps giving up out of the way of everything else", () => {
		for (const spot of [FARE_START, { x: 0, z: -48 }, { x: -30, z: -24 }]) {
			expect(distance(FARE_GIVE_UP, spot)).toBeGreaterThan(20);
		}
	});
});

describe("Last Fare shortcuts", () => {
	it("start where someone can stand and end on the ledge, with nothing in between", () => {
		for (const ride of RIDES) {
			const stop = ride.from.x < 0 ? "clock" : "fish";
			expect(floorUnder(ride.from, ride.from.y)).toBeCloseTo(ride.from.y, 0);
			expect(floorUnder(ride.to, ride.to.y)).toBe(LEDGE_HEIGHT);
			expect(
				contains(watchAreas(stop).ledge, grow({ x0: ride.to.x, x1: ride.to.x, z0: -170, z1: -170 }, 5)),
			).toBe(true);
			for (let i = 0; i <= 40; i++) {
				const at = alongRide(ride, i / 40);
				const hit = solidAt(at, at.y - 0.3, 1.2);
				if (hit !== undefined) throw `${ride.key} runs into ${hit.name} at z ${at.z}`;
			}
		}
	});

	it("are offered on the right floor only", () => {
		for (const ride of RIDES) {
			expect(rideAt(ride.from, ride.from.y)).toBe(ride);
			const other = rideAt(ride.from, ride.from.y === 0 ? ROOF_HEIGHT : 0);
			if (other !== undefined) expect(other.from.y !== ride.from.y).toBe(true);
			expect(ride.label.size()).toBeLessThanOrEqual(MOST_TEXT);
			// Wide enough to find with a thumb.
			expect(rideAt({ x: ride.from.x + RIDE_REACH - 1, z: ride.from.z }, ride.from.y)).toBe(ride);
		}
		expect(rideAt(FARE_START, 0)).toBe(undefined);
	});
});

describe("Last Fare race", () => {
	const ends = DRIVE_SECONDS + HANDOFF_SECONDS;

	it("takes as long to either stop, at a speed a cab could have", () => {
		for (const stop of STOP_IDS) {
			const studs = lengthOf(cabRoute(stop).map(({ x, z }) => new Vector3(x, 0, z)));
			expect(studs / cabSpeed(stop)).toBeCloseTo(DRIVE_SECONDS);
			expect(cabSpeed(stop)).toBeGreaterThan(15);
			expect(cabSpeed(stop)).toBeLessThan(26);
			expect(cabRoute(stop)[0]).toEqual(CAB_START);
		}
		// The same way out of the stand, so nobody can tell from that.
		expect(cabRoute("clock")[1]).toEqual(cabRoute("fish")[1]);
	});

	it("is won comfortably by a clean run on every route to either stop", () => {
		for (const stop of STOP_IDS) {
			for (const route of ROUTES) {
				const seconds = secondsTo(stop, route, SPRINT_SPEED);
				if (seconds + 2 > DRIVE_SECONDS) throw `${route} to the ${stop} takes ${seconds} s`;
				// Another six seconds to think, on top of the ones she waits, and the handoff is still there to see.
				if (seconds + 6 > ends) throw `${route} to the ${stop} leaves no time to think`;
			}
		}
	});

	it("is just possible at a walk, but not after standing about", () => {
		for (const stop of STOP_IDS) {
			for (const route of ROUTES) {
				expect(secondsTo(stop, route, WALK_SPEED)).toBeLessThan(ends);
				expect(secondsTo(stop, route, SPRINT_SPEED) + 11).toBeGreaterThan(ends);
			}
		}
	});

	it("is lost by going to the wrong stop first, even without a second's thought", () => {
		const notices = 1;
		for (const stop of STOP_IDS) {
			const wrong = otherStop(stop);
			const { yard, ledge } = watchAreas(wrong);
			const back = [
				mirrored(wrong, 46, -134),
				mirrored(wrong, 46, -122),
				mirrored(wrong, 26, -109),
				mirrored(stop, 26, -109),
				mirrored(stop, 46, -122),
				mirrored(stop, 46, -134),
				mirrored(stop, 40, watchAreas(stop).yard.z1),
			];
			for (const route of ROUTES) {
				// Off a ledge it is a step down to the yard.
				const from = route === "street" ? mirrored(wrong, 40, yard.z1) : mirrored(wrong, 49, ledge.z1);
				const detour = walk([from, ...back], false) / SPRINT_SPEED;
				const seconds = secondsTo(wrong, route, SPRINT_SPEED) + notices + detour;
				if (seconds < ends + 1) throw `${route} to the wrong stop still makes the ${stop} in ${seconds} s`;
			}
		}
	});

	it("starts when the Boss does, and never leaves them waiting long", () => {
		expect(WAITS_SECONDS).toBeLessThanOrEqual(10);
		expect(SET_OFF).toBeLessThan(distance(FARE_START, { x: -30, z: -23 }));
	});

	it("gives the collector time to reach any door before the envelope changes hands", () => {
		for (const stop of STOP_IDS) {
			for (const door of doorsOf(stop)) {
				const steps = distance(
					{ x: curbOf(stop).x, z: -187.4 },
					{ x: door.beside.x + SIDES[stop], z: door.beside.z },
				);
				expect(GETTING_OUT_SECONDS + steps / COLLECTOR_PACE).toBeLessThanOrEqual(HANDOFF_SECONDS - 0.5);
			}
		}
	});
});

describe("Last Fare puzzle", () => {
	const state = (seed: number): FareState => ({
		phase: "parked",
		plan: planFare(new Rng(seed)),
		ruledOut: false,
		watching: false,
		seen: false,
		looked: false,
	});

	it("plays the same setup the same way, and uses every stop, door and clue", () => {
		const used = new Set<string>();
		for (let seed = 1; seed <= 400; seed++) {
			const plan = planFare(new Rng(seed * 7919));
			expect(planFare(new Rng(seed * 7919))).toEqual(plan);
			expect(CLUES[plan.stop].includes(plan.clue)).toBe(true);
			expect(CLUES[otherStop(plan.stop)].includes(plan.clue)).toBe(false);
			expect(doorsOf(plan.stop)[plan.door] !== undefined).toBe(true);
			used.add(plan.stop);
			used.add(`${plan.stop} ${plan.door}`);
			used.add(plan.clue.says);
		}
		expect(used.size()).toBe(2 + 6 + CLUES.clock.size() + CLUES.fish.size());
	});

	it("never names the landmark or the side in a clue", () => {
		for (const stop of STOP_IDS) {
			for (const { says, task } of CLUES[stop]) {
				for (const word of ["clock", "fish", "left", "right.", "yard"]) {
					expect(says.lower().find(word, 1, true)[0]).toBe(undefined);
					expect(task.lower().find(word, 1, true)[0]).toBe(undefined);
				}
				expect(task.size()).toBeLessThanOrEqual(MOST_TEXT);
			}
		}
	});

	it("shows a clock that agrees with the clue", () => {
		const minutes = CLOCK_HANDS.minute / 6;
		expect(minutes).toBe(10);
		expect(CLOCK_HANDS.hour).toBe(6 * 30 + minutes / 2);
	});

	it("can always be put right: every door can be marked from the street and from the ledge", () => {
		for (const stop of STOP_IDS) {
			for (const door of doorsOf(stop)) {
				expect(doorToMark(stop, door.beside, 0, new Set<string>())).toEqual(door);
				const above = { x: SIDES[stop] * 54, z: door.beside.z };
				expect(within(watchAreas(stop).ledge, above)).toBe(true);
				expect(doorToMark(stop, above, LEDGE_HEIGHT, new Set<string>())).toEqual(door);
				expect(doorToMark(otherStop(stop), above, LEDGE_HEIGHT, new Set<string>())).toBe(undefined);
			}
			// Trying them all from one spot on the ledge gets there too.
			const tried = new Set<string>();
			for (let i = 0; i < 3; i++) tried.add(doorToMark(stop, { x: SIDES[stop] * 60, z: -170 }, 10, tried)!.name);
			expect(tried.size()).toBe(3);
		}
	});

	it("shows each sign backwards in the glass, and no two alike", () => {
		const seen = new Set<string>();
		for (const stop of STOP_IDS) {
			for (const door of doorsOf(stop)) {
				expect(inTheGlass(door).reverse()).toBe(door.name);
				expect(inTheGlass(door) !== door.name).toBe(true);
				seen.add(inTheGlass(door));
				expect(FARE_SIGNS.some((sign) => sign.text === door.name)).toBe(true);
			}
			expect(new Set<string>(doorsOf(stop).map((door) => door.paint)).size()).toBe(3);
		}
		expect(seen.size()).toBe(6);
	});

	it("knows where people are looking and pointing", () => {
		for (const stop of STOP_IDS) {
			for (const spot of [curbOf(stop), scoutSpot(stop), rearWindow(stop)]) expect(stopSeenFrom(spot)).toBe(stop);
			expect(stopSeenFrom(mirrored(stop, 38, -130))).toBe(undefined);
			expect(stopPointedAt(mirrored(stop, 38, -140))).toBe(stop);
			expect(stopPointedAt(BOARDS[stop])).toBe(stop);
			expect(SCOUT_LINES[stop].size()).toBeGreaterThan(0);
		}
		expect(stopSeenFrom(FARE_START)).toBe(undefined);
		for (const spot of [FARE_START, { x: 0, z: -48 }, { x: -30, z: -36 }, { x: 0, z: -110 }]) {
			expect(stopPointedAt(spot)).toBe(undefined);
		}
	});

	it("always says what to do next in a line that fits", () => {
		for (let seed = 1; seed <= 60; seed++) {
			for (const phase of ["waiting", "driving", "handoff", "parked", "done"] as const) {
				for (let bits = 0; bits < 16; bits++) {
					const on = (bit: number) => math.floor(bits / bit) % 2 === 1;
					const text = taskFor({
						...state(seed),
						phase,
						ruledOut: on(1),
						watching: on(2),
						seen: on(4),
						looked: on(8),
					});
					expect(text.size()).toBeGreaterThan(0);
					if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
				}
			}
		}
		for (const stop of STOP_IDS) {
			for (const { name } of doorsOf(stop)) expect(`Mark the ${name} door`.size()).toBeLessThanOrEqual(MOST_TEXT);
		}
	});
});

describe("Last Fare scenery", () => {
	it("stays small enough for a phone", () => {
		const parts = FARE_BLOCKS.size() + FARE_SCENERY.size() + FARE_SIGNS.size() + DRAWN_BY_HAND;
		if (parts > 350) throw `${parts} parts`;
		expect(FARE_SCENERY.filter((deco) => deco.light !== undefined).size()).toBeLessThanOrEqual(10);
		for (const { name, size } of FARE_SCENERY) {
			for (const length of [size.X, size.Y, size.Z]) if (length < 0.05) throw `${name} is ${length} thin`;
		}
	});

	it("never looks solid where people can walk through it", () => {
		for (const { name, at, size } of FARE_SCENERY) {
			if (at.Y + size.Y / 2 < 0.6 || at.Y - size.Y / 2 > 5.6) continue;
			const piece: Rect = {
				x0: at.X - size.X / 2,
				x1: at.X + size.X / 2,
				z0: at.Z - size.Z / 2,
				z1: at.Z + size.Z / 2,
			};
			if (!overlaps(piece, FARE_BOUNDS)) continue;
			const backed = FARE_BLOCKS.some(
				(block) => block.y1 > 1 && contains(grow(block, CARRIER_RADIUS / 2), piece),
			);
			if (!backed) throw `${name} at (${at.X}, ${at.Y}, ${at.Z}) stands where people walk`;
		}
	});

	it("shows both landmarks over the roofs from the start", () => {
		const eye = { x: 0, y: 8.5, z: -6 };
		for (const stop of STOP_IDS) {
			const bottom = { x: SIDES[stop] * 38, y: 21, z: -117.5 };
			for (const block of FARE_BLOCKS) {
				if (block.y1 <= 1 || block.name === "Rail") continue;
				for (let i = 1; i < 100; i++) {
					const share = i / 100;
					const x = eye.x + (bottom.x - eye.x) * share;
					const y = eye.y + (bottom.y - eye.y) * share;
					const z = eye.z + (bottom.z - eye.z) * share;
					if (within(block, { x, z }) && y > block.y0 && y < block.y1)
						throw `${block.name} hides the ${stop}`;
				}
			}
		}
	});
});
