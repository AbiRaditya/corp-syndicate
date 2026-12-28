import { describe, expect, it } from "../framework";
import { contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { distance } from "shared/carry/carryRules";
import { CARRY_SPEED, LOAD_SECONDS, SPRINT_SPEED, WALK_SPEED } from "shared/config/balance";
import {
	besideBox,
	CALL_REACH,
	CASHIER,
	CHAMP_POST,
	CHUTE,
	CHUTE_END,
	CHUTE_MOUTH,
	CHUTE_REACH,
	CORNER_CHAMP,
	CORNER_START,
	CROWD_CALLS,
	crowdWall,
	CUTMAN_POST,
	FANS,
	HALL_BLOCKS,
	HALL_BOUNDS,
	HALL_START,
	HALL_TRIM,
	HIDDEN_SPOT,
	hidingRoute,
	inCrush,
	insideRing,
	MISSED,
	otherWay,
	PEDESTAL,
	PURSE_BLOCKS,
	PURSE_POSTS,
	PURSE_START,
	RING,
	RIVAL_LOAD,
	RUNNER_POSTS,
	Section,
	SLIDE_SECONDS,
	slideFrom,
	squeezedOut,
	Table,
	TABLES,
	TOWARDS,
	trolleyRoute,
	WALK_THROUGH,
	WAYS,
	wayToCar,
} from "shared/jobs/benefitLayout";
import {
	BELL_SECONDS,
	callLabel,
	cornerTask,
	countsAsOpen,
	EASY_HEAD_START,
	FOOLED_SECONDS,
	GRAB_SECONDS,
	HEAD_START,
	Holder,
	isLidOpen,
	otherTable,
	planCorner,
	planPurse,
	planRing,
	Purse,
	PurseSpot,
	purseTask,
	ringTask,
	RIVAL_LOAD_SECONDS,
	RUNNER_WAITS,
	runnerWay,
	SHOW_LABELS,
	Trick,
	TRICK_LABELS,
	TROLLEY_SPEED,
} from "shared/jobs/benefitRules";
import { JOBS } from "shared/jobs/catalog";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Block, Rect, Spot } from "shared/world/districtLayout";

const MAX_LIGHTS = 10;
const FLAT = 0.4;
const HEAD = 7;
const GIVE_UP_REACH = 8;

const seeds = new Array<number>();
for (let i = 1; i <= 200; i++) seeds.push(i * 4999);
const HOLDERS: ReadonlyArray<Holder> = ["nobody", "us", "them", "cashier", "flying"];
/** Which ropes are closed to feet: slides are tried separately. */
const walkable = (from: Spot, closed: ReadonlyArray<Rect> = []) => reachable(HALL_BOUNDS, HALL_BLOCKS, from, closed);
function walk(route: ReadonlyArray<Spot>): number {
	let total = 0;
	for (let i = 1; i < route.size(); i++) total += distance(route[i - 1], route[i]);
	return total;
}
/** Does anyone who walks this straight line touch something solid? */
function bumps(route: ReadonlyArray<Spot>, blocks: ReadonlyArray<Block>): string | undefined {
	for (let i = 1; i < route.size(); i++) {
		const steps = math.ceil(distance(route[i - 1], route[i])) + 1;
		for (let step = 0; step <= steps; step++) {
			const x = route[i - 1].x + ((route[i].x - route[i - 1].x) * step) / steps;
			const z = route[i - 1].z + ((route[i].z - route[i - 1].z) * step) / steps;
			const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
			const hit = blocks.find((block) => block.y1 > 0.2 && block.y0 < 5 && overlaps(body, block));
			if (hit !== undefined) return `${hit.name} at (${math.floor(x)}, ${math.floor(z)})`;
		}
	}
	return undefined;
}

