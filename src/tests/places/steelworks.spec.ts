import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import { PLACES_TO_BE, START, STEELWORKS } from "shared/places/steelworks";
import { Rect } from "shared/world/districtLayout";

const { bounds, solids } = STEELWORKS;
const GATE: Rect = { x0: -34, x1: -12, z0: -36, z1: -32 };
const COAL: Rect = { x0: -128, x1: -100, z0: -34, z1: -20 };
const DOCK_GATE: Rect = { x0: 72, x1: 92, z0: -36, z1: -32 };

describe("Ironvale Steel", () => {
	it("has a way to everywhere somebody has to be", () => {
		const walk = new Walk(bounds, solids).from(START);
		for (const [name, spot] of pairs(PLACES_TO_BE)) if (!walk.canReach(spot)) throw `nobody gets to the ${name}`;
	});

	it("can be entered by the gate alone and over the coal alone", () => {
		for (const closed of [
			[COAL, DOCK_GATE],
			[GATE, DOCK_GATE],
		]) {
			const walk = new Walk(bounds, solids, closed).from(START);
			for (const name of ["cabin", "office", "dock", "canteen"])
				if (!walk.canReach(PLACES_TO_BE[name])) throw `${name} is out of reach`;
		}
	});

	it("lets nobody out", () => {
		expect(new Walk(bounds, solids).from(START).wayOut()).toBe(undefined);
	});
});
