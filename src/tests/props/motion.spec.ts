import { describe, expect, it } from "../framework";
import { WALK_SPEED } from "shared/config/balance";
import { flightOf, flyingAt, handGoesTo, isInReach, meantFor, pastNobody } from "shared/props/choose";
import { HELD, HELD_IDS } from "shared/props/held";
import { BIG, BigId, TOUCHES } from "shared/props/kinds";
import {
	barrelAt,
	bobAt,
	frameAt,
	Moving,
	ROLL_FAR,
	rolled,
	rollSeconds,
	secondsOf,
	slammed,
	SWING_SECONDS,
	swung,
	tipped,
	zoneOf,
} from "shared/props/motion";

const AWAY = new Vector3(0, 0, -1);
const REACTS = 0.3;

function going(id: BigId, more: Partial<Moving> = {}): Moving {
	return { id, from: new CFrame(10, 0, 20), way: AWAY, far: 0, ...more };
}

describe("What is set off", () => {
	it("leaves enough time to walk out of its way", () => {
		for (const id of ["table", "stack", "shelf"] as const) {
			const { at, half, from, to } = zoneOf(id)!;
			const sideways = half / WALK_SPEED;
			const ahead = (to - from) / WALK_SPEED;
			// A table only reaches whoever stands right behind it, and one step back is enough.
			const need = math.min(sideways, ahead) + (id === "table" ? 0 : REACTS);
			if (at < need) throw `${id} needs ${need} seconds and gives ${at}`;
		}
		const across = (BIG.barrel.size[1] / 2 + 0.9) / WALK_SPEED;
		expect(BIG.barrel.warns + rollSeconds(3) > across + REACTS).toBe(true);
	});

	it("rolls fast, slows down and stops", () => {
		expect(rolled(0)).toBe(0);
		expect(rolled(1) > 15).toBe(true);
		for (const far of [3, 12, 30, ROLL_FAR]) expect(rolled(rollSeconds(far))).toBeCloseTo(far, 3);
		expect(rolled(60)).toBe(ROLL_FAR);
		expect(rolled(60, 8)).toBe(8);
	});

	it("goes down stairs with the floor under it", () => {
		const floors = [16, 16, 15, 14, 14, 13, 12];
		const moving = going("barrel", { far: 6, floors });
		const { warns, size } = BIG.barrel;
		for (const far of [0, 2, 5]) {
			const at = barrelAt(moving, warns + rollSeconds(far));
			expect(at.Y).toBeCloseTo(floors[far] + size[0] / 2, 2);
			expect(at.Z).toBeCloseTo(20 - far, 2);
		}
	});

	it("begins where it stood and never jumps", () => {
		for (const [id, { act, warns }] of pairs(BIG)) {
			if (act === "none" || act === "dark" || act === "blow" || act === "spray") continue;
			const moving = going(id, { far: act === "roll" ? 20 : 0, hangs: 12 });
			expect(frameAt(moving, 0).Position.sub(moving.from.Position).Magnitude < 0.05).toBe(true);
			const top = new Vector3(0, act === "swing" ? -12 : 3, 0);
			let before = frameAt(moving, 0).mul(top);
			for (let t = 0; t < secondsOf(id, 20); t += 1 / 60) {
				const at = frameAt(moving, t).mul(top);
				const speed = at.sub(before).Magnitude * 60;
				if (speed > 75) throw `${id} jumps at ${t} of ${warns}: ${speed} studs a second`;
				before = at;
			}
		}
	});

	it("falls away from whoever pushed it, flat on the floor", () => {
		for (const id of ["stack", "shelf", "table"] as const) {
			const moving = going(id);
			const top = frameAt(moving, secondsOf(id)).mul(new Vector3(0, BIG[id].size[1], -BIG[id].size[2] / 2));
			if (top.Z > 20 - BIG[id].size[2] / 2) throw `${id} falls the wrong way: ${top}`;
			expect(math.abs(top.Y) < 0.6).toBe(true);
		}
		expect(tipped(0.2, 0.85) < 10).toBe(true);
	});

	it("swings out, back and out again, always less", () => {
		const moving = going("hanging", { hangs: 12 });
		let most = math.huge;
		let [peak, sign] = [0, 1];
		for (let t = 0.01; t < SWING_SECONDS; t += 0.02) {
			const angle = swung(t, 12);
			if (angle * sign < 0) {
				if (peak > most) throw "it swings wider and wider";
				most = peak;
				peak = 0;
				sign = -sign;
			}
			peak = math.max(peak, math.abs(angle));
		}
		expect(most < 46).toBe(true);
		expect(math.abs(swung(SWING_SECONDS, 12)) < 0.01).toBe(true);
		const lowest = bobAt(moving, 0);
		expect(lowest.Y).toBeCloseTo(-12, 3);
		expect(slammed(0.13)).toBeCloseTo(104, 0);
		expect(math.abs(slammed(9))).toBe(0);
	});
});

