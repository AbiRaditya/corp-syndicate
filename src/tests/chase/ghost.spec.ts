import { describe, expect, it } from "../framework";
import { Ghost } from "shared/chase/ghost";
import { CarState, packCars, unpackCars } from "shared/chase/wire";
import { drive, Motion, Pedals, PLAIN, STANDING_CAR, wayOf } from "shared/sim/carMotion";
import { Rng } from "shared/rng";

const STEP = 1 / 60;

function stateOf(at: Vector3, motion: Motion, pedals: Pedals): CarState {
	return {
		id: 4,
		at,
		motion,
		pedals,
		real: math.abs(motion.speed),
		pitch: 0.1,
		grounded: true,
		sign: "charges",
		nerve: 3,
	};
}

describe("News of the cars", () => {
	it("arrives as it was sent, in a few bytes", () => {
		const pedals = { steer: -0.5, gas: true, brake: false, hand: true };
		const motion = { ...STANDING_CAR, yaw: -2.5, speed: 37.5, slide: 0.3, wheel: -0.75 };
		const packed = packCars(1234.5678, [stateOf(new Vector3(-2600.25, 3, 812.5), motion, pedals)]);
		expect(buffer.len(packed)).toBeLessThan(36);
		const { time, cars } = unpackCars(packed)!;
		expect(time).toBeCloseTo(1234.5678, 6);
		const [car] = cars;
		expect(car.id).toBe(4);
		expect(car.at.X).toBeCloseTo(-2600.25, 2);
		expect(car.motion.yaw).toBeCloseTo(-2.5, 3);
		expect(car.motion.speed).toBeCloseTo(37.5, 2);
		expect(car.motion.slide).toBeCloseTo(0.3, 1);
		expect([car.pedals.gas, car.pedals.brake, car.pedals.hand]).toEqual([true, false, true]);
		expect([car.sign, car.nerve, car.grounded]).toEqual(["charges", 3, true]);
	});

	it("is not fooled by something else", () => {
		expect(unpackCars("hello")).toBe(undefined);
		expect(unpackCars(buffer.create(12))).toBe(undefined);
	});
});

/** A car that zigzags for a while, seen on a screen that hears of it late, unevenly and not always. */
export function seenLate(delay: number, jitter: number, loss: number): { off: number; worst: number; jump: number } {
	const rng = new Rng(9);
	let motion: Motion = { ...STANDING_CAR, yaw: 0, speed: 30 };
	let at = new Vector3(0, 3, 0);
	let pedals: Pedals = { steer: 0, gas: true, brake: false, hand: false };
	const post = new Array<{ readonly due: number; readonly sent: number; readonly state: CarState }>();
	let ghost: Ghost | undefined;
	let [total, count, worst, jump] = [0, 0, 0, 0];
	let before: Vector3 | undefined;
	for (let tick = 0; tick < 60 * 20; tick++) {
		const now = tick * STEP;
		if (tick % 24 === 0) {
			const steer = rng.nextInteger(-1, 1);
			pedals = {
				steer,
				gas: rng.nextNumber() < 0.8,
				brake: rng.nextNumber() < 0.15,
				hand: steer !== 0 && rng.nextNumber() < 0.3,
			};
		}
		motion = drive(motion, pedals, { top: 42, feel: PLAIN }, STEP);
		at = at.add(wayOf(motion).mul(motion.speed * STEP));
		if (tick % 3 === 0 && rng.nextNumber() >= loss)
			post.push({ due: now + delay + rng.nextNumber() * jitter, sent: now, state: stateOf(at, motion, pedals) });
		for (const letter of post.filter(({ due }) => due <= now)) {
			if (ghost === undefined) ghost = new Ghost(letter.state, letter.sent, now);
			else ghost.push(letter.state, letter.sent, now);
			post.remove(post.indexOf(letter));
		}
		if (ghost === undefined || now < 1) continue;
		const pose = ghost.pose(now);
		const off = pose.at.sub(at).Magnitude;
		total += off;
		count += 1;
		worst = math.max(worst, off);
		// How far it moved on the screen, next to how far it should have.
		if (before !== undefined) jump = math.max(jump, pose.at.sub(before).Magnitude - math.abs(motion.speed) * STEP);
		before = pose.at;
	}
	return { off: total / count, worst, jump };
}

describe("A car on somebody else's screen", () => {
	it("is where it really is when the news is fresh", () => {
		const { off, jump } = seenLate(0, 0, 0);
		expect(off).toBeLessThan(0.3);
		expect(jump).toBeLessThan(0.3);
	});

	it("stays close and never jumps with late, uneven and lost news", () => {
		const { off, worst, jump } = seenLate(0.15, 0.06, 0.05);
		// Without the guess it would be 30 studs a second times 0.18 seconds behind.
		expect(off).toBeLessThan(2);
		expect(worst).toBeLessThan(9);
		expect(jump).toBeLessThan(0.9);
	});
});
