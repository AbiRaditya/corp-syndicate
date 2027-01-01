import { describe, expect, it } from "../framework";
import { bendAt, darkness, Line, LINE_SPEED, nextBridge, placeOf, planLine, underBridge } from "shared/train/line";
import { behindBy } from "shared/train/marks";
import { heeds, HEADROOM, isHit, ladderFor, OFF_TRAIN, padAt, PADS, stepTo, WAGONS } from "shared/train/wagons";
import { Spot } from "shared/world/districtLayout";

const LINE: Line = { startedAt: 100, things: planLine(7, 240) };

describe("What comes along the track", () => {
	it("is the same ride for the same seed, with time to breathe between two things", () => {
		expect(planLine(7, 240)).toEqual(LINE.things);
		for (const seed of [1, 2, 3, 4, 5]) {
			const big = planLine(seed, 240).filter(({ kind }) => kind !== "signal");
			expect(big[0].at / LINE_SPEED).toBeGreaterThan(10);
			expect(big.some(({ kind }) => kind === "tunnel")).toBe(true);
			for (let i = 1; i < big.size(); i++) {
				const pause = (big[i].at - big[i - 1].at - big[i - 1].long) / LINE_SPEED;
				expect(pause).toBeGreaterThan(7.9);
			}
		}
	});

	it("says when a bridge comes, and has it overhead at that very moment", () => {
		for (const z of [-80, 0, 70]) {
			let now = 101;
			const bridge = nextBridge(LINE, z, now, 60)!;
			expect(bridge.seconds).toBeGreaterThan(3);
			expect(underBridge(LINE, z, now)).toBe(undefined);
			now += bridge.seconds + 0.02;
			expect(underBridge(LINE, z, now)).toBe(bridge.which);
			expect(placeOf(LINE, LINE.things[bridge.which].at, now)).toBeCloseTo(z + 0.02 * LINE_SPEED, 3);
			expect(underBridge(LINE, z, now + 0.3)).toBe(undefined);
			// Somebody further back meets the same one later.
			expect(nextBridge(LINE, z + 62, 101, 60)!.seconds).toBeCloseTo(bridge.seconds + 1, 3);
		}
	});

	it("is dark in the middle of a tunnel and nowhere else", () => {
		const tunnel = LINE.things.find(({ kind }) => kind === "tunnel")!;
		const middle = LINE.startedAt + (tunnel.at + tunnel.long / 2) / LINE_SPEED;
		expect(darkness(LINE, 0, middle)).toBe(1);
		expect(darkness(LINE, 0, LINE.startedAt + 2)).toBe(0);
	});

	it("bends the track without ever moving it under the train", () => {
		for (let gone = 0; gone < 6000; gone += 250) {
			const here = bendAt(gone, 0);
			expect(math.abs(here.x) + math.abs(here.turn)).toBeLessThan(1e-6);
			// Gentle enough that a straight train still fits on it.
			expect(math.abs(bendAt(gone, 75).x)).toBeLessThan(3.2);
			const [a, b] = [bendAt(gone, 200), bendAt(gone, 201)];
			expect(b.x - a.x).toBeCloseTo(a.turn, 1);
		}
	});
});

describe("Low bridges", () => {
	it("hit whoever stands on a roof, and nobody who lies down or is between two wagons", () => {
		expect(isHit(3, false)).toBe(true);
		expect(isHit(3, true)).toBe(false);
		expect(isHit(-5, false)).toBe(false);
		expect(isHit(-1, false)).toBe(false);
		expect(HEADROOM).toBeGreaterThan(2.5);
	});

	it("are noticed by most people in time, and by fewer who are busy", () => {
		const count = (busy: boolean) => {
			let down = 0;
			for (let i = 0; i < 100; i++) if (heeds(0.3, busy, i / 100)) down += 1;
			return down;
		};
		expect(count(false)).toBe(90);
		expect(count(true)).toBe(50);
		expect(heeds(2, false, 0)).toBe(false);
	});
});

