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
	SERVICE_ROAD,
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
import {
	drive,
	headingOf,
	LAUNCH_SPEED,
	Motion,
	Pedals,
	SLIDE_SPEED,
	STANDING_CAR,
	Tune,
	turnRate,
} from "shared/sim/carMotion";
import { Block, Spot } from "shared/world/districtLayout";

const TOP = 38;

const HANDS_OFF: Pedals = { steer: 0, gas: false, brake: false, hand: false };
const GAS: Pedals = { ...HANDS_OFF, gas: true };
const BRAKE: Pedals = { ...HANDS_OFF, brake: true };
const at = (speed: number): Motion => ({ ...STANDING_CAR, yaw: 0, speed });

/** Keep the pedals like this for a while. */
function hold(from: Motion, pedals: Pedals, seconds: number, tune: Tune = { top: TOP }): Motion {
	let motion = from;
	for (let i = 0; i < seconds * 60; i++) motion = drive(motion, pedals, tune, 1 / 60);
	return motion;
}

/** Everything a car needs room for: three studs each side of its middle. */
function carRoom(extra: ReadonlyArray<Block>, spot: Spot): boolean {
	return reachable(YARD_BOUNDS, [...YARD_BLOCKS, ...extra], CAR_AT)(spot);
}

describe("Driving", () => {
	it("pulls away decisively, and never goes faster than it can", () => {
		const away = hold(at(0), GAS, 0.5);
		expect(away.speed).toBeGreaterThan(10);
		expect(away.yaw).toBe(0);
		expect(hold(at(0), GAS, 6).speed).toBe(TOP);
		expect(hold(at(TOP), HANDS_OFF, 6).speed).toBe(0);
	});

	it("turns tightly when slow, and in a wider bow when fast", () => {
		const radius = (speed: number) => speed / turnRate(speed);
		expect(radius(8)).toBeLessThan(9);
		expect(radius(TOP)).toBeGreaterThan(radius(8) * 2);
		const right = hold(at(15), { ...GAS, steer: 1 }, 0.5);
		expect(right.yaw).toBeLessThan(-0.3);
		// A key that is only tapped straightens out by itself.
		expect(math.abs(hold(right, GAS, 0.3).wheel)).toBeLessThan(0.01);
	});

	it("stays put on the brake, and only backs up on a fresh press", () => {
		const stopped = hold(at(30), BRAKE, 3);
		expect(stopped.speed).toBe(0);
		expect(stopped.yaw).toBe(0);
		const back = hold(hold(stopped, HANDS_OFF, 0.1), BRAKE, 1);
		expect(back.speed).toBeLessThan(-5);
		expect(hold(back, GAS, 1).speed).toBeGreaterThan(0);
	});

	it("swings its tail out on the handbrake, and catches itself afterwards", () => {
		const sliding = hold(at(32), { ...HANDS_OFF, steer: 1, hand: true }, 0.4);
		expect(sliding.slide).toBeGreaterThan(0.3);
		expect(sliding.speed).toBeGreaterThan(SLIDE_SPEED);
		// The nose turns further than the car goes.
		const plain = hold(at(32), { ...HANDS_OFF, steer: 1 }, 0.4);
		expect(sliding.yaw).toBeLessThan(plain.yaw - 0.2);
		expect(math.abs(hold(sliding, GAS, 1.1).slide)).toBeLessThan(0.02);
		// Standing still, or crawling, nothing slides.
		expect(hold(at(8), { ...HANDS_OFF, steer: 1, hand: true }, 0.3).slide).toBe(0);
	});

	it("only rolls without an engine, once the brake has been let go", () => {
		const slope: Tune = { top: 14, slope: 6 };
		const parked: Motion = { ...at(0), parked: true };
		expect(hold(parked, HANDS_OFF, 2, slope).speed).toBe(0);
		expect(hold(parked, BRAKE, 2, slope).speed).toBe(0);
		const rolling = hold(hold(parked, BRAKE, 0.2, slope), HANDS_OFF, 1, slope);
		expect(rolling.speed).toBeGreaterThan(4);
		expect(hold(rolling, GAS, 0.5, slope).speed).toBeLessThan(10);
		// Pressing the brake again never backs it up a hill.
		const held = hold(hold(hold(rolling, BRAKE, 1, slope), HANDS_OFF, 0.02, slope), BRAKE, 1, slope);
		expect(held.speed).toBe(0);
	});

	it("reaches the speed for the jump well before the bank ends", () => {
		let motion = at(0);
		let far = 0;
		while (motion.speed < LAUNCH_SPEED) {
			motion = drive(motion, GAS, { top: TOP }, 1 / 60);
			far += motion.speed / 60;
		}
		expect(far).toBeLessThan(CAR_AT.z - BANK.from);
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

	it("always has a long way round once the quick ways are gone", () => {
		const missed = [EXTRA.gate, EXTRA.shutterShut, EXTRA.scrapLine, ...EXTRA.bankSide];
		for (const spot of [CAR_AT, SHUTTER_SPOT, { x: -41, z: -84 }]) {
			const from = reachable(YARD_BOUNDS, [...YARD_BLOCKS, ...missed], spot);
			expect(from(SERVICE_ROAD)).toBe(true);
			expect(from(MEET)).toBe(true);
		}
		expect(carRoom([...missed, EXTRA.sideShut], MEET)).toBe(false);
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
		let car: Spot = { x: 0, z: 0 };
		let tow: Spot = { x: 0, z: 15 };
		let motion = at(30);
		let widest = 0;
		for (let i = 0; i < 90; i++) {
			motion = drive(motion, { ...GAS, steer: 1 }, { top: TOP }, 1 / 60);
			const way = headingOf(motion.yaw);
			car = { x: car.x + (way.X * motion.speed) / 60, z: car.z + (way.Z * motion.speed) / 60 };
			const hook = hookOf(car, { x: way.X, z: way.Z });
			tow = follow(tow, hook);
			const far = math.sqrt((tow.x - hook.x) ** 2 + (tow.z - hook.z) ** 2);
			expect(math.abs(far - TOW_LENGTH)).toBeLessThan(0.01);
			widest = math.max(widest, math.abs(tow.z - car.z));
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
