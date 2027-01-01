import { describe, expect, it } from "../framework";
import { TEST_ROUND } from "shared/family/testRound";
import { CITY_DRESSING } from "shared/world/cityLayout";
import { DISTRICT_DRESSING, FACTORY_DRESSING, LOOKOUT_DRESSING } from "shared/world/dressingLayout";
import { MODELS } from "shared/world/models";

describe("Models", () => {
	it("all say who made them and what lets us use them", () => {
		for (const [id, { by, license }] of pairs(MODELS)) {
			if (by === "" || license === "") throw `${id} has no credit`;
		}
	});

	it("never open to everyone while one of them is only for private use", () => {
		for (const [id, { privateOnly }] of pairs(MODELS)) {
			if (privateOnly === true && !TEST_ROUND) throw `${id} may not be in a public game yet`;
		}
	});

	it("are on the list before a place uses them", () => {
		const known = new Set<string>();
		for (const [id] of pairs(MODELS)) known.add(id);
		for (const pieces of [CITY_DRESSING, DISTRICT_DRESSING, FACTORY_DRESSING, LOOKOUT_DRESSING]) {
			for (const { name, model, unless } of pieces) {
				for (const id of [model, unless])
					if (id !== undefined && !known.has(id)) throw `${name}: ${id}`;
			}
		}
		expect(true).toBe(true);
	});
});
