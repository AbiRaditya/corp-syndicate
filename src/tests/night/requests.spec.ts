import { describe, expect, it } from "../framework";
import { parseNight } from "shared/night/requests";

describe("What a screen may ask for on a night", () => {
	it("reads every request a screen can make", () => {
		expect(parseNight({ kind: "begin", rival: "hale", crew: [4, 9] })).toEqual({
			kind: "begin",
			rival: "hale",
			crew: [4, 9],
		});
		expect(parseNight({ kind: "begin", rival: "hale", crew: [] })?.kind).toBe("begin");
		expect(parseNight({ kind: "stop", offer: 1 })).toEqual({ kind: "stop", offer: 1 });
		expect(parseNight({ kind: "trick", trick: "key" })).toEqual({ kind: "trick", trick: "key" });
		expect(parseNight({ kind: "raid" })).toEqual({ kind: "raid" });
		expect(parseNight({ kind: "home" })).toEqual({ kind: "home" });
	});

	it("refuses everything else", () => {
		const wrong: ReadonlyArray<unknown> = [
			undefined,
			7,
			"raid",
			{},
			{ kind: "win" },
			{ kind: "stop", offer: 2 },
			{ kind: "stop", offer: 0.5 },
			{ kind: "stop", offer: 0 / 0 },
			{ kind: "stop" },
			{ kind: "trick", trick: "tank" },
			{ kind: "begin", rival: "me", crew: [] },
			{ kind: "begin", rival: "hale" },
			{ kind: "begin", rival: "hale", crew: [1, 1] },
			{ kind: "begin", rival: "hale", crew: [1, 2, 3] },
			{ kind: "begin", rival: "hale", crew: ["1"] },
			{ kind: "begin", rival: "hale", crew: [-1] },
		];
		for (const value of wrong) expect(parseNight(value)).toBe(undefined);
	});
});
