import { describe, expect, it } from "../framework";
import {
	BodyState,
	FALL_SECONDS,
	fallReach,
	hasFallenOut,
	isTimeToSit,
	LEAST_FALL_SECONDS,
	nextState,
	reactionTo,
	SIT_UP_SECONDS,
} from "shared/combat/bodyRules";
import { WeaponId } from "shared/combat/weapons";
import { MOST_FALL_REACH, PICKUP_REACH } from "shared/config/balance";

const PLAIN = { contact: "hit", weapon: "bat", heavy: false, armored: false, right: true } as const;
const ALL: ReadonlyArray<WeaponId> = [
	"fists",
	"knuckles",
	"bat",
	"crowbar",
	"revolver",
	"pistol",
	"sawnoff",
	"shotgun",
];

describe("Somebody who falls out of the world", () => {
	it("is caught far below every floor, and nobody on a stair or in a pit is", () => {
		for (const height of [40, 3, 0, -5, -12]) expect(hasFallenOut(height)).toBe(false);
		for (const height of [-31, -200, -499]) expect(hasFallenOut(height)).toBe(true);
	});
});

describe("A body that is hit", () => {
	it("gives way a little to a light hit, on the side it came from", () => {
		for (const weapon of ALL) {
			const { joints, seconds, state } = reactionTo({ ...PLAIN, weapon });
			expect([state, joints.includes("RightShoulder"), joints.includes("LeftShoulder")]).toEqual([
				"reactive",
				true,
				false,
			]);
			expect(seconds >= 0.1 && seconds <= 0.2).toBe(true);
		}
		expect(reactionTo({ ...PLAIN, right: false }).joints.includes("LeftShoulder")).toBe(true);
	});

	it("gives way from the hips up to a heavy one or a broken guard, never for long", () => {
		for (const hit of [
			{ ...PLAIN, heavy: true },
			{ ...PLAIN, contact: "broken" as const },
		]) {
			const { seconds, state, joints } = reactionTo(hit);
			expect(state).toBe("powered");
			expect(joints.includes("Waist")).toBe(true);
			expect(seconds >= 0.25 && seconds <= 0.45).toBe(true);
		}
	});

	it("braces the arms on a block, and barely moves behind a vest", () => {
		const block = reactionTo({ ...PLAIN, contact: "blocked" });
		expect(block.joints.includes("Waist")).toBe(false);
		expect(reactionTo({ ...PLAIN, contact: "parried", heavy: true })).toEqual(block);
		const vest = reactionTo({ ...PLAIN, heavy: true, armored: true });
		expect(vest.push).toBeLessThan(reactionTo(PLAIN).push);
		expect(vest.joints).toEqual(["Waist"]);
	});
});

describe("A fall", () => {
	it("goes before every other movement, and only ends by getting up or being lifted", () => {
		const states: ReadonlyArray<BodyState> = ["animated", "reactive", "powered", "passive"];
		for (const state of states) expect(nextState(state, "zero")).toBe("passive");
		for (const event of ["reactive", "powered", "over"] as const) {
			expect(nextState("passive", event)).toBe("passive");
			expect(nextState("seated", event)).toBe("seated");
		}
		expect(nextState("passive", "settled")).toBe("seated");
		expect(nextState("seated", "zero")).toBe("seated");
		for (const event of ["up", "lifted"] as const) {
			expect(nextState("passive", event)).toBe("animated");
			expect(nextState("seated", event)).toBe("animated");
		}
		// A reaction that ends late changes nothing for somebody who is back on their feet.
		expect(nextState("animated", "settled")).toBe("animated");
	});

	it("is over within two seconds, and never at once", () => {
		expect(isTimeToSit(0.5, true)).toBe(false);
		expect(isTimeToSit(LEAST_FALL_SECONDS, true)).toBe(true);
		expect(isTimeToSit(LEAST_FALL_SECONDS, false)).toBe(false);
		expect(isTimeToSit(FALL_SECONDS, false)).toBe(true);
		expect(LEAST_FALL_SECONDS >= 0.8 && FALL_SECONDS <= 1.5).toBe(true);
		expect(FALL_SECONDS + SIT_UP_SECONDS).toBeLessThan(2.1);
	});

	it("carries nobody further than a couple of reaches away", () => {
		for (const weapon of ALL) {
			expect(fallReach(weapon, true)).toBeGreaterThan(fallReach(weapon, false) - 0.01);
			expect(fallReach(weapon, true)).toBeLessThanOrEqual(MOST_FALL_REACH);
		}
		expect(MOST_FALL_REACH).toBeLessThanOrEqual(PICKUP_REACH * 2);
	});
});
