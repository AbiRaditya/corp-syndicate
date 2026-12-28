import { describe, expect, it } from "../framework";
import {
	attackStrength,
	collectionFor,
	CrewSize,
	districtStrength,
	Haul,
	quoteFor,
	valueOf,
} from "shared/raid/raidEconomy";

const cash = (amount: number): Haul => ({ cash: amount, crates: 0, jewelry: 0 });
const totals = (haul: Haul) => ([0, 1, 2] as const).map((crew: CrewSize) => quoteFor(haul, crew).total);

describe("The outfitter's cut", () => {
	it("matches the GDD's price table", () => {
		expect(totals(cash(1500))).toEqual([150, 180, 225]);
		expect(totals(cash(6000))).toEqual([600, 720, 900]);
		expect(totals(cash(30000))).toEqual([3000, 3600, 4500]);
		expect(totals(cash(150000))).toEqual([15000, 18000, 22500]);
		expect(quoteFor(cash(30000), 2).bestGain).toBe(25500);
	});

	it("rounds the total up once: $66, $79 and $98 for a $651 haul", () => {
		expect(totals(cash(651))).toEqual([66, 79, 98]);
	});

	it("prices mixed loot, and the playtest's $850 haul", () => {
		expect(valueOf({ cash: 300, crates: 1, jewelry: 1 })).toBe(650);
		expect(quoteFor({ cash: 300, crates: 1, jewelry: 1 }, 1).slots).toEqual([13]);
		expect(totals({ cash: 300, crates: 3, jewelry: 1 })).toEqual([85, 102, 128]);
	});

	it("always shows lines that add up to the total", () => {
		for (let amount = 1; amount < 3000; amount += 37) {
			for (const crew of [0, 1, 2] as const) {
				const quote = quoteFor(cash(amount), crew);
				let sum = quote.vehicle;
				for (const slot of quote.slots) sum += slot;
				expect(sum).toBe(quote.total);
				expect(quote.slots.size()).toBe(crew);
			}
		}
	});
});

describe("The neighbors' collection", () => {
	it("scores ranks and keeps a minimum for new districts", () => {
		expect(attackStrength([])).toBe(10);
		expect(attackStrength([1, 1])).toBe(20);
		expect(attackStrength([7, 7])).toBe(50);
		expect(districtStrength([4, 1, 5, 2])).toBe(40);
		expect(districtStrength([1, 1])).toBe(30);
		expect(districtStrength([])).toBe(30);
	});

	it("matches the GDD's table for $30,000 protected by two standing guards", () => {
		const crews: ReadonlyArray<ReadonlyArray<number>> = [[], [1, 1], [4], [2, 2], [7], [4, 4], [7, 7]];
		const paid = crews.map((levels) => collectionFor(30000, attackStrength(levels), 40, 2).total);
		expect(paid).toEqual([112, 450, 703, 1012, 1012, 1800, 2400]);
	});

	it("pays $412 when one guard was knocked down, and caps at $2,400", () => {
		expect(collectionFor(30000, 20, 40, 1).total).toBe(412);
		expect(collectionFor(9_000_000, 50, 30, 2).total).toBe(2400);
	});

	it("matches the repeatable playtest: $3, $12 and $28", () => {
		expect([10, 20, 30].map((attack) => collectionFor(850, attack, 40, 2).total)).toEqual([3, 12, 28]);
	});
});
