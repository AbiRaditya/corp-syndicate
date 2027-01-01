import { describe, expect, it } from "../framework";
import {
	DARK_SIGHT,
	Eyes,
	hearing,
	mightSee,
	NOISES,
	RAIN_SIGHT,
	RAIN_SOUND,
	seeing,
	SIGHT,
	Sighted,
} from "shared/watch/senses";

const AHEAD: Eyes = { at: { x: 0, y: 0, z: 0 }, facing: { x: 0, z: -1 }, searching: false };
const at = (x: number, y: number, z: number, more: Partial<Sighted> = {}): Sighted => ({
	at: { x, y, z },
	dark: false,
	still: false,
	...more,
});
const seconds = (eyes: Eyes, target: Sighted, shown = 1) => 1 / seeing(eyes, target, shown);

describe("What somebody on watch sees", () => {
	it("is a cone in front of them, and nothing behind them", () => {
		expect(mightSee(AHEAD, at(0, 0, -30))).toBe(true);
		expect(mightSee(AHEAD, at(20, 0, -20))).toBe(true);
		expect(mightSee(AHEAD, at(30, 0, -10))).toBe(false);
		expect(mightSee(AHEAD, at(0, 0, 3))).toBe(false);
		expect(mightSee(AHEAD, at(0, 0, -SIGHT - 1))).toBe(false);
	});

	it("has a narrow strip at the sides, only very near", () => {
		expect(mightSee(AHEAD, at(5, 0, 0))).toBe(true);
		expect(mightSee(AHEAD, at(10, 0, 0))).toBe(false);
	});

	it("takes longer the farther away it is, and leaves time to step back", () => {
		const [near, middle, far] = [-5, -20, -40].map((z) => seconds(AHEAD, at(0, 0, z)));
		expect(near < middle && middle < far).toBe(true);
		expect(near).toBeGreaterThan(0.9);
		// A third of it is when they turn round.
		expect(middle / 3).toBeGreaterThan(0.9);
		expect(far).toBeLessThan(7);
	});

	it("takes longer in the dark, behind something and when nothing moves", () => {
		const plain = seconds(AHEAD, at(0, 0, -12));
		expect(seconds(AHEAD, at(0, 0, -12, { dark: true }))).toBeGreaterThan(plain * 1.8);
		expect(seconds(AHEAD, at(0, 0, -12), 0.5)).toBeGreaterThan(plain * 1.8);
		expect(seconds(AHEAD, at(0, 0, -12, { still: true }))).toBeGreaterThan(plain);
		expect(seeing(AHEAD, at(0, 0, -12), 0.2)).toBe(0);
		expect(mightSee(AHEAD, at(0, 0, -DARK_SIGHT - 1, { dark: true }))).toBe(false);
	});

	it("works from a catwalk, except straight down", () => {
		const above: Eyes = { ...AHEAD, at: { x: 0, y: 16, z: 0 } };
		expect(mightSee(above, at(0, 0, -25))).toBe(true);
		expect(mightSee(above, at(0, 0, -12))).toBe(false);
		expect(mightSee({ ...above, searching: true }, at(0, 0, -12))).toBe(true);
		// And from below just the same.
		expect(mightSee(AHEAD, at(0, 16, -25))).toBe(true);
		expect(mightSee(AHEAD, at(0, 16, -12))).toBe(false);
	});
});

describe("Rain", () => {
	it("hides what is far away, and nothing that is near", () => {
		const eyes: Eyes = { at: { x: 0, y: 0, z: 0 }, facing: { x: 0, z: 1 }, searching: false };
		const target = (z: number): Sighted => ({ at: { x: 0, y: 0, z }, dark: false, still: false });
		const wet = { ...eyes, clear: RAIN_SIGHT };
		expect(mightSee(eyes, target(SIGHT - 2))).toBe(true);
		expect(mightSee(wet, target(SIGHT - 2))).toBe(false);
		expect(seeing(wet, target(10), 1)).toBe(seeing(eyes, target(10), 1));
	});

	it("drowns steps and doors, but a shot is still a shot", () => {
		const ears = { x: 0, y: 0, z: 0 };
		const from = (z: number) => ({ x: 0, y: 0, z });
		const far = NOISES.door.reach * 0.8;
		expect(hearing("door", ears, from(far), false)).toBeGreaterThan(0);
		expect(hearing("door", ears, from(far), false, RAIN_SOUND)).toBe(0);
		expect(hearing("shot", ears, from(SIGHT), false, RAIN_SOUND)).toBeGreaterThan(0);
	});
});

describe("What somebody on watch hears", () => {
	const ears = { x: 0, y: 0, z: 0 };
	const from = (gap: number, y = 0) => ({ x: gap, y, z: 0 });

	it("is a run from afar and a walk only from right behind", () => {
		expect(hearing("run", ears, from(20), false)).toBeGreaterThan(0);
		expect(hearing("run", ears, from(NOISES.run.reach + 1), false)).toBe(0);
		expect(hearing("steps", ears, from(7), false)).toBe(0);
		// Long enough to walk up to somebody and do something about them.
		expect(1 / 3 / hearing("steps", ears, from(3), false)).toBeGreaterThan(1.2);
	});

	it("is less through a wall and from another floor", () => {
		expect(hearing("run", ears, from(20), true)).toBe(0);
		expect(hearing("run", ears, from(12, 16), false)).toBeLessThan(hearing("run", ears, from(20), false));
	});

	it("always turns heads for something tossed, as far as it can be heard", () => {
		expect(hearing("toss", ears, from(NOISES.toss.reach - 0.1), false)).toBeGreaterThan(1 / 3);
		expect(hearing("toss", ears, from(2), false)).toBeLessThan(2 / 3);
	});

	it("leaves no doubt about a shot", () => {
		expect(NOISES.shot.sure).toBe(true);
	});
});
