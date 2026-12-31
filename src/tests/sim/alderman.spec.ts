import { describe, expect, it } from "../framework";
import { ALDERMAN, drive, Feel, Motion, Pedals, PLAIN, springs, STANDING_CAR, turnRate } from "shared/sim/carMotion";
import { blend, Gearbox, IDLE_REVS, IDLING, LOOPS, runGearbox } from "shared/sim/gearbox";

const STEP = 1 / 60;
const TOP = 38;
const GAS: Pedals = { steer: 0, gas: true, brake: false, hand: false };
const NOTHING: Pedals = { ...GAS, gas: false };
const STANDING: Motion = { ...STANDING_CAR, yaw: 0 };

function go(feel: Feel | undefined, pedals: Pedals, seconds: number, from = STANDING): Motion {
	let motion = from;
	for (let t = 0; t < seconds; t += STEP) motion = drive(motion, pedals, { top: TOP, feel }, STEP);
	return motion;
}

describe("The Alderman", () => {
	it("leaves every other vehicle exactly as it was", () => {
		for (const pedals of [GAS, NOTHING, { ...GAS, steer: 1 }, { ...GAS, steer: 1, hand: true }]) {
			const start = { ...STANDING, speed: 24 };
			expect(go(undefined, pedals, 1.5, start)).toEqual(go(PLAIN, pedals, 1.5, start));
		}
		expect([PLAIN.speedsUp, PLAIN.brakes, PLAIN.rollsOut, PLAIN.tightest, PLAIN.widens]).toEqual([
			26, 46, 9, 7, 0.012,
		]);
		expect([PLAIN.springs, PLAIN.damps, PLAIN.wheelTurns, PLAIN.wheelReturns]).toEqual([190, 13, 7, 11]);
	});

	it("is just as fast in the end, and takes longer to get there and to stop", () => {
		expect(go(ALDERMAN, GAS, 6).speed).toBe(TOP);
		expect(go(ALDERMAN, GAS, 1).speed).toBeLessThan(go(PLAIN, GAS, 1).speed);
		const fast = { ...STANDING, speed: TOP };
		const brake = { ...NOTHING, brake: true };
		expect(go(ALDERMAN, brake, 0.5, fast).speed).toBeGreaterThan(go(PLAIN, brake, 0.5, fast).speed);
		expect(go(ALDERMAN, brake, 1.2, fast).speed).toBe(0);
	});

	it("needs a little more room to turn, but never more than a fifth", () => {
		for (const speed of [4, 12, 24, TOP]) {
			expect(turnRate(speed, ALDERMAN)).toBeLessThan(turnRate(speed));
			expect(turnRate(speed, ALDERMAN)).toBeGreaterThan(turnRate(speed) * 0.8);
		}
	});

	it("sways after a landing, and is still again within two seconds", () => {
		let body = springs({ sag: 0, pace: 0 }, 8, STEP, ALDERMAN);
		let deepest = 0;
		for (let t = 0; t < 2; t += STEP) {
			body = springs(body, 0, STEP, ALDERMAN);
			deepest = math.max(deepest, body.sag);
		}
		expect(deepest).toBeGreaterThan(0.35);
		expect(math.abs(body.sag)).toBeLessThan(0.02);
	});
});

describe("The gearbox", () => {
	const run = (box: Gearbox, share: (t: number) => number, gas: boolean, seconds: number) => {
		const gears = [box.gear];
		let least = box.revs;
		let most = box.revs;
		let now = box;
		for (let t = 0; t < seconds; t += STEP) {
			now = runGearbox(now, share(t), gas, STEP);
			if (now.gear !== gears[gears.size() - 1]) gears.push(now.gear);
			least = math.min(least, now.revs);
			most = math.max(most, now.revs);
		}
		return { now, gears, least, most };
	};

	it("goes up through four gears and back down again, one at a time", () => {
		const up = run(IDLING, (t) => t / 4, true, 4);
		expect(up.gears).toEqual([1, 2, 3, 4]);
		expect(up.most).toBeLessThan(4200);
		const down = run(up.now, (t) => math.max(0, 1 - t / 4), false, 4.5);
		expect(down.gears).toEqual([4, 3, 2, 1]);
		expect(down.now.revs).toBe(IDLE_REVS);
		expect(down.least).toBe(IDLE_REVS);
	});

	it("never flickers when the speed hangs around a change", () => {
		for (let middle = 0.05; middle < 1; middle += 0.01) {
			const settled = run(IDLING, (t) => middle * math.min(1, t), true, 3).now;
			const wobble = run(settled, (t) => middle + math.sin(t * 9) * 0.03, true, 6);
			expect(wobble.gears.size()).toBeLessThanOrEqual(2);
		}
	});

	it("backs up in one gear, and always has a sound", () => {
		expect(run(IDLING, (t) => -t / 8, true, 3).gears).toEqual([1]);
		for (let revs = 400; revs < 4800; revs += 50) {
			const shares = blend(revs);
			expect(shares.size()).toBe(LOOPS.size());
			let sum = 0;
			for (const share of shares) sum += share;
			expect(math.abs(sum - 1)).toBeLessThan(1e-6);
			expect(shares.filter((share) => share > 0).size()).toBeLessThanOrEqual(2);
		}
	});
});
