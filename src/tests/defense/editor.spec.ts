import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import {
	areaLock,
	boxOnMap,
	companyText,
	freshOrder,
	guardMark,
	lineOnMap,
	MAP_BLOCKS,
	middleOf,
	pieceLock,
	planStatus,
	pointOnMap,
	postLock,
	samePlan,
	toggleBarrier,
	walkTo,
	withGuard,
} from "shared/defense/editor";
import { BARRIER_SITES, BARRIERS, CORNERS, planProblem, ROOF_POST } from "shared/defense/layout";
import { DefensePlan, ORIGINAL_PLAN } from "shared/defense/plan";
import { AREAS, openAreas } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { DISTRICT_BOUNDS, Spot, VAN_DROP, WAREHOUSE_POST } from "shared/world/districtLayout";

let state: FamilyState;

function reset(): void {
	state = knownFamily("Kings", 0);
}

function plan(changes: Partial<DefensePlan>): DefensePlan {
	return { ...ORIGINAL_PLAN, ...changes };
}

describe("District screens: what is locked", () => {
	beforeEach(reset);

	it("names the next thing to do for every area on the way", () => {
		expect(areaLock(state, "pool hall")).toBeUndefined();
		expect(areaLock(state, "garage row")).toContain("Payroll Run");
		state.opened = true;
		state.freeHires = 2;
		expect(areaLock(state, "garage row")).toContain("founders");
		state.freeHires = 0;
		expect(areaLock(state, "garage row")).toBeUndefined();
		expect(areaLock(state, "freight yard")).toBe("Take Garage Row first");
		state.areas["garage row"] = true;
		expect(areaLock(state, "freight yard")).toBeUndefined();
		expect(areaLock(state, "viaduct crossing")).toBe("Take Market Square and Freight Yard first");
		state.areas["freight yard"] = true;
		expect(areaLock(state, "viaduct crossing")).toBe("Take Market Square first");
	});

	it("never offers an area the server would refuse", () => {
		state.opened = true;
		for (const taken of AREAS) {
			state.areas[taken] = true;
			for (const area of AREAS) {
				if (state.areas[area] === true) continue;
				expect(areaLock(state, area) === undefined).toBe(openAreas(state).includes(area));
			}
		}
	});

	it("says who comes along, and who defends in the last stand", () => {
		expect(companyText(state, "garage row")).toBe("Frankie and Lou come along");
		expect(companyText(state, "viaduct crossing")).toContain("alone");
		state.recruits[0].assignment = "guard";
		expect(companyText(state, "garage row")).toBe("Lou comes along");
		expect(companyText(state, "viaduct crossing")).toBe("Frankie fights beside you");
		state.recruits[1].injury = 1;
		expect(companyText(state, "garage row")).toBe("You go alone");
	});

	it("unlocks each piece with its own area or building", () => {
		for (const piece of ["barriers", "fence", "bay", "perch"] as const) {
			expect(pieceLock(state, piece)).toBeDefined();
		}
		state.areas["garage row"] = true;
		expect(pieceLock(state, "barriers")).toBeUndefined();
		expect(pieceLock(state, "fence")).toBeDefined();
		state.areas["freight yard"] = true;
		expect(pieceLock(state, "fence")).toBeUndefined();
		expect(pieceLock(state, "bay")).toBeDefined();
		state.built.warehouse = true;
		expect(pieceLock(state, "bay")).toBeUndefined();
		state.built.lookout = true;
		expect(pieceLock(state, "perch")).toBeUndefined();
	});

	it("locks posts whose building is missing", () => {
		expect(postLock(state, "safe")).toBeUndefined();
		expect(postLock(state, "perch")).toBeDefined();
		expect(postLock(state, "garage till")).toBeDefined();
		state.built.lookout = true;
		state.built.garage = true;
		expect(postLock(state, "perch")).toBeUndefined();
		expect(postLock(state, "garage till")).toBeUndefined();
	});
});

