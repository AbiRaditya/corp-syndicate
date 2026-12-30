import { readAnswer, Watch } from "shared/cinematic/showing";
import { describe, expect, it } from "../framework";

describe("waiting for everybody who watches", () => {
	const watchOf = (...viewers: ReadonlyArray<number>) => {
		const watch = new Watch(viewers);
		watch.endsAt = 100;
		return watch;
	};

	it("is over once everybody has answered", () => {
		const watch = watchOf(1, 2);
		expect(watch.settle(1, "skipped", 90)).toBe(true);
		expect(watch.isOver()).toBe(false);
		expect(watch.isWaitingFor(2)).toBe(true);
		expect(watch.settle(2, "ended", 100)).toBe(true);
		expect(watch.isOver()).toBe(true);
		const endings = watch.close("no answer");
		expect(endings.get(1)).toBe("skipped");
		expect(endings.get(2)).toBe("ended");
	});

	it("counts the first answer, and only from somebody who is watching", () => {
		const watch = watchOf(1);
		expect(watch.settle(7, "ended", 100)).toBe(false);
		expect(watch.settle(1, "skipped", 95)).toBe(true);
		expect(watch.settle(1, "ended", 100)).toBe(false);
		expect(watch.close("no answer").get(1)).toBe("skipped");
		expect(watch.close("no answer").has(7)).toBe(false);
	});

	it("does not believe somebody who saw the end too soon", () => {
		const early = watchOf(1);
		early.settle(1, "ended", 40);
		expect(early.close("no answer").get(1)).toBe("skipped");
		// Clocks are a little apart.
		const nearly = watchOf(1);
		nearly.settle(1, "ended", 99.5);
		expect(nearly.close("no answer").get(1)).toBe("ended");
		// Before it has even begun, there is no end to see.
		const waiting = new Watch([1]);
		waiting.settle(1, "ended", 1e9);
		expect(waiting.close("no answer").get(1)).toBe("skipped");
	});

	it("goes on without whoever never answers", () => {
		const watch = watchOf(1, 2, 3);
		watch.settle(2, "left", 50);
		const endings = watch.close("no answer");
		expect(endings.size()).toBe(3);
		expect(endings.get(1)).toBe("no answer");
		expect(endings.get(2)).toBe("left");
		expect(watch.isOver()).toBe(true);
	});

	it("has nobody to wait for when nobody was there", () => {
		expect(watchOf().isOver()).toBe(true);
	});

	it("takes nothing from a screen but the three ways it can be over there", () => {
		expect(readAnswer("ended")).toBe("ended");
		expect(readAnswer("skipped")).toBe("skipped");
		expect(readAnswer("interrupted")).toBe("interrupted");
		for (const each of ["left", "no answer", "", 1, true, {}, undefined]) expect(readAnswer(each)).toBeUndefined();
	});
});
