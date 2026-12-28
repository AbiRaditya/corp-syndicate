import { describe, expect, it } from "../framework";
import { findTrap, overlaps, reachable } from "../floorplan";
import { CARRY_SPEED, VAN_REACH } from "shared/config/balance";
import { rest, studsOf } from "shared/jobs/roads";
import { JOBS } from "shared/jobs/catalog";
import {
	CAR,
	DOCK_GUARD,
	FLOOR_BLOCKS,
	FLOOR_BOUNDS,
	FLOOR_EXIT,
	FLOOR_START,
	FLOOR_TAKE_OUT,
	FLOOR_TRIM,
	floorAt,
	GATES,
	HALL_AREA,
	HALL_CASES,
	HALL_GUARDS,
	HALLS,
	HEIGHTS,
	Level,
	levelAt,
	LIFT,
	LIFT_MIDDLE,
	onLift,
	RAIL_HEIGHT,
	rideSeconds,
	STAIRS,
	STEPS,
	WAIT_AT,
} from "shared/jobs/floorLayout";
import { floorTask, Lift, rideLabel } from "shared/jobs/floorRules";
import {
	Bay,
	BAYS,
	CAR_SPEED,
	carRoute,
	COVER,
	DEEP_CASE,
	DEEP_GUARD,
	LOADING,
	NEAR_CASE,
	NIGHT_MAN,
	OUT,
	PANELS,
	PARKED,
	SHUTTERS,
	takeOutSpot,
	VAULT_CORNER,
	VAULT_PATROL,
	WAY_CASES,
	WAY_START,
	YARD_CREW,
} from "shared/jobs/pickupLayout";
import { CAR_SPACES, carTask, isFull, TAKE_OUT, TAKE_OUT_REACH } from "shared/jobs/pickupRules";
import { MOST_TEXT } from "shared/tags";
import { Block, Rect, Spot } from "shared/world/districtLayout";
import {
	FACTORY_BLOCKS,
	FACTORY_BOUNDS,
	FACTORY_CAR,
	FACTORY_ROUTES,
	FACTORY_SECOND_EXIT,
	FACTORY_START,
	SHUTTER,
} from "shared/world/factoryLayout";

const JUMP = 7.2;
/** How far a guard leaves his post for somebody carrying. */
const GUARD_LEASH = 28;
const gap = (a: Spot, b: Spot) => math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
const fits = (text: string) => {
	if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
};
const solidAt = (at: Spot, blocks: ReadonlyArray<Block>, radius = 1.5, feet = 0): Block | undefined => {
	const body: Rect = { x0: at.x - radius, x1: at.x + radius, z0: at.z - radius, z1: at.z + radius };
	return blocks.find((block) => block.y1 > feet + 0.6 && block.y0 < feet + 5 && overlaps(body, block));
};
/** Is there a straight view between two people standing on the same floor? */
const canSee = (a: Spot, b: Spot, blocks: ReadonlyArray<Block>): boolean => {
	for (let i = 1; i < 200; i++) {
		const at = { x: a.x + ((b.x - a.x) * i) / 200, z: a.z + ((b.z - a.z) * i) / 200 };
		if (blocks.some((o) => o.y0 < 4.5 && o.y1 > 4.5 && at.x > o.x0 && at.x < o.x1 && at.z > o.z0 && at.z < o.z1))
			return false;
	}
	return true;
};

