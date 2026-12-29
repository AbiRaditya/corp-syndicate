import { describe, expect, it } from "../framework";
import { checkGround } from "../placeChecks";
import {
	BAYS,
	CAR_START,
	closesSoon,
	EXIT_Z,
	isUnder,
	LANES,
	LastCar,
	LEVERS,
	openLane,
	PULLS,
	ROLL_TOP,
	ROWS,
	SHOP,
	SHOP_BLOCKS,
	SHOP_START,
	SHUTTER_SECONDS,
	TABLE,
} from "shared/campaign/lastCar";
import { drive, Motion, Pedals, STANDING_CAR } from "shared/sim/carMotion";

const HANDS_OFF: Pedals = { steer: 0, gas: false, brake: false, hand: false };
const SLOPE = { top: ROLL_TOP, slope: PULLS };

describe("Last Car Out", () => {
	it("goes where the plate points, and always comes back", () => {
		const car = new LastCar("left");
		expect(car.winch()).toBe(false);
		expect(car.turn()).toBeUndefined();
		expect(car.passes({ x: 0, z: TABLE.z - 5 })).toBeUndefined();
		// The plate swings under its weight, so the first way out is always a bay.
		expect(car.passes(TABLE)).toBe("plate");
		expect(car.heading).toBe("left");
		car.leaves();
		expect(car.passes({ x: -10, z: TABLE.z })).toBeUndefined();
		expect(car.passes(BAYS.left)).toBe("bay");
		expect(car.winch()).toBe(true);
		expect([car.where, car.heading, car.winched]).toEqual(["plate", "left", 1]);
		expect(car.turn()).toBe("ahead");
		expect(car.way()).toEqual({ x: 0, z: 1 });
		car.leaves();
		expect(car.where).toBe("ramp");
		expect(car.winch()).toBe(true);
		car.leaves();
		expect(car.passes({ x: 3, z: EXIT_Z })).toBe("out");
		expect(car.winch()).toBe(false);
	});

	it("always has one open lane in each row, with a warning before it changes", () => {
		for (let t = 0; t < 40; t += 0.25) {
			for (const row of [0, 1]) {
				expect([0, 1].includes(openLane(row, t, 0))).toBe(true);
				if (openLane(row, t, 0) !== openLane(row, t + 0.25, 0)) expect(closesSoon(row, t)).toBe(true);
			}
		}
	});

	it("never brings a shutter down on a car", () => {
		for (const lane of [0, 1]) {
			expect(isUnder(0, lane, { x: LANES[lane], z: ROWS[0] + 5 })).toBe(true);
			expect(isUnder(0, lane, { x: LANES[lane], z: ROWS[0] - 9 })).toBe(false);
			expect(isUnder(0, 1 - lane, { x: LANES[lane], z: ROWS[0] })).toBe(false);
		}
	});

	it("rolls by itself, and can be stopped before the first shutter from any speed", () => {
		let motion: Motion = { ...STANDING_CAR, yaw: math.pi };
		let far = 0;
		for (let i = 0; i < 240; i++) {
			motion = drive(motion, HANDS_OFF, SLOPE, 1 / 60);
			far += motion.speed / 60;
		}
		expect(motion.speed).toBe(ROLL_TOP);
		expect(far).toBeGreaterThan(TABLE.z - CAR_START.z);
		let stops = 0;
		while (motion.speed > 0) {
			motion = drive(motion, { ...HANDS_OFF, brake: true }, SLOPE, 1 / 60);
			stops += motion.speed / 60;
		}
		expect(stops).toBeLessThan(6);
		expect(SHUTTER_SECONDS).toBeGreaterThan(3);
	});

	it("leaves room to change lanes between two rows", () => {
		// From the way it stands in one lane, half to the right and back to straight.
		let motion: Motion = { ...STANDING_CAR, yaw: math.pi, speed: 8 };
		let [x, z] = [0, 0];
		for (let i = 0; i < 200 && x > -14; i++) {
			const steer = x > -6 ? 1 : -1;
			motion = drive(motion, { ...HANDS_OFF, steer }, { top: 8, slope: 0 }, 1 / 60);
			x -= (math.sin(motion.yaw) * motion.speed) / 60;
			z -= (math.cos(motion.yaw) * motion.speed) / 60;
		}
		expect(z).toBeLessThan(ROWS[1] - ROWS[0]);
	});

	it("has a floor with everything within reach and no way out", () => {
		const bounds = { ...SHOP, x0: SHOP.x0 - 2, x1: SHOP.x1 + 2, z0: SHOP.z0 - 2, z1: SHOP.z1 + 24 };
		checkGround(bounds, SHOP_BLOCKS, SHOP_START, [CAR_START, LEVERS, BAYS.left, BAYS.right, { x: 0, z: 0 }]);
	});
});
