import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import {
	ALARMS,
	BELOW,
	CAR_HORN,
	clippingOf,
	COUNTS_FOR,
	CROWN,
	HIDING,
	NICO,
	NICO_RUNS,
	openAfter,
	THEY_COME,
	TROUBLE_AFTER,
	VINCE,
} from "shared/jobs/cross";
import { GARAGE, START } from "shared/places/garage";

describe("The Double Cross", () => {
	const walk = new Walk(GARAGE.bounds, GARAGE.solids).from(START);

	it("only sends people where they can walk, on both floors", () => {
		for (const { name, round } of [NICO, VINCE, ...BELOW])
			for (const stop of round)
				if (!walk.canReach(stop)) throw `${name} cannot get to ${stop.x}, ${stop.y ?? 0}, ${stop.z}`;
		for (const place of HIDING) if (!walk.canReach(place)) throw `nobody can hide ${place.where}`;
		for (const point of ALARMS) if (!walk.canReach(point)) throw `nobody gets to the ${point.kind}`;
		for (const gadget of [CROWN, CAR_HORN]) if (!walk.canReach(gadget)) throw `nobody gets to the ${gadget.id}`;
		for (const spot of [...THEY_COME, ...NICO_RUNS])
			if (!walk.canReach(spot)) throw `nobody stands at ${spot.x}, ${spot.y ?? 0}, ${spot.z}`;
	});

	it("gives everybody time to take the ledger before something goes wrong", () => {
		expect(openAfter("papers")).toBeGreaterThan(TROUBLE_AFTER);
		expect(openAfter("money")).toBe(COUNTS_FOR);
	});

	it("has something to write about every kind of night", () => {
		const heads = new Set<string>();
		for (const who of ["friend", "enemy"] as const)
			for (const how of ["ghost", "quiet", "loud", "gunfire"] as const) heads.add(clippingOf(who, how).headline);
		expect(heads.size()).toBe(8);
	});
});