describe("District screens: changing a plan", () => {
	beforeEach(reset);

	it("puts up two barriers at most, and takes them down again", () => {
		const one = toggleBarrier(ORIGINAL_PLAN, "forecourt");
		const two = toggleBarrier(one, "yard west");
		expect(two.barriers).toEqual(["forecourt", "yard west"]);
		expect(toggleBarrier(two, "yard east")).toBe(two);
		expect(toggleBarrier(two, "forecourt").barriers).toEqual(["yard west"]);
		expect(ORIGINAL_PLAN.barriers.size()).toBe(0);
	});

	it("changes one guard and leaves the other alone", () => {
		const changed = withGuard(ORIGINAL_PLAN, 1, { rescues: false });
		expect(changed.guards[0]).toEqual(ORIGINAL_PLAN.guards[0]);
		expect(changed.guards[1].rescues).toBe(false);
		expect(changed.guards[1].order).toEqual(ORIGINAL_PLAN.guards[1].order);
	});

	it("starts a new order that can be published as it is", () => {
		const hold = freshOrder(state, ORIGINAL_PLAN, 1, "hold");
		expect(hold).toEqual({ kind: "hold", post: "pool hall till" });
		const walk = freshOrder(state, ORIGINAL_PLAN, 0, "patrol");
		expect(planProblem(withGuard(ORIGINAL_PLAN, 0, { order: walk }))).toBeUndefined();
		expect(planProblem(withGuard(ORIGINAL_PLAN, 1, { order: hold }))).toBeUndefined();
	});

	it("keeps a patrol between two different corners", () => {
		const start = { kind: "patrol", from: "front gate", to: "yard" } as const;
		expect(walkTo(start, "yard")).toEqual(start);
		expect(walkTo(start, "front gate")).toEqual(start);
		expect(walkTo(start, "garage rear")).toEqual({ kind: "patrol", from: "yard", to: "garage rear" });
	});

	it("notices every kind of difference between two plans", () => {
		const two = plan({ barriers: ["forecourt", "yard west"] });
		expect(samePlan(two, plan({ barriers: ["yard west", "forecourt"] }))).toBe(true);
		expect(samePlan(two, plan({ barriers: ["yard west", "yard east"] }))).toBe(false);
		const others: ReadonlyArray<DefensePlan> = [
			two,
			plan({ gate: "lane" }),
			plan({ bay: "far" }),
			plan({ perch: "roof" }),
			{ ...ORIGINAL_PLAN, alarm: undefined },
			withGuard(ORIGINAL_PLAN, 0, { rescues: false }),
			withGuard(ORIGINAL_PLAN, 0, { order: { kind: "hold", post: "warehouse" } }),
			withGuard(ORIGINAL_PLAN, 1, { order: { kind: "patrol", from: "yard", to: "front gate" } }),
			withGuard(ORIGINAL_PLAN, 1, { order: { kind: "hold", post: "warehouse" } }),
		];
		for (const other of others) {
			expect(samePlan(ORIGINAL_PLAN, other)).toBe(false);
			expect(samePlan(other, other)).toBe(true);
		}
	});

	it("tells a live plan from a draft and from unsaved changes", () => {
		const changed = plan({ gate: "lane" });
		expect(planStatus(state, ORIGINAL_PLAN)).toBe("live");
		expect(planStatus(state, changed)).toBe("unsaved");
		state.draft = changed;
		expect(planStatus(state, changed)).toBe("draft");
		state.defense = changed;
		state.draft = undefined;
		expect(planStatus(state, changed)).toBe("live");
	});
});

describe("District screens: the map", () => {
	it("puts the entrance at the bottom and the warehouse at the top", () => {
		expect(pointOnMap({ x: DISTRICT_BOUNDS.x0, z: DISTRICT_BOUNDS.z1 })).toEqual({ x: 0, y: 1 });
		expect(pointOnMap({ x: DISTRICT_BOUNDS.x1, z: DISTRICT_BOUNDS.z0 })).toEqual({ x: 1, y: 0 });
		expect(pointOnMap(VAN_DROP).y).toBeGreaterThan(pointOnMap(WAREHOUSE_POST).y);
	});

	it("draws a modest number of blocks, all of them on the map", () => {
		expect(MAP_BLOCKS.size()).toBeGreaterThan(30);
		if (MAP_BLOCKS.size() > 60) throw `${MAP_BLOCKS.size()} blocks is too many`;
		for (const { block } of MAP_BLOCKS) {
			const { x, y, width, height } = boxOnMap(block);
			if (x < 0 || y < 0 || x + width > 1.001 || y + height > 1.001) throw `${block.name} is off the map`;
		}
	});

	it("leaves out what is overhead or knee-high, but keeps the van and the main road", () => {
		const names = MAP_BLOCKS.map(({ block }) => block.name);
		for (const name of ["Van", "MainRoad", "GarageRoof", "Clinic"]) expect(names.includes(name)).toBe(true);
		for (const name of ["Ground", "LookoutFloor", "LookoutStair", "PoolTableA", "GarageFront_lintel0"]) {
			expect(names.includes(name)).toBe(false);
		}
	});

	it("keeps barrier sites a fingertip apart on the smallest phone", () => {
		// The map is about 300 pixels tall there.
		const pixels = 300 / (DISTRICT_BOUNDS.z1 - DISTRICT_BOUNDS.z0);
		const spots = BARRIER_SITES.map((site) => middleOf(BARRIERS[site].area));
		spots.forEach((a, index) => {
			for (let other = index + 1; other < spots.size(); other++) {
				const b = spots[other];
				expect(math.max(math.abs(a.x - b.x), math.abs(a.z - b.z)) * pixels).toBeGreaterThan(40);
			}
		});
	});

	it("marks a post where the guard would really stand", () => {
		const watching = withGuard(plan({ perch: "roof" }), 0, { order: { kind: "hold", post: "perch" } });
		const roof: Spot = { x: ROOF_POST.x, z: ROOF_POST.z };
		expect(guardMark(watching, 0, { lookout: true })).toEqual({ stops: [roof], at: roof });
		// Without the building they stand at the warehouse instead.
		expect(guardMark(watching, 0, {}).at).toEqual({ x: WAREHOUSE_POST.x, z: WAREHOUSE_POST.z });
	});

	it("keeps two guards on the same walk readable", () => {
		const { order } = ORIGINAL_PLAN.guards[1];
		const both = withGuard(ORIGINAL_PLAN, 0, { order });
		const [first, second] = [guardMark(both, 0, {}), guardMark(both, 1, {})];
		expect(first.stops).toEqual([CORNERS["front gate"], CORNERS.yard]);
		expect(math.abs(first.at.z - second.at.z)).toBeGreaterThan(14);
	});

	it("turns a line towards where it goes", () => {
		const across = lineOnMap({ x: 0, z: -100 }, { x: 47, z: -100 });
		expect(across.length).toBeCloseTo(0.2);
		expect(across.turn).toBeCloseTo(0);
		expect(lineOnMap({ x: 0, z: -100 }, { x: 0, z: -50 }).turn).toBeCloseTo(90);
	});
});
