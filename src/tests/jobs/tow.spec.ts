import { describe, expect, it } from "../framework";
import { contains, reachable } from "../floorplan";
import {
	BANK,
	BANK_GAP,
	BANK_LAUNCH,
	CAR_AT,
	EXTRA,
	GATE,
	inRect,
	isOut,
	MEET,
	SHUTTER_SPOT,
	SIDE_GATE,
	START,
	WINCH,
	YARD_BLOCKS,
	YARD_BOUNDS,
	YARD_TRIM,
} from "shared/jobs/towLayout";
import {
	DECOY_CARS,
	DECOY_ROUTES,
	follow,
	hears,
	hookOf,
	PATROL_POST,
	SALOON_HEIGHT,
	shutterHeight,
	TOW_LENGTH,
} from "shared/jobs/towRules";
import { drive, headingOf, LAUNCH_SPEED, Motion, wrapAngle, yawTowards } from "shared/sim/carMotion";
import { Block, Spot } from "shared/world/districtLayout";

const NORTH = new Vector3(0, 0, -1);
const EAST = new Vector3(1, 0, 0);
const TOP = 38;

/** Drive for a while with the stick held one way. */
function hold(from: Motion, push: Vector3, seconds: number): Motion {
	let motion = from;
	for (let i = 0; i < seconds * 60; i++) motion = drive(motion, push, TOP, 1 / 60);
	return motion;
}

/** Everything a car needs room for: three studs each side of its middle. */
function carRoom(extra: ReadonlyArray<Block>, spot: Spot): boolean {
	return reachable(YARD_BOUNDS, [...YARD_BLOCKS, ...extra], CAR_AT)(spot);
}

describe("Driving", () => {
	it("goes where the stick points, and answers at once", () => {
		const away = hold({ yaw: 0, speed: 0 }, NORTH, 0.5);
		expect(away.speed).toBeGreaterThan(10);
		expect(away.yaw).toBe(0);
		const turned = hold({ yaw: 0, speed: 20 }, EAST, 1.2);
		expect(math.abs(wrapAngle(turned.yaw - yawTowards(EAST)))).toBeLessThan(0.05);
		expect(headingOf(yawTowards(EAST)).sub(EAST).Magnitude).toBeLessThan(0.01);
	});

	it("never goes faster than it can, and rolls to a stop with hands off", () => {
		expect(hold({ yaw: 0, speed: 0 }, NORTH, 5).speed).toBe(TOP);
		expect(hold({ yaw: 0, speed: TOP }, new Vector3(), 5).speed).toBe(0);
	});

	it("brakes, then backs up with its tail towards the stick", () => {
		const braking = hold({ yaw: 0, speed: 30 }, NORTH.mul(-1), 0.3);
		expect(braking.speed).toBeGreaterThan(0);
		const back = hold({ yaw: 0, speed: 30 }, NORTH.mul(-1), 3);
		expect(back.speed).toBeLessThan(-5);
		expect(math.abs(back.yaw)).toBeLessThan(0.05);
	});
});

