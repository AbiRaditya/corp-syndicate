import { describe, expect, it } from "../framework";
import { Attention, CURIOUS_AT, Hint, SEARCHING_AT } from "shared/watch/attention";

const HERE = { x: 4, y: 0, z: -8 };
const DT = 0.15;
const seen = (rate: number): Hint => ({ adds: rate * DT, at: HERE, cause: "seen", sure: true });
const heard = (adds: number): Hint => ({ adds, at: HERE, cause: "toss", sure: false });

function pass(mind: Attention, seconds: number, hint?: Hint): void {
	for (let gone = 0; gone < seconds; gone += DT) mind.step(DT, hint !== undefined ? [hint] : []);
}

describe("Attention", () => {
	it("goes from calm to curious, searching and alarmed, one after the other", () => {
		const mind = new Attention();
		const order = new Array<string>();
		for (let i = 0; i < 40; i++) if (mind.step(DT, [seen(0.5)])) order.push(mind.alert);
		expect(order.join(" ")).toBe("curious searching alarmed");
		expect(mind.about).toBe(HERE);
		expect(mind.cause).toBe("seen");
	});

	it("drains again after a glimpse", () => {
		const mind = new Attention();
		mind.step(DT, [heard(0.25)]);
		expect(mind.alert).toBe("calm");
		pass(mind, 0.6);
		expect(mind.level).toBeCloseTo(0.25);
		pass(mind, 3);
		expect(mind.level).toBe(0);
	});

	it("never makes somebody sure by ear alone", () => {
		const mind = new Attention();
		for (let i = 0; i < 20; i++) mind.step(DT, [heard(0.5)]);
		expect(mind.alert).toBe("searching");
		mind.step(DT, [{ ...heard(1), cause: "shot", sure: true }]);
		expect(mind.alert).toBe("alarmed");
	});

	it("is not let go of before they have had a look", () => {
		const mind = new Attention();
		mind.step(DT, [heard(0.5)]);
		pass(mind, 20);
		expect(mind.alert).toBe("curious");
		expect(mind.level).toBeCloseTo(CURIOUS_AT);
		mind.step(DT, [heard(0.5)]);
		expect(mind.alert).toBe("searching");
		pass(mind, 20);
		expect(mind.level).toBeCloseTo(SEARCHING_AT);
		mind.giveUp();
		expect(mind.alert).toBe("calm");
		expect(mind.level).toBe(0);
	});

	it("is keener after a search, and never quite as calm as before", () => {
		const [fresh, wary] = [new Attention(), new Attention()];
		for (let i = 0; i < 2; i++) wary.step(DT, [heard(0.5)]);
		wary.giveUp();
		for (const mind of [fresh, wary]) mind.step(DT, [heard(0.2)]);
		expect(wary.level).toBeGreaterThan(fresh.level);
		pass(wary, 600);
		expect(wary.wary).toBeGreaterThan(0.2);
		expect(fresh.wary).toBe(0);
	});

	it("stays alarmed", () => {
		const mind = new Attention();
		mind.step(DT, [{ ...heard(1), sure: true }]);
		mind.giveUp();
		pass(mind, 30);
		expect(mind.alert).toBe("alarmed");
	});
});
