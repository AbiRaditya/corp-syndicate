import { describe, expect, it } from "../framework";
import { follow, hookOf, TOW_LENGTH } from "shared/jobs/towing";
import { BANK, BANK_SLOPES, LOT, SCRAP, TOWYARD } from "shared/places/towyard";
import {
	AIR_GRAVITY,
	bump,
	drive,
	flightPitch,
	headingOf,
	landing,
	LAUNCH_SPEED,
	Motion,
	Pedals,
	SLIDE_SPEED,
	springs,
	STANDING_CAR,
	Tune,
	turnRate,
} from "shared/sim/carMotion";
import { crossesBox } from "shared/sim/sight";
import { Spot } from "shared/world/districtLayout";

/** How high the flat cars behind the bank are. */
const SCRAP_TOP = TOWYARD.solids.find(({ name }) => name === "ScrapLine")!.y1;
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

	it("keeps most of its speed through a short slide", () => {
		const slid = hold(at(34), { ...HANDS_OFF, steer: 1, hand: true }, 0.45);
		const out = hold(slid, GAS, 0.4);
		expect(out.speed).toBeGreaterThan(34 * 0.65);
		expect(math.abs(out.slide)).toBeLessThan(math.abs(slid.slide) * 0.15);
		// Straight ahead the handbrake still stops it.
		expect(hold(at(34), { ...HANDS_OFF, hand: true }, 1).speed).toBeLessThan(16);
	});

	it("scrapes along a wall at an angle, and only stops head-on", () => {
		const { motion, impact } = bump(at(30), 22, 0.7);
		expect(motion.speed).toBeGreaterThan(20);
		expect(motion.yaw).toBeGreaterThan(0.03);
		expect(motion.yaw).toBeLessThan(0.06);
		expect(impact).toBeCloseTo(8, 5);
		const head = bump(at(30), 0, 0);
		expect(head.motion.speed).toBeLessThan(0);
		expect(head.motion.speed).toBeGreaterThan(-6);
		// Nothing in the way, nothing changes. Leaning on a wall it creeps, without a bump every step.
		expect(bump(at(30), 30, 0).impact).toBe(0);
		const leans = bump(at(6.4), 0, 0);
		expect(leans.motion.speed).toBe(6);
		expect(leans.impact).toBe(0);
	});

	it("knows what stands between the camera and the car", () => {
		const half = new Vector3(2, 1, 1);
		const [eye, car] = [new Vector3(0, 0, 9), new Vector3(0, 0, -9)];
		expect(crossesBox(half, eye, car)).toBe(true);
		expect(crossesBox(half, eye.add(new Vector3(3, 0, 0)), car.add(new Vector3(3, 0, 0)))).toBe(false);
		// Behind the camera, or past the car, it hides nothing.
		expect(crossesBox(half, eye, new Vector3(0, 0, 4))).toBe(false);
		expect(crossesBox(half, new Vector3(6, 0, 0), new Vector3(0, 6, 0))).toBe(false);
	});

	it("sinks in when it lands, comes back up once and is still", () => {
		expect(landing(4)).toBe(0);
		let body = springs({ sag: 0, pace: 0 }, landing(45), 1 / 60);
		let [deepest, highest] = [0, 0];
		for (let i = 0; i < 60; i++) {
			body = springs(body, 0, 1 / 60);
			deepest = math.max(deepest, body.sag);
			highest = math.min(highest, body.sag);
		}
		expect(deepest).toBeGreaterThan(0.4);
		expect(highest).toBeLessThan(0);
		expect(highest).toBeGreaterThan(-0.3);
		expect(math.abs(body.sag)).toBeLessThan(0.02);
	});

	it("reaches the speed for the jump well before the bank ends", () => {
		let motion = at(0);
		let far = 0;
		while (motion.speed < LAUNCH_SPEED) {
			motion = drive(motion, GAS, { top: TOP }, 1 / 60);
			far += motion.speed / 60;
		}
		// From the corner of South Street, where nobody has to turn any more.
		expect(far).toBeLessThan(LOT.z1 - BANK.from);
	});
});

describe("The dirt bank", () => {
	it("curves the bank up to the lip, a little steeper every time", () => {
		let [run, rise, steep] = [0, 0, 0];
		for (const each of BANK_SLOPES) {
			expect(each.rise / each.run).toBeGreaterThan(steep);
			steep = each.rise / each.run;
			run += each.run;
			rise += each.rise;
		}
		expect(run).toBeCloseTo(BANK.from - BANK.lip, 5);
		expect(rise).toBeCloseTo(BANK.height, 5);
	});

	it("lets a quick car fly over the scrap, in an arc", () => {
		const last = BANK_SLOPES[BANK_SLOPES.size() - 1];
		for (const speed of [LAUNCH_SPEED, TOP]) {
			let rising = (speed * last.rise) / last.run;
			let [z, y, seconds, top] = [BANK.lip as number, BANK.height as number, 0, 0];
			const first = flightPitch(rising, speed);
			while (y > 0) {
				z -= speed / 240;
				rising -= AIR_GRAVITY / 240;
				y += rising / 240;
				seconds += 1 / 240;
				top = math.max(top, y);
				if (z > SCRAP.z0) expect(y).toBeGreaterThan(SCRAP_TOP);
			}
			// Past the scrap, with room to brake for the corner, and long enough to be seen.
			expect(z).toBeLessThan(SCRAP.z0);
			expect(z).toBeGreaterThan(LOT.z0 + 80);
			expect(seconds).toBeGreaterThan(0.7);
			expect(seconds).toBeLessThan(1);
			expect(top).toBeGreaterThan(BANK.height + 1.5);
			// Nose up as it leaves, and down as it lands.
			expect(first).toBeGreaterThan(0.3);
			expect(flightPitch(rising, speed)).toBeLessThan(-0.2);
		}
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
