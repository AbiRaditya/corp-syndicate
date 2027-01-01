import { describe, expect, it } from "../framework";
import { HELD_IDS } from "shared/props/held";
import { Chance, fancies, TASTES, tasteOf, WORTH_WALKING } from "shared/props/tastes";

const near = (id: Chance["id"], walk = 5, worthwhile = true): Chance => ({ id, walk, worthwhile });

describe("Who picks up what", () => {
	it("goes by character", () => {
		const room = HELD_IDS.map((id) => near(id));
		const picks = (trait: keyof typeof TASTES) => HELD_IDS[fancies(TASTES[trait], room, undefined)];
		expect(
			picks("prankster") === "newspaper" || picks("prankster") === "flour" || picks("prankster") === "bucket",
		).toBe(true);
		expect(picks("cautious")).toBe("lid");
		expect(picks("hothead") === "chair" || picks("hothead") === "crate").toBe(true);
	});

	it("leaves a newspaper to whoever finds that funny", () => {
		expect(fancies(TASTES.hothead, [near("newspaper", 1)], undefined)).toBe(-1);
		expect(fancies(TASTES.prankster, [near("newspaper", 1)], undefined)).toBe(0);
	});

	it("wants to be worth it: near, and with somebody in its way", () => {
		expect(fancies(tasteOf(undefined), [near("barrel", 4, false)], undefined)).toBe(-1);
		expect(fancies(tasteOf(undefined), [near("chair", WORTH_WALKING + 1)], undefined)).toBe(-1);
		expect(fancies(tasteOf(undefined), [near("crate", 12), near("toolbox", 3)], undefined)).toBe(1);
	});

	it("is catching for a copycat", () => {
		const room = [near("crate", 4), near("bucket", 9)];
		expect(fancies(TASTES.copycat, room, undefined)).toBe(0);
		expect(fancies(TASTES.copycat, room, "bucket")).toBe(1);
	});

	it("is never what anybody does all the time", () => {
		for (const [trait, { eager }] of pairs(TASTES)) if (eager > 0.7) throw `${trait} does nothing else`;
	});
});