describe("A hand", () => {
	const chair = (x: number, z: number) => ({ at: new Vector3(x, 0, z), size: [2, 4, 2] as const });

	it("goes to what is near, and rather to what is ahead", () => {
		const feet = Vector3.zero;
		expect(handGoesTo(feet, AWAY, [chair(0, -3), chair(0, 2.6)])).toBe(0);
		expect(handGoesTo(feet, AWAY, [chair(0, -4.2), chair(1.2, 1)])).toBe(1);
		expect(handGoesTo(feet, AWAY, [chair(0, -9)])).toBe(-1);
		expect(handGoesTo(feet, AWAY, [])).toBe(-1);
	});

	it("does not reach through a floor", () => {
		expect(isInReach(Vector3.zero, { at: new Vector3(0, 16, -1), size: [2, 4, 2] })).toBe(false);
		expect(TOUCHES < 4).toBe(true);
	});
});

describe("A throw", () => {
	it("is for whoever is ahead and not too far, never for somebody behind", () => {
		const at = (x: number, z: number) => new Vector3(x, 3, z);
		expect(meantFor(Vector3.zero, AWAY, 26, [at(0, 8), at(2, -12)])).toBe(1);
		expect(meantFor(Vector3.zero, AWAY, 26, [at(0, -27)])).toBe(-1);
		expect(meantFor(Vector3.zero, AWAY, 26, [at(7, -9), at(0, -12)])).toBe(1);
		expect(meantFor(Vector3.zero, Vector3.zero, 26, [at(0, -5)])).toBe(-1);
	});

	it("flies in one arc, and goes on falling behind its goal", () => {
		const [from, to] = [new Vector3(0, 5, 0), new Vector3(0, 3, -20)];
		expect(flyingAt(from, to, 0).sub(from).Magnitude < 1e-3).toBe(true);
		expect(flyingAt(from, to, 1).sub(to).Magnitude < 1e-3).toBe(true);
		expect(flyingAt(from, to, 0.4).Y > 5).toBe(true);
		expect(flyingAt(from, to, 1.4).Y < -2).toBe(true);
		expect(flyingAt(from, to, 1.4).Z < -25).toBe(true);
	});

	it("is never faster or farther than the thing allows", () => {
		for (const id of HELD_IDS) {
			const { far, speed } = HELD[id].thrown;
			const from = new Vector3(0, 5, 0);
			const goal = pastNobody(from, AWAY, id, 0);
			expect(goal.sub(new Vector3(0, 0, 0)).Magnitude <= far).toBe(true);
			expect(goal.Y).toBe(0);
			const seconds = flightOf(from, new Vector3(0, 5, -far), id);
			expect(far / seconds <= speed + 1e-6).toBe(true);
			// Time to see it and to raise a guard, from as far as it can be thrown.
			if (seconds < 0.5) throw `${id} is there after ${seconds} seconds`;
		}
	});
});