describe("Benefit yard", () => {
	it("reaches every spot from the start, by either gate", () => {
		const spots = [PEDESTAL, CHUTE, CASHIER, RIVAL_LOAD, MISSED, CHAMP_POST, RUNNER_POSTS.west, RUNNER_POSTS.east];
		const gate = (side: number): Rect => ({ x0: side * 20 - 1, x1: side * 20 + 1, z0: -68, z1: -56 });
		for (const closed of [[], [gate(-1)], [gate(1)]] as ReadonlyArray<ReadonlyArray<Rect>>) {
			const canReach = walkable(HALL_START, closed);
			for (const spot of spots) if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		}
		// The ropes really do close the ring off, so a gate or a slide is the only way in.
		expect(walkable(HALL_START, [gate(-1), gate(1)])(PEDESTAL)).toBe(false);
	});

	it("has no way out and no gap people get stuck in", () => {
		const canReach = walkable(HALL_START);
		for (let x = -90; x < 90; x++)
			for (const z of [-129, -115, -3]) if (canReach({ x, z })) throw `out at (${x}, ${z})`;
		for (let z = -130; z < 0; z++)
			for (const x of [-89, -61, 61, 89]) if (canReach({ x, z })) throw `out at (${x}, ${z})`;
		expect(findTrap(HALL_BLOCKS)).toBe(undefined);
	});

	it("slides under the ropes from everywhere beside them, and lands clear on the other side", () => {
		let slides = 0;
		const canReach = walkable(HALL_START);
		for (let x = -30; x <= 30; x++) {
			for (let z = -92; z <= -32; z++) {
				const here = { x, z };
				const to = slideFrom(here);
				if (to === undefined || !canReach(here)) continue;
				slides += 1;
				if (insideRing(here) === insideRing(to)) throw `(${x}, ${z}) slides to the same side`;
				if (!canReach(to)) throw `(${x}, ${z}) slides into something at (${to.x}, ${to.z})`;
			}
		}
		expect(slides).toBeGreaterThan(500);
		// Straight ahead from the start.
		expect(slideFrom({ x: 0, z: -37 })).toEqual({ x: 0, z: -45.4 });
		expect(slideFrom(HALL_START)).toBe(undefined);
		expect(slideFrom(PEDESTAL)).toBe(undefined);
	});

	it("keeps Give up out of the way of the action", () => {
		for (const spot of [HALL_START, PEDESTAL, CHUTE])
			expect(distance(spot, CASHIER)).toBeGreaterThan(GIVE_UP_REACH);
	});

	it("is small enough for phones, with nothing inside out", () => {
		let fans = 0;
		for (const section of ["west", "east", "north", "row"] as ReadonlyArray<Section>)
			fans += FANS[section].size() * 2 + 1;
		// The car, the props of one call and what lies on the ground.
		const parts = HALL_BLOCKS.size() + HALL_TRIM.size() + fans + 55;
		if (parts > 370) throw `${parts} parts in the yard`;
		// The box brings one of its own.
		expect(HALL_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(MAX_LIGHTS - 1);
		for (const piece of [...HALL_TRIM, ...HALL_BLOCKS]) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
		}
	});

	it("never looks solid where people can walk through it", () => {
		const yard: Rect = { x0: -58, x1: 58, z0: -112, z1: -8 };
		for (const piece of HALL_TRIM) {
			if (piece.y1 <= FLAT || piece.y0 >= HEAD || !overlaps(yard, piece)) continue;
			if (WALK_THROUGH.includes(piece.name)) continue;
			if (!HALL_BLOCKS.some((block) => block.y1 > 1 && contains(grow(block, 1), piece))) {
				throw `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
			}
		}
	});

	it("leads the runners to their car without a wall in the way", () => {
		for (const way of WAYS) {
			const hit = bumps(wayToCar(way), HALL_BLOCKS);
			if (hit !== undefined) throw `${way}: ${hit}`;
		}
		expect(walk(wayToCar("west"))).toBeLessThan(walk(wayToCar("east")));
	});
});

describe("Ringside scramble", () => {
	const intoRing = distance(HALL_START, PEDESTAL) - 6.5;
	/** From his post, through his gate, up to the box. */
	const runner = (way: (typeof WAYS)[number]) => {
		const side = TOWARDS[way];
		const gate = { x: side * 24, z: PEDESTAL.z };
		return walk([RUNNER_POSTS[way], gate, besideBox(PEDESTAL, gate)]) / SPRINT_SPEED + GRAB_SECONDS;
	};

	it("is won by running and sliding, and lost by walking round", () => {
		const sprint = intoRing / SPRINT_SPEED + SLIDE_SECONDS + 1;
		for (const way of WAYS) {
			expect(sprint).toBeLessThan(HEAD_START + runner(way) + 0.05);
			// Even at a stroll, alone or on a first try.
			expect(intoRing / WALK_SPEED + SLIDE_SECONDS + 1).toBeLessThan(EASY_HEAD_START + runner(way) + 0.05);
			const round = walk([HALL_START, { x: 25, z: -40 }, { x: 25, z: -62 }, { x: 6, z: -62 }]) / SPRINT_SPEED + 1;
			expect(round).toBeGreaterThan(HEAD_START + runner(way));
		}
	});

	it("leaves time to catch a runner who got there first", () => {
		for (const way of WAYS) {
			const toCar = walk([PEDESTAL, ...wayToCar(way)]) / CARRY_SPEED + RIVAL_LOAD_SECONDS;
			expect(toCar).toBeGreaterThan(9);
		}
		expect(SPRINT_SPEED).toBeGreaterThan(CARRY_SPEED * 1.5);
	});

	it("makes the chute quicker than the walk, for whoever watches the lid", () => {
		const toChute = distance(PEDESTAL, CHUTE) - CHUTE_REACH;
		const toCashier = walk([PEDESTAL, { x: 26, z: -62 }, CASHIER]) - 6;
		expect(toChute * 2).toBeLessThan(toCashier);
		// Banked, then under the ropes and there.
		expect(distance(CHUTE, CASHIER)).toBeLessThan(18);
		expect(insideRing(CHUTE)).toBe(true);
		expect(insideRing(MISSED)).toBe(false);
		// People walk under the trough.
		expect(math.min(CHUTE_MOUTH.Y, CHUTE_END.Y)).toBeGreaterThan(7);
		expect(distance(MISSED, CASHIER)).toBeLessThan(20);
	});

	it("opens the lid often enough, and long enough to press a button", () => {
		let open = 0;
		let longestShut = 0;
		let shut = 0;
		for (let i = 0; i < 1200; i++) {
			if (isLidOpen(i / 10)) {
				open += 1;
				shut = 0;
			} else shut += 0.1;
			longestShut = math.max(longestShut, shut);
		}
		expect(open / 1200).toBeGreaterThan(0.55);
		// Nearly anyone who starts while it is green gets it in.
		let started = 0;
		let went = 0;
		for (let i = 0; i < 1200; i++) {
			if (!isLidOpen(i / 10)) continue;
			started += 1;
			if (countsAsOpen(i / 10 + LOAD_SECONDS)) went += 1;
		}
		expect(went / started).toBeGreaterThan(0.8);
		expect(longestShut).toBeLessThan(2);
	});

	it("does not always start with the same runner, and repeats itself on a retry", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			kinds.add(planRing(new Rng(seed)));
			expect(planRing(new Rng(seed))).toBe(planRing(new Rng(seed)));
		}
		expect(kinds.size()).toBe(2);
	});

	it("fits what it says on the screen", () => {
		for (const holder of HOLDERS) {
			for (const started of [true, false]) {
				for (const inRing of [true, false]) {
					expect(ringTask(holder, started, inRing).size()).toBeLessThanOrEqual(MOST_TEXT);
				}
			}
		}
		expect(JOBS["house cut"].versions[0].released).toBe(true);
		expect(RING.x1 - RING.x0).toBe(40);
	});
});

describe("The fake purse", () => {
	const TRICKS: ReadonlyArray<Trick> = ["swap", "hide"];
	const BOTH: ReadonlyArray<Table> = ["left", "right"];
	const yard = [...HALL_BLOCKS, ...PURSE_BLOCKS];
	const canReach = reachable(HALL_BOUNDS, yard, PURSE_START);
	const spotOf = (where: PurseSpot) => (where === "hidden" ? HIDDEN_SPOT : TABLES[where]);
	const flat = (route: ReadonlyArray<Vector3>) => route.map((point) => ({ x: point.X, z: point.Z }));
	/** `early` is a trick they could all watch. */
	const play = (real: Table, shown: Table, trick?: Trick, early = false) => {
		const purse = new Purse(real);
		expect(purse.show(shown)).toBe(true);
		if (trick !== undefined && early) expect(purse.play(trick)).toBe(true);
		expect(purse.ring()).toBe(true);
		if (trick !== undefined && !early) expect(purse.play(trick)).toBe(true);
		expect(purse.commit()).toBe(true);
		return purse;
	};

	it("fools both runners with a trick during the bell, three ways out of four", () => {
		for (const real of BOTH) {
			const fake = otherTable(real);
			expect(play(real, real, "swap").isFooled()).toBe(true);
			expect(play(real, real, "hide").isFooled()).toBe(true);
			expect(play(real, fake, "hide").isFooled()).toBe(true);
			// Swapping after showing the fake puts the real one right where they are going.
			expect(play(real, fake, "swap").isFooled()).toBe(false);
		}
	});

	it("never fools anyone with a trick they saw, or with none", () => {
		for (const real of BOTH) {
			for (const shown of BOTH) {
				expect(play(real, shown).isFooled()).toBe(false);
				for (const trick of TRICKS) {
					const purse = play(real, shown, trick, true);
					expect(purse.seen).toBe(true);
					expect(purse.targets().some((spot) => purse.finds(spot) === "real")).toBe(true);
				}
			}
		}
	});

	it("keeps exactly one real box, wherever it goes", () => {
		for (const real of BOTH) {
			for (const shown of BOTH) {
				for (const trick of [undefined, ...TRICKS]) {
					const purse = play(real, shown, trick);
					expect(purse.fakeAt() !== purse.realAt).toBe(true);
					expect(purse.finds(purse.realAt)).toBe("real");
					expect(purse.finds(purse.fakeAt())).toBe("fake");
					expect(canReach(spotOf(purse.realAt))).toBe(true);
				}
			}
		}
	});

	it("allows one show and one trick, in that order", () => {
		const purse = new Purse("left");
		expect(purse.play("swap")).toBe(false);
		expect(purse.ring()).toBe(false);
		expect(purse.commit()).toBe(false);
		expect(purse.show("right")).toBe(true);
		expect(purse.show("left")).toBe(false);
		expect(purse.ring()).toBe(true);
		expect(purse.play("hide")).toBe(true);
		expect(purse.play("swap")).toBe(false);
	});

	it("rolls the trolleys past each other and round the crowd, within one bell", () => {
		for (const each of BOTH) {
			const routes = [hidingRoute(each), trolleyRoute(TABLES[each], TABLES[otherTable(each)], 4)];
			for (const route of routes) {
				expect(bumps(flat(route), yard)).toBe(undefined);
				expect(lengthOf(route) / TROLLEY_SPEED).toBeLessThan(3.5);
			}
			// From the box they opened to the other table, and still in time.
			const across = distance(TABLES.left, TABLES.right) / WALK_SPEED;
			expect(across).toBeLessThan(BELL_SECONDS);
		}
	});

	it("gives whoever fooled them time to reach the cashier", () => {
		const start = PURSE_POSTS.west;
		const toLeft = walk([start, { x: -24, z: -62 }, { x: -24, z: -40 }, TABLES.left]) / SPRINT_SPEED;
		const toRight = walk([PURSE_POSTS.east, { x: 24, z: -62 }, { x: 24, z: -40 }, TABLES.right]) / SPRINT_SPEED;
		const found = math.min(toLeft, toRight) + HEAD_START + FOOLED_SECONDS;
		const ways: Record<PurseSpot, ReadonlyArray<Spot>> = {
			left: [TABLES.left, CASHIER],
			right: [TABLES.right, CASHIER],
			hidden: [HIDDEN_SPOT, { x: 21, z: -16 }, CASHIER],
		};
		for (const where of ["left", "right", "hidden"] as ReadonlyArray<PurseSpot>) {
			expect((walk(ways[where]) - 6) / CARRY_SPEED + 1).toBeLessThan(found + 0.4);
			expect(
				bumps(
					ways[where].filter((_, i) => i > 0),
					yard,
				),
			).toBe(undefined);
		}
	});

	it("reaches the tables, the hiding place and the cashier, with no gap to get stuck in", () => {
		for (const spot of [
			TABLES.left,
			TABLES.right,
			HIDDEN_SPOT,
			CASHIER,
			RIVAL_LOAD,
			PURSE_POSTS.west,
			PURSE_POSTS.east,
		])
			if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
		expect(findTrap(yard)).toBe(undefined);
		expect(distance(PURSE_START, CASHIER)).toBeGreaterThan(GIVE_UP_REACH);
		for (const each of BOTH) expect(distance(PURSE_START, TABLES[each])).toBeLessThan(15);
	});

	it("uses both sides, repeats itself on a retry, and fits on the screen", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			kinds.add(planPurse(new Rng(seed)));
			expect(planPurse(new Rng(seed))).toBe(planPurse(new Rng(seed)));
		}
		expect(kinds.size()).toBe(2);
		for (const phase of ["show", "waiting", "bell", "race"] as const) {
			for (const holder of HOLDERS) {
				for (const trick of [undefined, ...TRICKS]) {
					const purse = new Purse("left");
					purse.phase = phase;
					purse.trick = trick;
					expect(purseTask(purse, holder).size()).toBeLessThanOrEqual(MOST_TEXT);
				}
			}
		}
		for (const [, label] of pairs({ ...SHOW_LABELS, ...TRICK_LABELS })) {
			expect(label.size()).toBeLessThanOrEqual(MOST_TEXT);
		}
		expect(JOBS["house cut"].versions[1].released).toBe(true);
	});
});

describe("Corner team", () => {
	it("leaves one way in, out and to the cashier once an aisle is full", () => {
		for (const closed of WAYS) {
			const blocks = [...HALL_BLOCKS, crowdWall(closed)];
			const canReach = reachable(HALL_BOUNDS, blocks, CORNER_START);
			for (const spot of [
				PEDESTAL,
				CASHIER,
				RIVAL_LOAD,
				CUTMAN_POST,
				squeezedOut("west"),
				squeezedOut("east"),
				CORNER_CHAMP.west,
				CORNER_CHAMP.east,
			]) {
				if (!canReach(spot)) throw `${closed}: (${spot.x}, ${spot.z}) cannot be reached`;
			}
			expect(findTrap(blocks)).toBe(undefined);
			// The full one really is shut.
			const open = otherWay(closed);
			const gate = { x0: TOWARDS[open] * 20 - 1, x1: TOWARDS[open] * 20 + 1, z0: -68, z1: -56 };
			expect(reachable(HALL_BOUNDS, blocks, CORNER_START, [gate])(PEDESTAL)).toBe(false);
			expect(bumps(wayToCar(open), blocks)).toBe(undefined);
		}
	});

	it("sends the runner where the champion is, unless that is closed", () => {
		for (const champ of WAYS) {
			expect(runnerWay({ champ }, undefined)).toBe(champ);
			expect(runnerWay({ champ }, champ)).toBe(otherWay(champ));
			expect(runnerWay({ champ }, otherWay(champ))).toBe(champ);
		}
	});

	it("gives a fair moment to drop the crowd on him", () => {
		for (const way of WAYS) {
			const route = wayToCar(way);
			let inside = 0;
			let before = 0;
			for (let i = 1; i < route.size(); i++) {
				const steps = math.ceil(distance(route[i - 1], route[i]) * 4);
				for (let step = 0; step < steps; step++) {
					const share = step / steps;
					const at = {
						x: route[i - 1].x + (route[i].x - route[i - 1].x) * share,
						z: route[i - 1].z + (route[i].z - route[i - 1].z) * share,
					};
					if (inCrush(way, at)) inside += 0.25;
					else if (inside === 0) before += 0.25;
				}
			}
			expect(inside / CARRY_SPEED).toBeGreaterThan(1.8);
			// Nobody waits long for it either.
			expect(RUNNER_WAITS + (before + 15) / CARRY_SPEED).toBeLessThan(12);
			// Both calls can be reached well before he gets there.
			expect(distance(CORNER_START, CROWD_CALLS[way]) - CALL_REACH).toBeLessThan(8);
			expect(inCrush(way, squeezedOut(way))).toBe(false);
			expect(inCrush(way, CORNER_CHAMP[way])).toBe(false);
		}
		expect(distance(CROWD_CALLS.west, CROWD_CALLS.east)).toBeGreaterThan(CALL_REACH * 2);
	});

	it("uses both setups, repeats itself on a retry, and fits on the screen", () => {
		const kinds = new Set<string>();
		for (const seed of seeds) {
			kinds.add(planCorner(new Rng(seed)).champ);
			expect(planCorner(new Rng(seed))).toEqual(planCorner(new Rng(seed)));
		}
		expect(kinds.size()).toBe(2);
		for (const holder of HOLDERS) {
			for (const closed of [undefined, ...WAYS]) {
				for (const champ of WAYS) {
					for (const flag of [true, false]) {
						const text = cornerTask(holder, closed, champ, flag, flag);
						if (text.size() > MOST_TEXT) throw text;
					}
				}
			}
		}
		for (const way of WAYS) expect(callLabel(way).size()).toBeLessThanOrEqual(MOST_TEXT);
		expect(JOBS["house cut"].versions[2].released).toBe(true);
	});
});
