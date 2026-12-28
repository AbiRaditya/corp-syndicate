import { describe, expect, it } from "../framework";
import { CARRY_SPEED, LOAD_SECONDS, PICKUP_SECONDS, RAID_SECONDS, SPRINT_SPEED } from "shared/config/balance";
import {
	ALARMS,
	BARRIER_SITES,
	BARRIERS,
	CORNERS,
	crateSpots,
	planBlocks,
	planProblem,
	postOf,
	solidBlocks,
} from "shared/defense/layout";
import { BarrierSite, DefensePlan, ORIGINAL_PLAN, parsePlan, PostId } from "shared/defense/plan";
import { ATTACK_START, Block, JEWELRY_SPOT, SAFE_SPOTS, Spot, TILL_SPOTS, VAN_DROP } from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

const SLACK = 8;

function plan(changes: Partial<DefensePlan>): DefensePlan {
	return { ...ORIGINAL_PLAN, ...changes };
}

/** No barrier, one, or any two. */
function barrierChoices(): Array<Array<BarrierSite>> {
	const out: Array<Array<BarrierSite>> = [[]];
	for (let i = 0; i < BARRIER_SITES.size(); i++) {
		out.push([BARRIER_SITES[i]]);
		for (let j = i + 1; j < BARRIER_SITES.size(); j++) out.push([BARRIER_SITES[i], BARRIER_SITES[j]]);
	}
	return out;
}

/** Seconds for a lone Boss to bring these to the van one at a time with nobody in the way. */
function haulSeconds(map: RouteMap, spots: ReadonlyArray<Spot>): number {
	const fromVan = map.distancesFrom(VAN_DROP);
	const fromStart = map.distancesFrom(ATTACK_START);
	let total = 0;
	spots.forEach((spot, index) => {
		const out = (index === 0 ? fromStart : fromVan).get(map.cellAt(spot))!;
		const back = fromVan.get(map.cellAt(spot))!;
		total += out / SPRINT_SPEED + PICKUP_SECONDS + back / CARRY_SPEED + LOAD_SECONDS;
	});
	return total;
}

describe("Defense layouts", () => {
	it("accepts every combination of barriers, gate, bay and perch", () => {
		for (const barriers of barrierChoices()) {
			for (const gate of ["open", "street", "lane"] as const) {
				for (const bay of ["near", "far"] as const) {
					const problem = planProblem(plan({ barriers, gate, bay, perch: "roof" }));
					if (problem !== undefined) throw `${barriers.join("+")} ${gate} ${bay}: ${problem}`;
				}
			}
		}
		expect(planProblem(plan({ perch: "road" }))).toBeUndefined();
	});

	it("lets a lone Boss clear all six, seven or eight pickups in time", () => {
		let worst = 0;
		for (const gate of ["open", "street", "lane"] as const) {
			for (const bay of ["near", "far"] as const) {
				for (const barriers of barrierChoices()) {
					const layout = plan({ gate, bay, barriers });
					const six = [...SAFE_SPOTS, JEWELRY_SPOT, ...crateSpots(layout)];
					const shut = new RouteMap(solidBlocks(layout, false));
					const seven = haulSeconds(shut, [...six, TILL_SPOTS["pool hall"]]);
					const open = new RouteMap(solidBlocks(layout, true));
					const eight = haulSeconds(open, [...six, TILL_SPOTS["pool hall"], TILL_SPOTS.garage]);
					worst = math.max(worst, haulSeconds(shut, six), seven, eight);
				}
			}
		}
		// A perfect run has to leave time for a wrong turn.
		if (worst > RAID_SECONDS - SLACK) throw `${math.ceil(worst)} seconds leaves no room for a mistake`;
		expect(worst).toBeGreaterThan(100);
	});

	it("refuses three barriers, doubled pieces, shared posts and pointless patrols", () => {
		expect(planProblem(plan({ barriers: ["road south", "road north", "yard west"] }))).toBeDefined();
		expect(planProblem(plan({ barriers: ["yard west", "yard west"] }))).toContain("same place");
		const hold = { order: { kind: "hold" as const, post: "safe" as const }, rescues: true };
		expect(planProblem(plan({ guards: [hold, hold] }))).toContain("same post");
		const walk = { order: { kind: "patrol" as const, from: "yard" as const, to: "yard" as const }, rescues: true };
		expect(planProblem(plan({ guards: [hold, walk] }))).toContain("two different");
	});

	it("notices when something would be sealed off", () => {
		const wall: Block = { name: "Wall", look: "brick", x0: -98, x1: 86, z0: -166, z1: -164, y0: 0, y1: 9 };
		const map = new RouteMap([...solidBlocks(ORIGINAL_PLAN, true), wall]);
		expect(map.connects(VAN_DROP, SAFE_SPOTS[0])).toBe(true);
		expect(map.connects(VAN_DROP, crateSpots(ORIGINAL_PLAN)[0])).toBe(false);
	});

	it("stands every post, corner, alarm and barrier on open ground", () => {
		const map = new RouteMap(solidBlocks(ORIGINAL_PLAN, true));
		const posts: ReadonlyArray<PostId> = ["safe", "pool hall till", "garage till", "jewelry case", "warehouse"];
		for (const post of posts) expect(map.connects(VAN_DROP, postOf(ORIGINAL_PLAN, post))).toBe(true);
		for (const [, spot] of pairs(CORNERS)) expect(map.connects(VAN_DROP, spot)).toBe(true);
		for (const [, area] of pairs(ALARMS)) {
			expect(map.connects(VAN_DROP, { x: (area.x0 + area.x1) / 2, z: (area.z0 + area.z1) / 2 })).toBe(true);
		}
		for (const site of BARRIER_SITES) {
			const { area } = BARRIERS[site];
			for (const block of solidBlocks(ORIGINAL_PLAN, true)) {
				if (block.y1 < 1 || block.y0 > 4) continue;
				const apart = area.x1 <= block.x0 || area.x0 >= block.x1 || area.z1 <= block.z0 || area.z0 >= block.z1;
				if (!apart) throw `${site} overlaps ${block.name}`;
			}
		}
	});

	it("leaves no gap people get stuck in, whatever is placed", () => {
		for (const gate of ["street", "lane"] as const) {
			const added = planBlocks(plan({ gate, barriers: BARRIER_SITES }));
			const near = [...solidBlocks(ORIGINAL_PLAN, false), ...added].filter((b) => b.y0 < 3 && b.y1 > 1.5);
			for (const a of added) {
				for (const b of near) {
					const dx = math.max(b.x0 - a.x1, a.x0 - b.x1);
					const dz = math.max(b.z0 - a.z1, a.z0 - b.z1);
					const gap = math.max(dx, dz);
					if (gap > 0.1 && gap < 5 && math.min(dx, dz) < -0.5) throw `${a.name} and ${b.name}: ${gap} studs`;
				}
			}
		}
	});

	it("rebuilds only known pieces from what a client sends", () => {
		const sent = plan({ barriers: ["forecourt"], gate: "lane", alarm: undefined });
		expect(parsePlan({ ...sent, extra: "gold" })).toEqual(sent);
		expect(parsePlan({ ...sent, barriers: ["moon"] })).toBeUndefined();
		expect(parsePlan({ ...sent, guards: [sent.guards[0]] })).toBeUndefined();
		expect(parsePlan({ ...sent, alarm: 5 })).toBeUndefined();
		expect(parsePlan("plan")).toBeUndefined();
	});
});