describe("Last Pickup: the car", () => {
	it("has two spaces, for cases or people", () => {
		expect(CAR_SPACES).toBe(2);
		for (let cases = 0; cases <= 2; cases++) {
			for (const people of [0, 1, 2]) {
				if (cases + people > CAR_SPACES) continue;
				expect(isFull(cases, people)).toBe(cases + people === 2);
				const text = carTask(cases, people);
				expect(text === undefined).toBe(cases + people === 0);
				if (text !== undefined) fits(text);
			}
		}
		fits(TAKE_OUT);
	});

	it("gives a case back beside the car, away from where it is loaded and left", () => {
		const places: ReadonlyArray<readonly [Spot, Spot]> = [
			[FACTORY_CAR, takeOutSpot(FACTORY_CAR)],
			[FACTORY_SECOND_EXIT, takeOutSpot(FACTORY_SECOND_EXIT)],
			[LOADING.near, OUT.near],
			[LOADING.far, OUT.far],
			[FLOOR_EXIT, FLOOR_TAKE_OUT],
		];
		for (const [car, out] of places) expect(gap(car, out)).toBeGreaterThan(VAN_REACH + TAKE_OUT_REACH);
		for (const [, out] of places.filter((_, i) => i < 4))
			expect(solidAt(out, FACTORY_BLOCKS)?.name).toBe(undefined);
	});

	it("says what is at stake before anyone goes", () => {
		for (const each of JOBS.pickup.versions) {
			expect(each.released).toBe(false);
			expect(each.pitch !== "").toBe(true);
		}
	});
});

describe("One more case", () => {
	const closed = [...FACTORY_BLOCKS, SHUTTER.block];

	it("shows the second case and its guard from the first, just inside the vault door", () => {
		const door = FACTORY_ROUTES.vaultFront;
		expect(gap(NEAR_CASE, { x: (door.x0 + door.x1) / 2, z: door.z0 })).toBeLessThan(9);
		expect(canSee(NEAR_CASE, DEEP_CASE, closed)).toBe(true);
		expect(canSee(NEAR_CASE, DEEP_GUARD, closed)).toBe(true);
	});

	it("lets anyone take the first without waking the man beside the second", () => {
		expect(gap(DEEP_GUARD, NEAR_CASE)).toBeGreaterThan(GUARD_LEASH + 1);
		expect(gap(DEEP_GUARD, DEEP_CASE)).toBeLessThan(8);
		// The patrol passes the open door, and sees nothing of the case from either end.
		expect(canSee(VAULT_PATROL.from, NEAR_CASE, closed)).toBe(false);
		expect(canSee(VAULT_PATROL.to, NEAR_CASE, closed)).toBe(false);
		expect(canSee({ x: 28, z: -179 }, NEAR_CASE, closed)).toBe(true);
	});

	it("keeps everyone clear of walls, and both cases in reach by either way in", () => {
		for (const spot of [NEAR_CASE, DEEP_CASE, DEEP_GUARD, VAULT_PATROL.from, VAULT_PATROL.to]) {
			const hit = solidAt(spot, closed);
			if (hit !== undefined) throw `(${spot.x}, ${spot.z}) is in ${hit.name}`;
		}
		expect(canSee(VAULT_PATROL.from, VAULT_PATROL.to, closed)).toBe(true);
		for (const shut of [
			FACTORY_ROUTES.alley,
			FACTORY_ROUTES.yard,
			FACTORY_ROUTES.vaultFront,
			FACTORY_ROUTES.backLane,
		]) {
			const canReach = reachable(FACTORY_BOUNDS, closed, FACTORY_START, [shut]);
			expect(canReach(NEAR_CASE) && canReach(DEEP_CASE)).toBe(true);
		}
	});
});

