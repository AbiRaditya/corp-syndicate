import { describe, expect, it } from "../framework";
import { JOB_ORDER } from "shared/jobs/catalog";
import { curbOf, dotsAlong, LANDMARKS, PLACES, routeThrough, Spot } from "shared/ui/city";
import { JOB_PLACES, nextAt, Pin, pinsToShow } from "shared/ui/pins";

const same = (a: Spot, b: Spot) => math.abs(a.x - b.x) + math.abs(a.y - b.y) < 1e-6;
const last = <T>(list: ReadonlyArray<T>): T => list[list.size() - 1];

describe("the city map", () => {
	it("begins every way at the pool hall and ends it at the curb", () => {
		for (const place of LANDMARKS) {
			if (place === "pool hall") continue;
			const way = routeThrough(["pool hall", place]);
			expect(same(way[0], curbOf("pool hall"))).toBe(true);
			expect(same(last(way), curbOf(place))).toBe(true);
		}
	});

	it("keeps everything on the picture", () => {
		for (const place of LANDMARKS) {
			for (const { x, y } of [PLACES[place].art, curbOf(place)])
				expect(x > 0 && x < 1 && y > 0 && y < 1).toBe(true);
		}
	});

	it("goes from stop to stop without driving home in between", () => {
		const way = routeThrough(["steelworks", "crown garage"]);
		expect(same(way[0], curbOf("steelworks"))).toBe(true);
		expect(same(last(way), curbOf("crown garage"))).toBe(true);
		expect(way.some((each) => same(each, curbOf("pool hall")))).toBe(false);
	});

	it("never repeats a corner where two legs meet", () => {
		const way = routeThrough(["pool hall", "diner", "market square", "pool hall"]);
		for (let index = 1; index < way.size(); index++) expect(same(way[index - 1], way[index])).toBe(false);
	});

	it("sets its dots at equal distances, also around corners", () => {
		const dots = dotsAlong(
			[
				{ x: 0, y: 0 },
				{ x: 0.25, y: 0 },
				{ x: 0.25, y: 0.25 },
			],
			0.1,
		);
		expect(dots.size()).toBe(6);
		expect(same(dots[3], { x: 0.25, y: 0.05 })).toBe(true);
		expect(same(last(dots), { x: 0.25, y: 0.25 })).toBe(true);
		expect(dotsAlong([], 0.1).size()).toBe(0);
	});
});

describe("pins", () => {
	const pins: ReadonlyArray<Pin> = [
		{ id: "a", place: "diner", title: "A", locked: "First" },
		{ id: "b", place: "diner", title: "B" },
		{ id: "c", place: "harbor", title: "C" },
	];

	it("knows a place for every job", () => {
		for (const job of JOB_ORDER) expect(PLACES[JOB_PLACES[job]] !== undefined).toBe(true);
	});

	it("shows one pin for a place, and prefers what is picked or open", () => {
		expect(pinsToShow(pins, undefined).map((each) => each.id)).toEqual(["b", "c"]);
		expect(pinsToShow(pins, "a").map((each) => each.id)).toEqual(["a", "c"]);
	});

	it("goes on to the next one at the same place", () => {
		expect(nextAt(pins, "diner", undefined)?.id).toBe("a");
		expect(nextAt(pins, "diner", "a")?.id).toBe("b");
		expect(nextAt(pins, "diner", "b")?.id).toBe("a");
		expect(nextAt(pins, "exchange", "b")).toBe(undefined);
	});
});
