import { describe, expect, it } from "../framework";
import { ActionTimers } from "shared/combat/actionTimers";

describe("Timed actions", () => {
	const seconds = () => 2;

	it("takes the whole time, uninterrupted", () => {
		const timers = new ActionTimers();
		timers.hold("g", "recover:7", 0);
		timers.hold("g", "recover:7", 1);
		expect(timers.finished(1.9, seconds).size()).toBe(0);
		timers.stop("g");
		timers.hold("g", "recover:7", 2);
		expect(timers.finished(3.9, seconds).size()).toBe(0);
		expect(timers.finished(4, seconds)).toEqual([["g", "recover:7"]]);
		expect(timers.finished(9, seconds).size()).toBe(0);
	});

	it("starts over when switching to something else", () => {
		const timers = new ActionTimers();
		timers.hold("g", "recover:7", 0);
		timers.hold("g", "pickup:8", 1.5);
		expect(timers.finished(2.5, seconds).size()).toBe(0);
	});

	it("lets different people and jobs take different times", () => {
		const timers = new ActionTimers();
		timers.hold("quick", "pickup:1", 0);
		timers.hold("slow", "load:2", 0);
		const each = (id: string) => (id === "quick" ? 0.5 : 1);
		expect(timers.finished(0.5, each)).toEqual([["quick", "pickup:1"]]);
		expect(timers.finished(1, each)).toEqual([["slow", "load:2"]]);
	});
});
