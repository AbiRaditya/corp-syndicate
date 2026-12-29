import { describe, expect, it } from "../framework";
import { checkGround } from "../placeChecks";
import {
	BAYS,
	BRAKE,
	CAR_SPEED,
	closesSoon,
	LastCar,
	openLane,
	RAMP_WINCH,
	ROWS,
	SHOP,
	SHOP_BLOCKS,
	SHOP_START,
	SHUTTER_SECONDS,
	TABLE_LEVER,
	WINCHES,
} from "shared/campaign/lastCar";

describe("Last Car Out", () => {
	it("goes where the plate points, and always comes back", () => {
		const car = new LastCar("left");
		expect(car.winch()).toBe(false);
		car.release();
		expect(car.where).toBe("table");
		expect(car.turn()).toBeUndefined();
		car.stopped();
		car.release();
		expect(car.where).toBe("bay");
		expect(car.winch()).toBe(false);
		car.stopped();
		expect(car.winch()).toBe(true);
		car.stopped();
		expect(car.turn()).toBe("ahead");
		car.release();
		expect(car.where).toBe("ramp");
	});

	it("is steered from lane to lane and stopped by a shut shutter", () => {
		const car = new LastCar("ahead");
		car.release();
		car.stopped();
		car.release();
		const lane = car.lane;
		expect(car.steer()).toBe(1 - lane);
		expect(car.meets(1 - lane)).toBe(true);
		expect(car.meets(lane)).toBe(false);
		expect([car.where, car.bumps]).toEqual(["shutter", 1]);
		expect(car.steer()).toBeUndefined();
		expect(car.winch()).toBe(true);
		car.stopped();
		expect(car.where).toBe("table");
	});

	it("always has one open lane in each row, with a warning before it changes", () => {
		for (let t = 0; t < 40; t += 0.25) {
			for (const row of [0, 1]) {
				expect([0, 1].includes(openLane(row, t, 0))).toBe(true);
				if (openLane(row, t, 0) !== openLane(row, t + 0.25, 0)) expect(closesSoon(row, t)).toBe(true);
			}
		}
	});

	it("leaves time to cross over between two rows", () => {
		expect((ROWS[1] - ROWS[0] - 13) / CAR_SPEED).toBeGreaterThan(0.4);
		expect(SHUTTER_SECONDS).toBeGreaterThan(3);
	});

	it("has a floor with everything within reach and no way out", () => {
		const bounds = { ...SHOP, x0: SHOP.x0 - 2, x1: SHOP.x1 + 2, z0: SHOP.z0 - 2, z1: SHOP.z1 + 24 };
		checkGround(bounds, SHOP_BLOCKS, SHOP_START, [
			BRAKE,
			TABLE_LEVER,
			RAMP_WINCH,
			WINCHES.left,
			WINCHES.right,
			BAYS.left,
		]);
	});
});
