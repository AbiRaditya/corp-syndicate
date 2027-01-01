import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import {
	ALARMS,
	ASLEEP,
	BARKS_FOR,
	clippingOf,
	Dog,
	dogHears,
	FRIEND,
	HALE,
	heed,
	HIDING,
	planTow,
	RADIO,
	TEDDY,
	TOW_MEN,
} from "shared/jobs/tow";
import { ARRIVE, STANDS, TOWYARD } from "shared/places/towyard";
import { Rng } from "shared/rng";

/** Her, after this long of somebody at this distance and pace. */
function after(seconds: number, gap: number, pace: number, dog: Dog = ASLEEP): Dog {
	let now = dog;
	for (let i = 0; i < seconds * 10; i++) now = heed(now, dogHears(gap, pace), 0.1);
	return now;
}

describe("Duchess", () => {
	it("sleeps through somebody who walks by at a distance", () => {
		expect(after(20, 15, 9).mood).toBe("sleeps");
	});

	it("lifts her head before she barks, and dozes off again when it is quiet", () => {
		const up = after(1.3, 6, 9);
		expect(up.mood).toBe("listens");
		expect(after(6, 20, 0, up).mood).toBe("sleeps");
	});

	it("is wide awake a moment after somebody runs past", () => {
		expect(after(1.2, 10, 20).mood).toBe("barks");
		expect(after(10, 40, 20).mood).toBe("sleeps");
	});

	it("leaves time for a sandwich, and never barks at a friend", () => {
		const barking = after(1.2, 10, 20);
		expect(barking.barked < BARKS_FOR).toBe(true);
		expect(after(3, 5, 20, FRIEND).mood).toBe("friend");
	});
});

describe("A night at the tow yard", () => {
	it("puts Rosa's car on every stand sooner or later, and never says the same about two others", () => {
		const seen = new Set<number>();
		for (let seed = 1; seed <= 40; seed++) {
			const { hers, others } = planTow(new Rng(seed), STANDS.size());
			seen.add(hers);
			expect(others.size()).toBe(STANDS.size());
			expect(new Set(others).size()).toBe(others.size());
		}
		expect(seen.size()).toBe(STANDS.size());
	});

	it("only sends people where they can walk", () => {
		const walk = new Walk(TOWYARD.bounds, TOWYARD.solids).from(ARRIVE);
		for (const { name, round } of [HALE, ...TOW_MEN])
			for (const stop of round) if (!walk.canReach(stop)) throw `${name} cannot get to ${stop.x}, ${stop.z}`;
		for (const { where, x, z } of HIDING) if (!walk.canReach({ x, z })) throw `nobody can hide ${where}`;
		for (const { kind, x, z } of ALARMS) if (!walk.canReach({ x, z })) throw `nobody gets to the ${kind}`;
		for (const spot of [RADIO, TEDDY]) if (!walk.canReach(spot)) throw `out of reach: ${spot.x}, ${spot.z}`;
	});

	it("has something to write about every kind of night", () => {
		const heads = new Set<string>();
		for (const who of ["hired", "left"] as const)
			for (const how of ["ghost", "quiet", "loud", "gunfire"] as const) heads.add(clippingOf(who, how).headline);
		expect(heads.size()).toBe(8);
	});
});
