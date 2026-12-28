import { describe, expect, it } from "../framework";
import { CREW_SIGHT } from "shared/config/balance";
import { distance } from "shared/carry/carryRules";
import { MOST_TEXT } from "shared/tags";
import {
	AREA_INFO,
	BOOTH,
	CASE_SPOTS,
	CONVOY,
	convoyAt,
	GARAGE_LOCK,
	GATE_LOCK,
	KEYS_SPOT,
	LEDGER_SPOT,
	SERVICE_GATE,
	Target,
	wayOut,
} from "shared/world/campaign";
import { DISTRICT_BLOCKS, GARAGE_SHUTTERS, VAN_DROP } from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

const shut = [...DISTRICT_BLOCKS, ...GARAGE_SHUTTERS];

describe("The takeover maps", () => {
	it("lets everyone reach their goal and their posts", () => {
		const garage = new RouteMap([...shut, BOOTH]);
		for (const spot of [KEYS_SPOT, GARAGE_LOCK]) {
			expect(garage.connects(AREA_INFO["garage row"].start, spot)).toBe(true);
		}
		const market = new RouteMap([...shut, SERVICE_GATE]);
		expect(market.connects(AREA_INFO["market square"].start, GATE_LOCK)).toBe(true);
		const open = new RouteMap(shut);
		for (const spot of [...CASE_SPOTS, LEDGER_SPOT]) expect(open.connects(VAN_DROP, spot)).toBe(true);
		for (const [, info] of pairs(AREA_INFO)) {
			for (const sentry of info.sentries) {
				expect(open.connects(info.start, sentry.at)).toBe(true);
				if (sentry.to !== undefined) expect(open.connects(sentry.at, sentry.to)).toBe(true);
			}
		}
	});

	it("keeps every step short enough for Roblox to send", () => {
		for (const [, info] of pairs(AREA_INFO)) {
			for (const step of info.steps) expect(step.size()).toBeLessThanOrEqual(MOST_TEXT);
		}
	});

	it("starts out of sight of the sentries", () => {
		for (const area of ["garage row", "market square", "freight yard"] as ReadonlyArray<Target>) {
			const { start, sentries } = AREA_INFO[area];
			for (const each of sentries) expect(distance(start, each.at)).toBeGreaterThan(CREW_SIGHT * 0.5);
		}
	});

	it("drives the clinic's van on open ground, all the way", () => {
		const map = new RouteMap(shut);
		for (let i = 1; i < CONVOY.size(); i++) {
			const straight = distance(CONVOY[i - 1], CONVOY[i]);
			expect(map.length(CONVOY[i - 1], CONVOY[i])!).toBeLessThan(straight + 6);
		}
		expect(convoyAt(0).at).toEqual(CONVOY[0]);
		expect(convoyAt(32).at).toEqual(CONVOY[1]);
		expect(convoyAt(10).arrived).toBe(false);
		expect(convoyAt(9999).arrived).toBe(true);
	});

	it("tells the three ways out apart", () => {
		expect(wayOut({ x: -50, z: -100 })).toContain("garage");
		expect(wayOut({ x: -87, z: -100 })).toContain("lane");
		expect(wayOut({ x: 0, z: -110 })).toContain("road");
		expect(wayOut({ x: 0, z: -190 })).toBeUndefined();
	});
});
