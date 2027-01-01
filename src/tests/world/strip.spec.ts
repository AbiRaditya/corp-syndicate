import { describe, expect, it } from "../framework";
import { contains, findTrap, grow, overlaps, reachable } from "../floorplan";
import { FAMILY_SLOTS } from "shared/config/balance";
import { CITY_DRESSING } from "shared/world/cityLayout";
import { PARKED_CAR } from "shared/world/dressingLayout";
import { DISTRICT_BOUNDS, HOME, HOME_GATE, Rect, Spot } from "shared/world/districtLayout";
import { ROADSIDE } from "shared/places/roadside";
import { FACTORY_BOUNDS } from "shared/world/factoryLayout";
import { arenaSite, fightAllowed, homeSite, jobSite, roadSite, SITES, STRIP_SITE } from "shared/world/sites";
import {
	BAYS,
	CAR_SIZE,
	DECK_CLEARANCE,
	STRIP_BLOCKS,
	STRIP_BOUNDS,
	STRIP_DOORS,
	TOWER,
} from "shared/world/stripLayout";
import { toLocal, toWorld } from "shared/world/worldMap";

const MAX_PARTS = 620;
const MAX_LIGHTS = 10;
/** Paint on the floor: too flat to hide anything. */
const FLAT = 0.4;

const cars: ReadonlyArray<Rect> = BAYS.map(({ car }) => ({
	x0: car.x - CAR_SIZE.width / 2,
	x1: car.x + CAR_SIZE.width / 2,
	z0: car.z - CAR_SIZE.length / 2,
	z1: car.z + CAR_SIZE.length / 2,
}));
const doors: ReadonlyArray<Spot> = [STRIP_DOORS.poolHall, STRIP_DOORS.garage, STRIP_DOORS.district];

describe("The Strip", () => {
	it("has a parking bay for every family, with room between the cars", () => {
		expect(BAYS.size()).toBe(FAMILY_SLOTS);
		for (let i = 0; i < cars.size(); i++) {
			for (let j = i + 1; j < cars.size(); j++)
				expect(overlaps(grow(cars[i], 2.5), grow(cars[j], 2.5))).toBe(false);
		}
	});

	it("draws a car that fits its bay in few enough parts for twelve of them", () => {
		// One more part keeps people from walking through it.
		expect(PARKED_CAR.size() + 1).toBeLessThanOrEqual(14);
		const bay: Rect = { x0: -4, x1: 4, z0: -9, z1: 9 };
		expect([bay.x1 * 2, bay.z1 * 2]).toEqual([CAR_SIZE.width, CAR_SIZE.length]);
		for (const piece of PARKED_CAR) if (!contains(grow(bay, 0.1), piece)) throw `${piece.name} sticks out`;
	});

	it("lets every Boss walk from their bay to every door, past all the parked cars", () => {
		for (const { boss, friend } of BAYS) {
			const canReach = reachable(STRIP_BOUNDS, STRIP_BLOCKS, boss, cars);
			for (const door of [...doors, friend, TOWER]) {
				if (!canReach(door)) throw `(${door.x}, ${door.z}) cannot be reached from (${boss.x}, ${boss.z})`;
			}
		}
	});

	it("has no way out except the gate", () => {
		const { x0, x1, z0, z1 } = STRIP_BOUNDS;
		const everywhere: Rect = { x0: x0 - 20, x1: x1 + 20, z0: z0 - 60, z1: z1 + 60 };
		const canReach = reachable(everywhere, STRIP_BLOCKS, BAYS[0].boss);
		for (let x = everywhere.x0 + 1; x < everywhere.x1; x += 4) {
			expect(canReach({ x, z: everywhere.z0 + 1 })).toBe(false);
			expect(canReach({ x, z: everywhere.z1 - 2 })).toBe(false);
		}
		for (let z = everywhere.z0 + 1; z < everywhere.z1; z += 4) {
			expect(canReach({ x: everywhere.x0 + 1, z })).toBe(false);
			expect(canReach({ x: everywhere.x1 - 2, z })).toBe(false);
		}
	});

	it("leaves no gap people get stuck in", () => {
		expect(findTrap(STRIP_BLOCKS)).toBe(undefined);
	});

	it("never allows fighting", () => {
		expect(fightAllowed(STRIP_SITE, BAYS[0].boss, BAYS[1].boss)).toBe(false);
	});
});

describe("City scenery", () => {
	it("stays small enough for phones, with nothing inside out", () => {
		if (CITY_DRESSING.size() > MAX_PARTS) throw `${CITY_DRESSING.size()} parts in the city`;
		expect(CITY_DRESSING.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(MAX_LIGHTS);
		for (const piece of CITY_DRESSING) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.035 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
		}
	});

	it("never looks solid where people can walk through it", () => {
		for (const piece of CITY_DRESSING) {
			if (!overlaps(piece, STRIP_BOUNDS) || piece.y1 <= FLAT || piece.y0 >= 13) continue;
			if (!STRIP_BLOCKS.some((block) => block.y1 > 1 && contains(grow(block, 1), piece))) {
				throw `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0}) stands where people walk`;
			}
		}
		expect(DECK_CLEARANCE).toBeGreaterThanOrEqual(20);
	});
});

describe("Private places", () => {
	const boundsOf = (site: number, part: Rect): Rect => {
		const a = toWorld(SITES[site], { x: part.x0, z: part.z0 });
		const b = toWorld(SITES[site], { x: part.x1, z: part.z1 });
		return { x0: a.x, x1: b.x, z0: a.z, z1: b.z };
	};

	it("are four for every family, too far apart to see one from another", () => {
		const places: Array<Rect> = [STRIP_BOUNDS];
		for (let slot = 0; slot < FAMILY_SLOTS; slot++) {
			places.push(boundsOf(homeSite(slot), DISTRICT_BOUNDS));
			places.push(boundsOf(jobSite(slot), FACTORY_BOUNDS));
			places.push(boundsOf(arenaSite(slot), DISTRICT_BOUNDS));
			places.push(boundsOf(roadSite(slot), ROADSIDE.bounds));
		}
		for (let i = 0; i < places.size(); i++) {
			for (let j = i + 1; j < places.size(); j++) {
				if (overlaps(grow(places[i], 240), grow(places[j], 240))) throw `places ${i} and ${j} are too close`;
			}
		}
	});

	it("leave the streets where families stand by their cars clear of the city", () => {
		for (let slot = 0; slot < FAMILY_SLOTS; slot++) {
			const street = boundsOf(roadSite(slot), ROADSIDE.bounds);
			for (const piece of CITY_DRESSING)
				if (piece.y1 > 0 && overlaps(piece, street)) throw `${piece.name} stands in street ${slot}`;
		}
	});

	it("cannot be walked into from the Strip or left except by the gate", () => {
		expect(STRIP_SITE).toBe(FAMILY_SLOTS * 3);
		for (let slot = 0; slot < FAMILY_SLOTS; slot++) {
			const home = toWorld(SITES[homeSite(slot)], HOME);
			expect(contains(grow(STRIP_BOUNDS, 900), { x0: home.x, x1: home.x, z0: home.z, z1: home.z })).toBe(false);
			expect(toLocal(SITES[homeSite(slot)], home).x).toBe(HOME.x);
		}
		expect(HOME_GATE.z).toBeLessThan(0);
	});
});
