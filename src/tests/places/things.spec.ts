import { describe, expect, it } from "../framework";
import { CARRIER_RADIUS, overlaps, reachable } from "../floorplan";
import { checkThings, footprint, nearestTo, solidThings } from "../thingChecks";
import { Walk } from "../walkplan";
import { BARRIER_SITES, BARRIERS, CORNERS, planBlocks, POSTS, solidBlocks } from "shared/defense/layout";
import { DefensePlan } from "shared/defense/plan";
import { distance } from "shared/carry/carryRules";
import { isOpen } from "shared/chase/boxes";
import { BELOW, NICO, VINCE } from "shared/jobs/cross";
import { HALE, TOW_MEN } from "shared/jobs/tow";
import { GARAGE, PLACES_TO_BE as GARAGE_SPOTS, START as GARAGE_START } from "shared/places/garage";
import { GARAGE_CLEAR, GARAGE_THINGS } from "shared/places/garageThings";
import { ARRIVE, PLACES_TO_BE as TOW_SPOTS, STANDS, TOWYARD } from "shared/places/towyard";
import { TOW_CLEAR, TOW_THINGS } from "shared/places/towyardThings";
import { CRANE_WALK, DOCK, FOREMAN, GATEKEEPER, INSIDE } from "shared/jobs/payroll";
import { BRANCHES, LEVERS, PLACES_TO_BE, START, STEELWORKS } from "shared/places/steelworks";
import { STEEL_CLEAR, STEEL_THINGS } from "shared/places/steelworksThings";
import { High } from "shared/places/place";
import { isHeld } from "shared/props/held";
import { BIG } from "shared/props/kinds";
import { STREET_THINGS, streetClear } from "shared/raid/streetThings";
import { ATTACK_START, DISTRICT_BLOCKS, DISTRICT_BOUNDS, DOOR_POST, LANE_START } from "shared/world/districtLayout";
import { DISTRICT_DRESSING } from "shared/world/dressingLayout";

/** Two steps and an arm. */
const TWO_STEPS = 12;

describe("Things at Ironvale Steel", () => {
	it("stand where there is room for them", () => {
		checkThings(STEELWORKS.bounds, STEELWORKS.solids, STEEL_THINGS, STEEL_CLEAR);
	});

	it("leave every way open, however they stand", () => {
		const walk = new Walk(STEELWORKS.bounds, [...STEELWORKS.solids, ...solidThings(STEEL_THINGS)]).from(START);
		for (const [name, spot] of pairs(PLACES_TO_BE)) if (!walk.canReach(spot)) throw `nobody gets to the ${name}`;
		for (const [name, spot] of pairs(LEVERS)) if (!walk.canReach(spot)) throw `nobody gets to the ${name} lever`;
	});

	it("are within two steps of wherever people fight", () => {
		const fights = new Array<High>();
		for (const { round } of [GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK]) for (const stop of round) fights.push(stop);
		for (const { at } of CRANE_WALK) fights.push(at);
		for (const [, way] of pairs(BRANCHES)) {
			const last = way[way.size() - 1];
			fights.push({ x: last.X, z: last.Z });
		}
		const far = fights.filter((spot) => nearestTo(spot, STEEL_THINGS) > TWO_STEPS);
		if (far.size() > 0)
			throw far
				.map(({ x, y, z }) => `nothing near (${x}, ${y}, ${z}): ${nearestTo({ x, y, z }, STEEL_THINGS)}`)
				.join("\n");
	});

	it("are of every kind somewhere", () => {
		for (const [id] of pairs(BIG)) expect(STEEL_THINGS.some((each) => each.id === id)).toBe(true);
	});
});

/** Half of the longest car anybody drives there. */
const NOSE = 5.7;
/** How far from a corner the car's own corners get when somebody takes it fast. Measured: its middle is up to 5 off. */
const SWING = 5 + 6.3;