describe("The tow yard", () => {
	it("keeps everything inside its walls", () => {
		for (const block of YARD_BLOCKS) expect(contains(YARD_BOUNDS, block)).toBe(true);
		expect(YARD_TRIM.size() + YARD_BLOCKS.size()).toBeLessThan(330);
	});

	it("has a way out by the bank, and one by the shutter", () => {
		const closed = [EXTRA.sideShut, EXTRA.gate];
		expect(carRoom([...closed, EXTRA.shutterShut], { x: -41, z: -150 })).toBe(true);
		expect(carRoom([...closed, EXTRA.bankShut], { x: 75, z: -150 })).toBe(true);
		expect(carRoom([...closed, EXTRA.bankShut, EXTRA.shutterShut], { x: 0, z: -150 })).toBe(false);
	});

	it("throws a quick car right over the scrap, and lets a slow one roll across", () => {
		const tail = 5.7;
		// Above the roofs with the last wheel, at the slowest speed that is thrown at all.
		let [x, y, vy] = [BANK.lip as number, BANK.height as number, BANK_LAUNCH as number];
		while (y > EXTRA.scrapLine.y1 - 2.3 && vy > -200) {
			x -= LAUNCH_SPEED / 240;
			vy -= 196.2 / 240;
			y += vy / 240;
		}
		expect(x + tail).toBeLessThan(EXTRA.scrapLine.z1);
		expect(EXTRA.scrapLine.y1).toBeLessThan(BANK.height);
		expect(inRect(BANK_GAP, { x: (BANK.x[0] + BANK.x[1]) / 2, z: -131 })).toBe(true);
	});

	it("gives a straight driver time to slip under the shutter", () => {
		// From the office to the shutter is about 90 studs with a corner in it.
		expect(shutterHeight(5)).toBeGreaterThan(SALOON_HEIGHT + 0.6);
		expect(shutterHeight(20)).toBe(0);
	});

	it("has the winch where someone on foot can reach it", () => {
		expect(reachable(YARD_BOUNDS, [...YARD_BLOCKS, EXTRA.shutterShut], START)(WINCH)).toBe(true);
		expect(reachable(YARD_BOUNDS, [...YARD_BLOCKS, EXTRA.shutterShut], START)(SHUTTER_SPOT)).toBe(true);
	});

	it("leads the wrecker out by the left gate, or through the tires", () => {
		const closed = [EXTRA.bankShut, EXTRA.shutterShut, ...EXTRA.funnel];
		expect(carRoom([...closed, EXTRA.tires], { x: -75, z: -54 })).toBe(true);
		expect(carRoom([...closed, EXTRA.tires, EXTRA.sideShut], { x: 0, z: -150 })).toBe(false);
		expect(carRoom([...closed, EXTRA.sideShut], { x: 0, z: -150 })).toBe(true);
		expect(SIDE_GATE.z1 - SIDE_GATE.z0).toBeGreaterThan(16);
	});

	it("knows when you are out, and that the meeting place is", () => {
		expect(isOut(MEET)).toBe(true);
		for (const spot of [CAR_AT, SHUTTER_SPOT, WINCH, { x: 0, z: -124 }]) expect(isOut(spot)).toBe(false);
	});
});

describe("A car on a hook", () => {
	it("hangs on at the same length, and swings wide in a sharp turn", () => {
		let at: Spot = { x: 0, z: 0 };
		let tow: Spot = { x: 0, z: 15 };
		let motion: Motion = { yaw: 0, speed: 30 };
		let widest = 0;
		for (let i = 0; i < 90; i++) {
			motion = drive(motion, EAST, TOP, 1 / 60);
			const way = headingOf(motion.yaw);
			at = { x: at.x + (way.X * motion.speed) / 60, z: at.z + (way.Z * motion.speed) / 60 };
			const hook = hookOf(at, { x: way.X, z: way.Z });
			tow = follow(tow, hook);
			const far = math.sqrt((tow.x - hook.x) ** 2 + (tow.z - hook.z) ** 2);
			expect(math.abs(far - TOW_LENGTH)).toBeLessThan(0.01);
			widest = math.max(widest, math.abs(tow.z - at.z));
		}
		expect(widest).toBeGreaterThan(5);
	});
});

describe("The night watchman", () => {
	it("follows noise, but only when nothing louder is going on", () => {
		expect(hears("post", 20, 30)).toBe(true);
		expect(hears("post", 20, 8)).toBe(false);
		expect(hears("post", 60, 30)).toBe(false);
		expect(hears("looking", 20, 30)).toBe(false);
	});

	it("leaves the gate wide open, whichever wreck rolls", () => {
		for (const lane of ["left", "right"] as const) {
			expect(carRoom([EXTRA.bankShut, EXTRA.sideShut, EXTRA.shutterShut], DECOY_CARS[lane])).toBe(true);
			for (const spot of DECOY_ROUTES[lane]) {
				for (const block of YARD_BLOCKS) if (block.y1 > 1) expect(inRect(block, spot, 2.6)).toBe(false);
			}
		}
		expect(inRect(GATE, PATROL_POST, 8)).toBe(true);
	});
});
