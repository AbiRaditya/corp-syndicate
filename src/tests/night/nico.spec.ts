import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import { distance } from "shared/carry/carryRules";
import { isOpen } from "shared/chase/boxes";
import {
	BY_THE_SHAFT,
	BY_THE_STAFF_DOOR,
	CROWN_PLACE,
	HE_RUNS,
	HELP_COMES,
	HIS_CASE,
	NICO,
	ON_THE_LIFT,
	RUBY,
	SHAFT,
	STAFF_DOOR,
	TRUCK_COMES,
} from "shared/night/places/nico";
import { guardsOf } from "shared/night/places/site";
import { RIVALS } from "shared/night/rivals";
import { TRICK_IDS } from "shared/night/tricks";
import {
	CROWN_SWITCH,
	DECK,
	LIFT,
	LIFT_MIDDLE,
	LIFT_SWITCH_DOWN,
	STAIRWELL,
	WELL_EDGE,
	WELL_LANDS,
} from "shared/places/garage";
import { High } from "shared/places/place";
import { Rect, Spot } from "shared/world/districtLayout";

const { bounds, solids } = CROWN_PLACE.place;
const DRIVE_IN: Rect = { x0: -42, x1: -18, z0: -30, z1: -28 };
/** Beside the car on the lift, while that is up. */
const BY_THE_CAR: High = { x: LIFT.x1 + 2.5, y: DECK, z: LIFT_MIDDLE.z };
const WANTED: Record<string, High> = {
	...CROWN_PLACE.lies,
	"car on the lift": BY_THE_CAR,
	switch: CROWN_SWITCH,
	well: WELL_EDGE,
	"foot of the well": WELL_LANDS,
};

describe("The Crown, all of it", () => {
	it("can be emptied by the ramp alone, and by the back stairs alone", () => {
		for (const closed of [
			[STAFF_DOOR, SHAFT],
			[DRIVE_IN, SHAFT],
		]) {
			const walk = new Walk(bounds, solids, closed).from(CROWN_PLACE.start);
			for (const [what, spot] of pairs(WANTED)) if (!walk.canReach(spot)) throw `nobody gets to the ${what}`;
		}
	});

	it("keeps the lift to itself until the shutter is off", () => {
		const shut = new Walk(bounds, solids, [STAFF_DOOR, SHAFT]).from(CROWN_PLACE.start);
		expect(shut.canReach(LIFT_MIDDLE)).toBe(false);
		for (const spot of [BY_THE_SHAFT, LIFT_SWITCH_DOWN]) expect(shut.canReach(spot)).toBe(true);
		expect(new Walk(bounds, solids, [STAFF_DOOR]).from(CROWN_PLACE.start).canReach(LIFT_MIDDLE)).toBe(true);
	});

	it("has both cars, the coat and the staff door where one can stand", () => {
		const walk = new Walk(bounds, solids, [STAFF_DOOR, SHAFT]).from(CROWN_PLACE.start);
		for (const spot of [
			CROWN_PLACE.car.trunk,
			CROWN_PLACE.clothes!.at,
			BY_THE_STAFF_DOOR,
			CROWN_PLACE.secondCar.trunk,
		])
			if (!walk.canReach(spot)) throw `nobody gets to ${spot.x}, ${spot.z}`;
		expect(walk.wayOut()).toBe(undefined);
	});

	it("knows where every prize is, upstairs and down", () => {
		for (const { id } of RIVALS.nico.prizes)
			expect(CROWN_PLACE.lies[id] !== undefined || id === ON_THE_LIFT).toBe(true);
		expect(CROWN_PLACE.lies[HIS_CASE].y).toBe(DECK);
	});

	it("sends somebody home for a bribe who would fight, and who stands by the back stairs", () => {
		const paid = CROWN_PLACE.guards.find(({ name }) => name === RUBY)!;
		const top: Spot = { x: (STAIRWELL.x0 + STAIRWELL.x1) / 2, z: STAIRWELL.z0 };
		expect(guardsOf(CROWN_PLACE, ["bribe"], false).includes(paid)).toBe(false);
		expect(guardsOf(CROWN_PLACE, [], false).includes(paid)).toBe(true);
		expect(paid.harmless).toBe(undefined);
		expect(paid.round.some((stop) => stop.y === DECK && distance(stop, top) < 20)).toBe(true);
	});

	it("has people on both floors, and none of them in a wall", () => {
		expect(CROWN_PLACE.guards.size()).toBe(RIVALS.nico.guards);
		expect(CROWN_PLACE.guards.some(({ name }) => name === NICO)).toBe(true);
		const walk = new Walk(bounds, solids).from(CROWN_PLACE.start);
		for (const { harmless, name, round: stops, mutters, skills } of CROWN_PLACE.guards) {
			expect(skills !== undefined || harmless === true).toBe(true);
			expect((mutters?.size() ?? 0) >= 2).toBe(true);
			for (const stop of stops) if (!walk.canReach(stop)) throw `${name} cannot stand at ${stop.x}, ${stop.z}`;
		}
	});

	it("lets Nico get down, and gives every car room to drive", () => {
		const walk = new Walk(bounds, solids).from(CROWN_PLACE.start);
		for (const spot of HE_RUNS) if (!walk.canReach(spot)) throw `he is stuck at ${spot.x}, ${spot.z}`;
		const low = solids.filter(({ y0, y1 }) => y0 < 5 && y1 > 0.5);
		for (const way of [HELP_COMES, TRUCK_COMES])
			for (let i = 1; i < way.size(); i++)
				if (!isOpen(way[i - 1], way[i], low, 2.6)) throw `no room at ${way[i].x}, ${way[i].z}`;
	});

	it("does something with every trick that is of use here", () => {
		const made = ["key", "truck", "bribe", "cutters", "plan", "clothes", "second car", "flares", "doctor"];
		for (const trick of TRICK_IDS) expect(RIVALS.nico.soft[trick] !== undefined).toBe(made.includes(trick));
	});
});
