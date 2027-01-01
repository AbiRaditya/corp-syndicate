import { describe, expect, it } from "../framework";
import { HelpClock, helpEvery } from "shared/night/help";
import { isFirstRaid } from "shared/night/night";

describe("Help", () => {
	it("never comes while it is quiet, and then at most twice", () => {
		const clock = new HelpClock(75, 2);
		expect(clock.arrives(1000)).toBe(false);
		clock.start(1000);
		clock.start(1050);
		expect(clock.secondsLeft(1000)).toBe(75);
		expect(clock.arrives(1074)).toBe(false);
		expect(clock.arrives(1075)).toBe(true);
		expect(clock.arrives(1076)).toBe(false);
		expect(clock.arrives(1150)).toBe(true);
		for (let now = 1151; now < 2000; now += 10) expect(clock.arrives(now)).toBe(false);
		expect(clock.secondsLeft(1200)).toBe(undefined);
		clock.start(1300);
		expect(clock.secondsLeft(1300)).toBe(undefined);
	});

	it("is held up once by something in the way, and only while somebody is coming", () => {
		const clock = new HelpClock(70, 2);
		expect(clock.block()).toBe(false);
		clock.start(0);
		expect(clock.block()).toBe(true);
		expect(clock.block()).toBe(false);
		expect(clock.arrives(70)).toBe(false);
		expect(clock.arrives(140)).toBe(true);
	});

	it("takes longer with the wires cut, and comes once for whoever is new to this", () => {
		expect(helpEvery(75, true) > helpEvery(75, false) * 1.5).toBe(true);
		const clock = new HelpClock(10, 1);
		clock.start(0);
		expect(clock.arrives(10)).toBe(true);
		expect(clock.secondsLeft(11)).toBe(undefined);
		expect(isFirstRaid({})).toBe(true);
		expect(isFirstRaid({ hale: { tried: 1, beaten: 0 } })).toBe(false);
	});
});