describe("The long way home", () => {
	const works = [...FACTORY_BLOCKS.filter((block) => block.name !== "Car"), ...COVER];
	/** The shutter in the middle of the hall is stuck, as always. */
	const withDoors = (open: Bay | undefined) => [
		...works,
		SHUTTER.block,
		...BAYS.filter((bay) => bay !== open).map((bay) => SHUTTERS[bay]),
	];

	it("starts between the two ways out, with a panel beside each", () => {
		const canReach = reachable(FACTORY_BOUNDS, withDoors(undefined), WAY_START);
		for (const bay of BAYS) {
			expect(canReach(PANELS[bay].from)).toBe(true);
			expect(gap(WAY_START, PANELS[bay].from)).toBeLessThan(20);
			expect(solidAt(PANELS[bay].at, works, 0.5)?.name).toBe(undefined);
		}
		for (const spot of [...WAY_CASES, VAULT_CORNER]) expect(canReach(spot)).toBe(true);
		expect(gap(VAULT_CORNER, WAY_START)).toBeGreaterThan(20);
		expect(gap(PANELS.near.from, PANELS.far.from)).toBeGreaterThan(10);
		// Both ways out of the vault are in view.
		expect(canSee(WAY_START, { x: 28, z: -187 }, works)).toBe(true);
		expect(canSee(WAY_START, { x: -5, z: -208 }, works)).toBe(true);
	});

	it("reaches either bay from the vault with the other way out closed", () => {
		const near = reachable(FACTORY_BOUNDS, withDoors("near"), WAY_START, [FACTORY_ROUTES.backLane]);
		expect(near(LOADING.near)).toBe(true);
		const far = reachable(FACTORY_BOUNDS, withDoors("far"), WAY_START, [FACTORY_ROUTES.vaultFront]);
		expect(far(LOADING.far)).toBe(true);
		expect(findTrap(withDoors(undefined))).toBe(undefined);
	});

	it("is a short dash to one bay and a long carry to the other", () => {
		const near = [WAY_CASES[0], { x: 28, z: -186 }, { x: 58, z: -172 }, LOADING.near];
		const far = [
			WAY_CASES[0],
			{ x: -4, z: -212 },
			{ x: -24, z: -212 },
			{ x: -34, z: -201 },
			{ x: -76, z: -200 },
			{ x: -78, z: -130 },
			LOADING.far,
		];
		for (const [route, blocks] of [
			[near, withDoors("near")],
			[far, withDoors("far")],
		] as ReadonlyArray<readonly [ReadonlyArray<Spot>, ReadonlyArray<Block>]>) {
			for (let studs = 0; studs < studsOf(route); studs += 1) {
				const at = rest(route, studs)[0];
				const hit = solidAt(at, blocks, 1);
				if (hit !== undefined) throw `${hit.name} is in the way at (${at.x}, ${at.z})`;
			}
		}
		expect(studsOf(near) / CARRY_SPEED).toBeLessThan(12);
		expect(studsOf(far)).toBeGreaterThan(studsOf(near) * 1.8);
		expect(studsOf(far) / CARRY_SPEED).toBeLessThan(26);
	});

	it("keeps the yard's men out until the near bay opens", () => {
		for (const { from, to } of YARD_CREW) {
			expect(solidAt(from, works)?.name).toBe(undefined);
			expect(canSee(from, to, works)).toBe(true);
			for (const spot of [from, to]) expect(canSee(spot, WAY_CASES[0], withDoors(undefined))).toBe(false);
			// Open, there is a way in for them.
			expect(reachable(FACTORY_BOUNDS, withDoors("near"), from)({ x: 58, z: -132 })).toBe(true);
		}
	});

	it("gives cover from the one man on the long way", () => {
		expect(canSee(NIGHT_MAN.from, NIGHT_MAN.to, works)).toBe(true);
		for (const block of COVER) {
			const [x, z] = [(block.x0 + block.x1) / 2, (block.z0 + block.z1) / 2];
			const beside = block.x0 < -80 ? { x, z: block.z1 + 3 } : { x: block.x1 + 3, z };
			expect(solidAt(beside, works)?.name).toBe(undefined);
			expect(canSee(beside, NIGHT_MAN.to, works)).toBe(false);
		}
	});

	it("brings the car to either bay without scraping anything", () => {
		for (const [from, to] of [
			[undefined, "near"],
			[undefined, "far"],
			["near", "far"],
			["far", "near"],
		] as ReadonlyArray<readonly [Bay | undefined, Bay]>) {
			const route = carRoute(from, to);
			const open = works.filter((block) => block.name !== "BayShutter");
			for (let studs = 0; studs < studsOf(route) - 1; studs += 1) {
				const at = rest(route, studs)[0];
				const hit = solidAt(at, open, 3.9);
				if (hit !== undefined) throw `the car hits ${hit.name} at (${at.x}, ${at.z})`;
			}
			expect(route[route.size() - 1]).toEqual(PARKED[to]);
			expect(studsOf(route) / CAR_SPEED).toBeLessThan(15);
		}
		// It is loaded from beside it, not from inside it.
		for (const bay of BAYS) {
			expect(gap(LOADING[bay], PARKED[bay])).toBeGreaterThan(6);
			expect(gap(LOADING[bay], PARKED[bay])).toBeLessThan(9);
		}
	});
});

