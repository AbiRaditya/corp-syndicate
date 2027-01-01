import { describe, expect, it } from "../framework";
import { bellFor } from "shared/watch/alarm";
import { Conduct, countNear, slipOf, standsOut } from "shared/watch/conduct";
import { pick, SHRUGS } from "shared/watch/lines";
import { AlarmPoint } from "shared/watch/plan";
import { arcAt, FARTHEST_TOSS, flightSeconds, NEAREST_TOSS, within } from "shared/watch/toss";

const FINE: Conduct = {
	fights: false,
	carries: false,
	tosses: false,
	runs: false,
	offLimits: false,
	faced: false,
	among: 0,
};

describe("Work clothes", () => {
	it("make nobody look twice at somebody who walks about", () => {
		expect(slipOf(FINE)).toBe(undefined);
		expect(standsOut(FINE)).toBe(0);
	});

	it("do not help with what gives somebody away", () => {
		for (const slip of ["fights", "carries", "tosses", "runs", "offLimits", "faced"] as const) {
			expect(slipOf({ ...FINE, [slip]: true })).toBe(slip);
			expect(standsOut({ ...FINE, [slip]: true })).toBeGreaterThan(0.3);
		}
		expect(slipOf({ ...FINE, runs: true, fights: true })).toBe("fights");
	});

	it("help more in a crowd, but nobody carries a safe through it", () => {
		const faced = { ...FINE, faced: true };
		expect(standsOut({ ...faced, among: 3 })).toBeLessThan(standsOut(faced));
		const carries = { ...FINE, carries: true };
		expect(standsOut({ ...carries, among: 3 })).toBe(standsOut(carries));
	});

	it("only count people on the same floor as a crowd", () => {
		const me = { x: 0, y: 0, z: 0 };
		const others = [
			{ x: 3, y: 0, z: 3 },
			{ x: 3, y: 16, z: 3 },
			{ x: 30, y: 0, z: 3 },
		];
		expect(countNear(me, others)).toBe(1);
	});
});

describe("Raising the alarm", () => {
	const bell: AlarmPoint = { kind: "bell", x: 20, z: 0 };
	const far: AlarmPoint = { kind: "phone", x: 0, y: 16, z: -60 };
	const me = { x: 0, y: 0, z: 0 };

	it("is a shout while somebody can hear it", () => {
		expect(bellFor(me, [bell], [{ x: 30, y: 0, z: 0 }], false)).toBe(undefined);
	});

	it("is the nearest bell for somebody alone, and always for a clerk", () => {
		expect(bellFor(me, [far, bell], [{ x: 200, y: 0, z: 0 }], false)).toBe(bell);
		expect(bellFor(me, [far, bell], [{ x: 30, y: 0, z: 0 }], true)).toBe(bell);
		expect(bellFor(me, [], [], true)).toBe(undefined);
	});
});

describe("A toss", () => {
	const hand = new Vector3(0, 3, 0);
	it("lands where it was meant to, within reach", () => {
		expect(within(hand, new Vector3(0, 0, -20)).Z).toBeCloseTo(-20);
		expect(within(hand, new Vector3(0, 0, -200)).Z).toBeCloseTo(-FARTHEST_TOSS);
		expect(within(hand, new Vector3(0, 0, -1)).Z).toBeCloseTo(-NEAREST_TOSS);
	});

	it("flies in an arc from the hand to the floor", () => {
		const to = new Vector3(0, 0, -20);
		expect(arcAt(hand, to, 0).Y).toBeCloseTo(3);
		expect(arcAt(hand, to, 1).Y).toBeCloseTo(0);
		expect(arcAt(hand, to, 0.5).Y).toBeGreaterThan(4);
		expect(flightSeconds(hand, to)).toBeLessThan(0.6);
	});
});

describe("Lines", () => {
	it("do not come twice in a row, whatever is rolled", () => {
		let last: string | undefined;
		for (const roll of [0, 0.3, 0.5, 0.99, 0.99, 0, 0]) {
			const line = pick(SHRUGS, roll, last);
			expect(line === last).toBe(false);
			last = line;
		}
		expect(pick(["Only this"], 0.5, "Only this")).toBe("Only this");
	});
});