describe("Things at Hale and Sons", () => {
	it("stand where there is room for them, and leave every way open", () => {
		checkThings(TOWYARD.bounds, TOWYARD.solids, TOW_THINGS, TOW_CLEAR);
		const walk = new Walk(TOWYARD.bounds, [...TOWYARD.solids, ...solidThings(TOW_THINGS)]).from(ARRIVE);
		for (const [name, spot] of pairs(TOW_SPOTS)) if (!walk.canReach(spot)) throw `nobody gets to the ${name}`;
	});

	it("stand clear of every way a car has to take", () => {
		for (const { at, toGate, toShutter } of STANDS) {
			for (const way of [toGate, toShutter]) {
				let from = at;
				for (const corner of way) {
					// The nose goes on past a corner before the car is round it.
					const on = corner === way[way.size() - 1] ? 0 : NOSE / distance(from, corner);
					const to = {
						x: corner.x + (corner.x - from.x) * on,
						z: corner.z + (corner.z - from.z) * on,
					};
					// Small things as well: nobody wants to lose their run-up to a chair.
					for (const thing of TOW_THINGS) {
						const open = thing.y !== undefined || isOpen(from, to, [footprint(thing)], 3);
						if (!open)
							throw `${thing.id} at ${thing.x}, ${thing.z} is in the way from ${from.x}, ${from.z}`;
					}
					from = corner;
				}
			}
		}
	});

	it("stand clear of where somebody turns a car too fast", () => {
		for (const { at, toGate, toShutter } of STANDS) {
			for (const way of [toGate, toShutter]) {
				let from = at;
				for (let i = 0; i < way.size() - 1; i++) {
					const [corner, after] = [way[i], way[i + 1]];
					const turns =
						(corner.x - from.x) * (after.z - corner.z) !== (corner.z - from.z) * (after.x - corner.x);
					from = corner;
					if (!turns) continue;
					for (const { name, x0, x1, z0, z1 } of solidThings(TOW_THINGS)) {
						const near = { x: math.clamp(corner.x, x0, x1), z: math.clamp(corner.z, z0, z1) };
						if (distance(near, corner) < SWING)
							throw `${name} at ${near.x}, ${near.z} is ${distance(near, corner)} from ${corner.x}, ${corner.z}`;
					}
				}
			}
		}
	});

	it("are near wherever people fight", () => {
		for (const { name, round } of [HALE, ...TOW_MEN])
			for (const stop of round)
				if (nearestTo(stop, TOW_THINGS) > TWO_STEPS) throw `nothing near ${name} at ${stop.x}, ${stop.z}`;
	});
});

describe("Things at the Crown Garage", () => {
	it("stand where there is room for them, and leave every way open", () => {
		checkThings(GARAGE.bounds, GARAGE.solids, GARAGE_THINGS, GARAGE_CLEAR);
		const walk = new Walk(GARAGE.bounds, [...GARAGE.solids, ...solidThings(GARAGE_THINGS)]).from(GARAGE_START);
		for (const [name, spot] of pairs(GARAGE_SPOTS)) if (!walk.canReach(spot)) throw `nobody gets to the ${name}`;
	});

	it("are near wherever people fight, on both floors", () => {
		for (const { name, round } of [NICO, VINCE, ...BELOW])
			for (const stop of round)
				if (nearestTo(stop, GARAGE_THINGS) > TWO_STEPS + 3)
					throw `nothing near ${name} at ${stop.x}, ${stop.z}`;
	});
});

const PLANS = new Array<DefensePlan>();
const guard = { order: { kind: "hold", post: "safe" }, rescues: false } as const;
for (const gate of ["open", "street", "lane"] as const)
	for (const bay of ["near", "far"] as const)
		for (const first of BARRIER_SITES)
			for (const second of BARRIER_SITES)
				if (first !== second)
					PLANS.push({
						barriers: [first, second],
						gate,
						bay,
						perch: "road",
						guards: [guard, guard],
					} as DefensePlan);

