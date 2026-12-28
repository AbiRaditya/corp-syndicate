import { describe, expect, it } from "../framework";
import { contains, overlaps, reachable } from "../floorplan";
import {
	CAB_STOPS,
	CAR_AT,
	curbOf,
	deckAt,
	DECKS,
	hidesAt,
	isOutside,
	LEVELS,
	MEET,
	middleOfDeck,
	PANEL_REACH,
	PANELS,
	RAMP_GAP,
	RAMP_SHUT,
	RAMPS,
	ROOF_BLOCKS,
	ROOF_BOUNDS,
	ROOF_TRIM,
	START,
	TWIN_AT,
	WALL_Z,
} from "shared/jobs/chairLayout";
import {
	DARES_FOR,
	DUCKS_FOR,
	HOP_SPEED,
	Lift,
	patrolLevel,
	Pickup,
	planDouble,
	planLift,
	planPickup,
	twinRoute,
	watchersAt,
} from "shared/jobs/chairRules";
import { Rng } from "shared/rng";

const SEEDS = 60;

describe("The roof garage", () => {
	it("keeps everything on the roof, and light enough", () => {
		for (const block of ROOF_BLOCKS) expect(contains(ROOF_BOUNDS, block)).toBe(true);
		expect(ROOF_BLOCKS.size() + ROOF_TRIM.size()).toBeLessThan(330);
	});

	it("can be driven round every deck and out by either way", () => {
		const open = reachable(ROOF_BOUNDS, ROOF_BLOCKS, CAR_AT);
		for (const deck of DECKS) {
			expect(open({ x: 0, z: middleOfDeck(deck) })).toBe(true);
			expect(open(curbOf(deck))).toBe(true);
			expect(deckAt(curbOf(deck))).toBe(deck);
			expect(deckAt({ x: 40, z: middleOfDeck(deck) })).toBe(deck);
		}
		for (const ramp of RAMPS) {
			expect(reachable(ROOF_BOUNDS, [...ROOF_BLOCKS, RAMP_SHUT[ramp]], CAR_AT)(MEET)).toBe(true);
			expect(RAMP_GAP[ramp].x1 - RAMP_GAP[ramp].x0).toBeGreaterThan(9);
		}
		expect(reachable(ROOF_BOUNDS, [...ROOF_BLOCKS, RAMP_SHUT.loop, RAMP_SHUT.service], CAR_AT)(MEET)).toBe(false);
		expect(isOutside(MEET)).toBe(true);
		expect(isOutside({ x: 0, z: WALL_Z + 5 })).toBe(false);
	});

	it("lets him step from behind the hut straight to the curb", () => {
		for (const deck of DECKS) {
			const [from, to] = [hidesAt(deck), curbOf(deck)];
			for (let i = 0; i <= 10; i++) {
				const spot = { x: from.x + ((to.x - from.x) * i) / 10, z: from.z + ((to.z - from.z) * i) / 10 };
				const body = { x0: spot.x - 0.6, x1: spot.x + 0.6, z0: spot.z - 0.6, z1: spot.z + 0.6 };
				for (const block of ROOF_BLOCKS) if (block.y1 > 0.5) expect(overlaps(block, body)).toBe(false);
			}
		}
	});
});

describe("The rolling pickup", () => {
	it("gives a clue that fits one deck, and a better one after a mistake", () => {
		for (let seed = 1; seed <= SEEDS; seed++) {
			const pickup = new Pickup(planPickup(new Rng(seed)));
			const { deck, lamps, signs } = pickup.plan;
			expect(lamps.filter((each) => each === lamps[deck]).size()).toBe(1);
			expect(pickup.pager()).toContain(`${lamps[deck]} LAMP`);
			const wrong = DECKS.find((each) => each !== deck)!;
			expect(pickup.flash(wrong, 0)).toBe("wrong deck");
			expect(pickup.pager()).toContain(signs[deck]);
			expect(pickup.flash(deck, 1)).toBe("comes");
		}
	});

	it("takes him aboard rolling or standing, and forgives a wild drive past", () => {
		const pickup = new Pickup(planPickup(new Rng(3)));
		pickup.flash(pickup.plan.deck, 0);
		expect(pickup.pass(30, 38, 1)).toBeUndefined();
		expect(pickup.pass(5, HOP_SPEED + 8, 1)).toBe("too fast");
		expect(pickup.flash(pickup.plan.deck, 1.1)).toBe("not yet");
		expect(pickup.flash(pickup.plan.deck, 1.1 + DUCKS_FOR)).toBe("comes");
		expect(pickup.pass(30, 0, 1.2 + DUCKS_FOR + DARES_FOR)).toBe("cold feet");
		expect(pickup.flash(pickup.plan.deck, 40)).toBe("comes");
		expect(pickup.pass(5, 0, 41)).toBe("in");
		expect(pickup.phase).toBe("aboard");
	});
});

describe("The body double", () => {
	it("rolls past the watchers without hitting anything", () => {
		for (let seed = 1; seed <= SEEDS; seed++) {
			const { deck } = planDouble(new Rng(seed));
			const route = twinRoute(TWIN_AT, deck);
			let nearest = math.huge;
			for (let i = 1; i < route.size(); i++) {
				const [a, b] = [route[i - 1], route[i]];
				for (let step = 0; step <= 30; step++) {
					const spot = { x: a.x + ((b.x - a.x) * step) / 30, z: a.z + ((b.z - a.z) * step) / 30 };
					const car = { x0: spot.x - 2.7, x1: spot.x + 2.7, z0: spot.z - 2.7, z1: spot.z + 2.7 };
					for (const block of ROOF_BLOCKS) if (block.y1 > 0.5) expect(overlaps(block, car)).toBe(false);
					const post = watchersAt(deck);
					nearest = math.min(nearest, math.sqrt((spot.x - post.x) ** 2 + (spot.z - post.z) ** 2));
				}
			}
			expect(nearest).toBeLessThan(20);
			expect(nearest).toBeGreaterThan(8);
		}
	});
});

describe("The lift", () => {
	it("can always be brought to the taxi by someone who watches the red lamp", () => {
		for (let seed = 1; seed <= SEEDS; seed++) {
			const lift = new Lift(planLift(new Rng(seed)));
			let now = 0;
			let caught = 0;
			while (lift.phase !== "done" && now < 60) {
				now += 0.1;
				if (lift.step(now) === "caught") caught += 1;
				if (lift.phase !== "waiting") continue;
				if (lift.level === lift.plan.cab) lift.open();
				// Go when he will not be on the next level, and won't come by before you can move on.
				else {
					const below = lift.level - 1;
					if ([1.3, 2, 2.7].every((later) => patrolLevel(lift.plan, now + later) !== below)) lift.go(-1, now);
				}
			}
			expect(lift.phase).toBe("done");
			expect(caught).toBeLessThan(5);
		}
	});

	it("opens on nobody at the wrong level, and starts over at the top when caught", () => {
		const lift = new Lift(planLift(new Rng(2)));
		expect(lift.open()).toBe("nobody");
		expect(lift.canGo(1)).toBe(false);
		lift.phase = "held";
		expect(lift.step(100)).toBe("again");
		expect(lift.level).toBe(LEVELS - 1);
	});

	it("has every panel and the taxi within a few steps", () => {
		const open = reachable(ROOF_BOUNDS, ROOF_BLOCKS, START);
		for (const spot of [PANELS.up, PANELS.open, PANELS.down, CAB_STOPS]) expect(open(spot)).toBe(true);
		expect(PANELS.down.x - PANELS.open.x).toBeGreaterThan(PANEL_REACH * 2);
	});
});
