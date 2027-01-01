import { describe, expect, it } from "../framework";
import { swing } from "shared/ui/spring";

function settle(dt: number): { most: number; steps: number; at: number } {
	const spring = { at: 0, speed: 0 };
	let most = 0;
	let steps = 0;
	while (swing(spring, 1, dt) && steps < 2000) {
		most = math.max(most, spring.at);
		steps++;
	}
	return { most, steps, at: spring.at };
}

describe("the pointer's spring", () => {
	it("swings a little past, and comes to rest exactly", () => {
		const { at, most } = settle(1 / 60);
		expect(most > 1.01 && most < 1.25).toBe(true);
		expect(at).toBe(1);
	});

	it("rests within a second, also when frames are slow", () => {
		expect(settle(1 / 60).steps / 60 < 1.2).toBe(true);
		const slow = settle(0.2);
		expect(slow.at).toBe(1);
		expect(slow.most < 1.3).toBe(true);
	});

	it("does nothing once it rests", () => {
		expect(swing({ at: 0.5, speed: 0 }, 0.5, 1 / 60)).toBe(false);
	});
});