describe("Split floor: the lift", () => {
	it("serves one floor at a time, and takes a while", () => {
		const lift = new Lift();
		expect(lift.isOpen("street")).toBe(true);
		expect(lift.go("street", 0)).toBe(false);
		expect(lift.go("up", 10)).toBe(true);
		expect(lift.go("down", 11)).toBe(false);
		for (const level of ["up", "street", "down"] as ReadonlyArray<Level>) expect(lift.isOpen(level)).toBe(false);
		expect(lift.heightAt(10)).toBe(0);
		expect(lift.heightAt(11.5)).toBeCloseTo(HEIGHTS.up / 2);
		expect(lift.arrive(12)).toBe(false);
		expect(lift.arrive(13.1)).toBe(true);
		expect(lift.arrive(13.2)).toBe(false);
		expect(lift.isOpen("up") && !lift.isOpen("street")).toBe(true);
		expect(rideSeconds(HEIGHTS.up, HEIGHTS.down)).toBe(6);
	});

	it("fits everything on the screen", () => {
		for (const level of ["up", "street", "down"] as ReadonlyArray<Level>) {
			fits(rideLabel(level));
			for (const at of ["up", "street", "down"] as ReadonlyArray<Level>) {
				for (const carrying of [true, false]) fits(floorTask(level, carrying, at));
			}
		}
	});
});