/** Walks somebody over the train with the legs they have on a server: a jump, gravity and a few studs a second. */
function walk(from: Spot, y: number, goal: Spot, speed = 16): { seconds: number; fell: boolean; jumps: number } {
	const [step, gravity, leaps] = [1 / 60, 196.2, 53.1];
	let [x, z, feet, up, jumps, before] = [from.x, from.z, y, 0, 0, y];
	const floorAt = (ax: number, az: number, below: number) => {
		let best = -math.huge;
		for (const pad of PADS) {
			const wide = pad.id === "tank" ? 2.7 : 5;
			if (az < pad.z0 - 0.8 || az > pad.z1 + 0.8 || math.abs(ax) > wide + 0.5) continue;
			if (pad.top <= below + 0.3) best = math.max(best, pad.top);
		}
		return best;
	};
	let lands: Spot | undefined;
	for (let t = 0; t < 30; t += step) {
		const { to: wants, jump } = stepTo({ x, z }, feet + 3, goal);
		// Falling fast, a step is deeper than a crate lid is thick.
		const floor = floorAt(x, z, math.max(feet, before));
		before = feet;
		const grounded = up <= 0 && feet <= floor + 0.05;
		if (grounded) {
			feet = floor;
			lands = jump ? wants : undefined;
			up = jump ? leaps : 0;
			if (jump) jumps += 1;
		} else up -= gravity * step;
		if (!grounded || jump) feet += up * step;
		if (feet + 3 < OFF_TRAIN) return { seconds: t, fell: true, jumps };
		const to = lands ?? wants;
		const [dx, dz] = [to.x - x, to.z - z];
		const far = math.sqrt(dx * dx + dz * dz);
		if (far < 0.5 && padAt(z) === padAt(goal.z)) return { seconds: t, fell: false, jumps };
		const by = math.min(far, speed * step);
		const [nx, nz] = far > 0.01 ? [x + (dx / far) * by, z + (dz / far) * by] : [x, z];
		// A crate in front of them is a wall until they are high enough.
		const blocked = PADS.some(({ z0, z1, top }) => nz > z0 - 0.9 && nz < z1 + 0.9 && feet < top - 0.3);
		if (!blocked) [x, z] = [nx, nz];
		else x = nx;
	}
	return { seconds: 30, fell: false, jumps };
}

describe("The way over the wagons", () => {
	it("leads from any wagon to any other, and nobody falls", () => {
		for (const from of PADS) {
			for (const to of PADS) {
				if (from === to) continue;
				for (const speed of [14, 16, 22]) {
					const start = { x: from.lane, z: (from.z0 + from.z1) / 2 };
					const goal = { x: to.lane, z: (to.z0 + to.z1) / 2 };
					const { fell, seconds } = walk(start, from.top, goal, speed);
					expect(fell ? `${from.id} to ${to.id} at ${speed}` : "").toBe("");
					expect(seconds).toBeLessThan(18);
				}
			}
		}
	});

	it("never sends anybody over the side", () => {
		for (const pad of PADS) {
			const { to } = stepTo({ x: 0, z: (pad.z0 + pad.z1) / 2 }, pad.top + 3, { x: 30, z: (pad.z0 + pad.z1) / 2 });
			expect(math.abs(to.x)).toBeLessThanOrEqual(pad.wide);
		}
	});

	it("has a ladder near wherever somebody falls", () => {
		for (let z = -95; z < 80; z += 3) {
			const { hang, top, height } = ladderFor(z);
			expect(math.abs(top.x)).toBeLessThan(5);
			expect(math.abs(hang.x)).toBeGreaterThan(5);
			expect(PADS[padAt(top.z)].top).toBe(height);
			expect(WAGONS.some(({ z0, z1 }) => top.z > z0 && top.z < z1)).toBe(true);
			expect(math.abs(top.z - z)).toBeLessThan(25);
		}
	});
});

describe("The wagon that is let go", () => {
	it("falls behind slowly at first, and then is gone", () => {
		expect(behindBy(-1)).toBe(0);
		expect(behindBy(1)).toBeLessThan(5);
		expect(behindBy(8)).toBeGreaterThan(180);
		for (let t = 0; t < 12; t += 0.5) expect(behindBy(t + 0.5)).toBeGreaterThan(behindBy(t));
	});
});