describe("Things in a raid", () => {
	it("stand where there is room for them", () => {
		const spots = [...streetClear(PLANS[0]), DOOR_POST];
		for (const [, spot] of pairs(CORNERS)) spots.push(spot);
		checkThings(DISTRICT_BOUNDS, DISTRICT_BLOCKS, STREET_THINGS, spots);
	});

	it("do not stand in what the street is dressed with", () => {
		const wrong = new Array<string>();
		for (const placed of STREET_THINGS) {
			if (placed.there === true || placed.y !== undefined) continue;
			const box = footprint(placed);
			const hit = DISTRICT_DRESSING.find(
				(piece) => piece.y0 < 3 && piece.y1 > 0.6 && piece.unless === undefined && overlaps(box, piece),
			);
			if (hit !== undefined) wrong.push(`${placed.id} at (${placed.x}, ${placed.z}) stands in ${hit.name}`);
		}
		if (wrong.size() > 0) throw wrong.join(", ");
	});

	it("keep their distance from everything a family can build, and from its posts", () => {
		for (const plan of PLANS)
			for (const block of planBlocks(plan))
				for (const placed of STREET_THINGS) {
					const { x0, x1, z0, z1 } = footprint(placed);
					if (overlaps({ x0: x0 - 2, x1: x1 + 2, z0: z0 - 2, z1: z1 + 2 }, block))
						throw `${placed.id} at (${placed.x}, ${placed.z}) leans on ${block.name}`;
				}
		for (const site of BARRIER_SITES) expect(BARRIERS[site]).toBeDefined();
		for (const [, post] of pairs(POSTS)) expect(nearestTo(post, solidOnly()) > 6).toBe(true);
	});

	it("leave every target within reach of a loaded carrier, whichever way is blocked", () => {
		const things = solidThings(STREET_THINGS);
		for (const plan of [PLANS[0], PLANS[13], PLANS[27], PLANS[50], PLANS[PLANS.size() - 1]]) {
			for (const start of [ATTACK_START, LANE_START]) {
				const canReach = reachable(DISTRICT_BOUNDS, [...solidBlocks(plan, false), ...things], start);
				const could = reachable(DISTRICT_BOUNDS, solidBlocks(plan, false), start);
				for (const spot of streetClear(plan))
					if (could(spot) && !canReach(spot)) throw `(${spot.x}, ${spot.z}) is cut off`;
			}
		}
		expect(CARRIER_RADIUS).toBe(2);
	});

	it("give both sides the same", () => {
		const yard = STREET_THINGS.filter(({ z }) => z < -160);
		for (const { id, x, z } of yard)
			if (!yard.some((other) => other.id === id && other.x === -x && other.z === z)) throw `${id} has no twin`;
		// Flipped tables would be walls, and walls are for whoever builds them.
		expect(STREET_THINGS.some(({ id }) => id === "table")).toBe(false);
		const near = (spot: High) => STREET_THINGS.filter((each) => nearestTo(spot, [each]) < 45).size();
		const [theirs, ours] = [near({ x: 9, z: -61 }), near(DOOR_POST)];
		if (math.abs(theirs - ours) > 3) throw `${theirs} by the van and ${ours} by the door`;
	});
});

function solidOnly() {
	return STREET_THINGS.filter(({ id }) => !isHeld(id) && BIG[id].solid);
}

describe("Crates to push over", () => {
	it("never fall through a wall, whichever side somebody pushes from", () => {
		const wrong = new Array<string>();
		for (const [{ name, solids }, things] of [
			[STEELWORKS, STEEL_THINGS],
			[TOWYARD, TOW_THINGS],
			[GARAGE, GARAGE_THINGS],
		] as const) {
			for (const crates of things.filter(({ id }) => id === "stack")) {
				const { x0, x1, y0, z0, z1 } = footprint(crates);
				// As far as they are high. On anything lower they burst on top, where everybody sees it.
				const far = BIG.stack.size[1];
				for (const [x, z] of [
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1],
				]) {
					const fall = {
						x0: x0 + math.min(0, x * far),
						x1: x1 + math.max(0, x * far),
						z0: z0 + math.min(0, z * far),
						z1: z1 + math.max(0, z * far),
					};
					const wall = solids.find((each) => overlaps(each, fall) && each.y0 < y0 + 3 && each.y1 >= y0 + far);
					if (wall !== undefined)
						wrong.push(`${name}: crates at ${crates.x}, ${crates.z} into ${wall.name} (${x}, ${z})`);
				}
			}
		}
		if (wrong.size() > 0) throw wrong.join("\n");
	});
});