describe("Split floor: the building", () => {
	/** One floor as if it were the ground, with every gate open or shut. */
	const plan = (level: Level, gates: boolean): ReadonlyArray<Block> => {
		const all = gates ? [...FLOOR_BLOCKS, ...GATES.map((gate) => gate.block)] : FLOOR_BLOCKS;
		return all.map((block) => ({ ...block, y0: block.y0 - HEIGHTS[level], y1: block.y1 - HEIGHTS[level] }));
	};

	it("keeps every floor close enough to the street for crew and rivals to find their way", () => {
		for (const hall of HALLS) expect(math.abs(HEIGHTS[hall])).toBeLessThan(5);
	});

	it("gives each hall a case, a guard, a way to the lift and a way to its stairs", () => {
		for (const hall of HALLS) {
			const canReach = reachable(FLOOR_BOUNDS, plan(hall, true), HALL_CASES[hall]);
			const { from, to } = HALL_GUARDS[hall];
			const stairs = { x: (STAIRS[hall].x0 + STAIRS[hall].x1) / 2, z: -64.5 };
			for (const spot of [WAIT_AT[hall], from, to, stairs]) {
				if (!canReach(spot)) throw `no way to (${spot.x}, ${spot.z}) in the ${hall} hall`;
			}
			expect(canSee(from, to, plan(hall, false))).toBe(true);
			expect(floorAt(HALL_CASES[hall], 0)).toBe(HEIGHTS[hall]);
			expect(levelAt(HALL_CASES[hall])).toBe(hall);
			// Guarded, but not from the doorstep.
			expect(gap(from, WAIT_AT[hall])).toBeGreaterThan(20);
		}
	});

	it("reaches the lift, both stairs and the car from the start", () => {
		const canReach = reachable(FLOOR_BOUNDS, plan("street", true), FLOOR_START);
		const spots = [WAIT_AT.street, FLOOR_EXIT, FLOOR_TAKE_OUT, DOCK_GUARD.from, DOCK_GUARD.to];
		for (const hall of HALLS) spots.push({ x: (STAIRS[hall].x0 + STAIRS[hall].x1) / 2, z: -41 });
		for (const spot of spots) if (!canReach(spot)) throw `no way to (${spot.x}, ${spot.z})`;
		expect(gap(FLOOR_EXIT, FLOOR_START)).toBeGreaterThan(VAN_REACH + 10);
		expect(FLOOR_EXIT.z < CAR.z0 && FLOOR_EXIT.z > CAR.z0 - 8).toBe(true);
	});

	it("has stairs anyone can climb with full hands", () => {
		for (const hall of HALLS) {
			const x = (STAIRS[hall].x0 + STAIRS[hall].x1) / 2;
			let last = 0;
			for (let z = -43.25; z >= -63; z -= 0.5) {
				const height = floorAt({ x, z }, 0);
				expect(math.abs(height - last)).toBeLessThanOrEqual(0.51);
				const top = FLOOR_BLOCKS.reduce(
					(best, b) => (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 ? math.max(best, b.y1) : best),
					-math.huge,
				);
				expect(height).toBeCloseTo(top, 3);
				last = height;
			}
			expect(last).toBe(HEIGHTS[hall]);
			expect(FLOOR_BLOCKS.filter((block) => block.name === "Stair").size()).toBe(STEPS * 2);
		}
	});

	it("can't be cheated: nobody jumps up out of the pit or down out of the cold store", () => {
		expect(RAIL_HEIGHT - HEIGHTS.down).toBeGreaterThan(JUMP + 0.4);
		for (const mesh of FLOOR_BLOCKS.filter((block) => block.name === "Mesh")) {
			expect(mesh.y1 - HEIGHTS.up).toBeGreaterThan(JUMP + 0.4);
		}
		for (const gate of GATES) expect(gate.block.y1 - HEIGHTS[gate.level]).toBeGreaterThan(JUMP + 0.4);
		// With the lift away, its shaft is closed from every floor.
		for (const level of ["up", "street", "down"] as ReadonlyArray<Level>) {
			// Without the stairs, or the other floors would count as one with this.
			const canReach = reachable(FLOOR_BOUNDS, plan(level, true), WAIT_AT[level], [STAIRS.up, STAIRS.down]);
			expect(canReach(LIFT_MIDDLE)).toBe(false);
			expect(onLift(WAIT_AT[level])).toBe(false);
		}
		expect(onLift(LIFT_MIDDLE)).toBe(true);
	});

	it("makes the lift the quicker way with a case, when it is there", () => {
		for (const hall of HALLS) {
			const lift = gap(HALL_CASES[hall], WAIT_AT[hall]) + gap(LIFT_MIDDLE, FLOOR_EXIT) + 13;
			const top = { x: (STAIRS[hall].x0 + STAIRS[hall].x1) / 2, z: -62 };
			const stairs = gap(HALL_CASES[hall], top) + 18 + gap({ x: top.x, z: -44 }, FLOOR_EXIT);
			const ride = rideSeconds(HEIGHTS[hall], 0);
			expect(lift / CARRY_SPEED + ride).toBeLessThan(stairs / CARRY_SPEED);
			// And when it isn't, waiting for it to come all the way over is no better.
			const far = rideSeconds(HEIGHTS.up, HEIGHTS.down);
			expect(stairs / CARRY_SPEED - lift / CARRY_SPEED - ride).toBeLessThan(far + 4);
		}
	});

	it("is closed all round, stands on its own ground and leaves no gaps to get stuck in", () => {
		for (const level of ["up", "street", "down"] as ReadonlyArray<Level>) {
			const inside = plan(level, true).filter((block) => {
				if (level === "street") return true;
				return overlaps(block, HALL_AREA[level]);
			});
			const trap = findTrap(inside);
			if (trap !== undefined) throw `${level}: ${trap}`;
		}
		for (let x = -69; x < 70; x += 3) {
			for (let z = -129; z < 0; z += 3) {
				const floor = floorAt({ x, z }, 0);
				const under = FLOOR_BLOCKS.some((b) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y0 <= -5);
				if (!under) throw `nothing under (${x}, ${z}) at ${floor}`;
			}
		}
		for (const { x0, x1, z0, z1 } of [LIFT]) expect(x1 - x0 === 16 && z1 - z0 === 16).toBe(true);
	});

	it("stays small enough for a phone", () => {
		expect(FLOOR_BLOCKS.size() + FLOOR_TRIM.size() + 60).toBeLessThan(350);
		expect(FLOOR_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(10);
	});
});
