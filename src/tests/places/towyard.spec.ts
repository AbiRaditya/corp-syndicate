import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import { isOpen } from "shared/chase/boxes";
import {
	ARRIVE,
	BOARDS,
	CHAIN,
	DUCHESS,
	GATE,
	PLACES_TO_BE,
	SHUTTER,
	STANDS,
	TOWYARD,
	WICKET,
} from "shared/places/towyard";
import { distance } from "shared/carry/carryRules";
import { Rect, Spot } from "shared/world/districtLayout";

const { bounds, solids } = TOWYARD;
/** Half a car, and room for a mirror. */
const HALF = 3.4;
const round = ({ x, z }: Spot, by: number): Rect => ({ x0: x - by, x1: x + by, z0: z - by, z1: z + by });

describe("Hale and Sons Towing", () => {
	it("can be entered through the boards alone and by the little door alone", () => {
		for (const other of [WICKET, BOARDS]) {
			const walk = new Walk(bounds, solids, [GATE, SHUTTER, round(other, 3)]).from(ARRIVE);
			for (const [name, spot] of pairs(PLACES_TO_BE)) {
				// What is right behind a closed way in is reached from inside as well.
				if (!walk.canReach(spot)) throw `nobody gets to the ${name}`;
			}
		}
	});

	it("lets nobody out of the map", () => {
		expect(new Walk(bounds, solids).from(ARRIVE).wayOut()).toBe(undefined);
	});

	it("has room for a car from every stand to both ways out", () => {
		const low = solids.filter(({ y0, y1 }) => y0 < 5 && y1 > 0.5);
		STANDS.forEach(({ at, toGate, toShutter }, index) => {
			for (const way of [toGate, toShutter]) {
				let from = at;
				for (const to of way) {
					if (!isOpen(from, to, low, HALF)) throw `stand ${index + 1}: no room from ${from.x}, ${from.z}`;
					from = to;
				}
			}
		});
	});

	it("leaves one way in, and one stand, out of reach of the dog", () => {
		expect(distance(DUCHESS, BOARDS) > CHAIN).toBe(true);
		expect(STANDS.some(({ at }) => distance(at, DUCHESS) > CHAIN * 2)).toBe(true);
	});
});
