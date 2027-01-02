import { describe, expect, it } from "../framework";
import { stepsAround, wayBy } from "shared/world/stepOff";

const GOAL = new Vector3(40, 0, 0);
const START = new Vector3(0, 22, 0);
const LEFT = new Vector3(0, 19, 3);
const RIGHT = new Vector3(0, 19, -3);

describe("somebody who stands where no way begins", () => {
	it("steps onto the first spot that has a way, and goes on from there", () => {
		const finds = (from: Vector3, to: Vector3) => (from === RIGHT ? [from, to] : undefined);
		const way = wayBy(START, GOAL, [LEFT, RIGHT], finds);
		expect(way).toEqual([START, RIGHT, RIGHT, GOAL]);
	});

	it("is not sent aside when it is the goal that nobody can get to", () => {
		let asked = 0;
		const finds = (from: Vector3, to: Vector3) => {
			asked += 1;
			return to === GOAL ? undefined : [from, to];
		};
		expect(wayBy(START, GOAL, [LEFT, RIGHT], finds)).toBe(undefined);
		expect(asked).toBe(1);
	});

	it("gives up after a few spots", () => {
		let asked = 0;
		const finds = () => {
			asked += 1;
			return undefined;
		};
		const many = new Array<Vector3>();
		for (let i = 0; i < 16; i++) many.push(LEFT);
		expect(wayBy(START, GOAL, many, finds)).toBe(undefined);
		expect(asked).toBe(5);
	});

	it("tries the near spots towards the goal first, all the way round, and far enough to count as a step", () => {
		const spots = stepsAround(START, GOAL);
		expect(spots.size()).toBe(16);
		expect(math.abs(spots[0].X - 3) < 0.01 && math.abs(spots[0].Z) < 0.01).toBe(true);
		for (const spot of spots) expect(spot.sub(START).Magnitude > 2.5 && spot.Y === START.Y).toBe(true);
		for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) expect(spots[i].sub(spots[j]).Magnitude > 1).toBe(true);
	});
});
