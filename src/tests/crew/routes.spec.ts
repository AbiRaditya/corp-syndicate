import { describe, expect, it } from "../framework";
import { exposureOf, lengthOf, sheltered } from "shared/crew/routes";
import { Threat } from "shared/crew/tasks";

const sentry: Threat = { id: "sentry", at: { x: 20, z: 6 } };
const walk = (points: ReadonlyArray<readonly [number, number]>) => points.map(([x, z]) => ({ x, z }));
const STRAIGHT = walk([
	[0, 0],
	[10, 0],
	[20, 0],
	[30, 0],
	[40, 0],
]);
/** Round behind a wall that runs along z = -15. */
const ROUND = walk([
	[0, 0],
	[5, -18],
	[20, -20],
	[35, -18],
	[40, 0],
]);
const sees = (_: Threat, step: { z: number }) => step.z > -15;

describe("A careful way round", () => {
	it("prefers the wall over walking past a sentry", () => {
		expect(exposureOf(STRAIGHT, [sentry], sees)).toBeGreaterThan(exposureOf(ROUND, [sentry], sees));
		expect(sheltered([STRAIGHT, ROUND], [sentry], sees)).toBe(1);
	});

	it("goes straight there when nobody is looking", () => {
		expect(sheltered([STRAIGHT, ROUND], [], sees)).toBe(0);
	});

	it("never takes a way that is far too long", () => {
		const forever = walk([
			[0, 0],
			[0, -60],
			[40, -60],
			[40, 0],
		]);
		expect(lengthOf(forever)).toBeCloseTo(160, 5);
		expect(sheltered([STRAIGHT, forever], [sentry], sees)).toBe(0);
	});
});
