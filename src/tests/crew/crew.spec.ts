import { describe, expect, it } from "../framework";
import { CrewView, decide } from "shared/crew/crewBrain";
import { AllyOption, describeOrder, LootOption, orderFromPoint } from "shared/crew/orders";

const VAN = { x: 0, z: 0 };
const POST = { x: 50, z: 0 };
const cash: LootOption = { id: 1, kind: "cash", position: { x: 100, z: 0 }, state: "home" };
const boss: AllyOption = { id: "boss", name: "Boss", position: { x: 20, z: 0 }, down: false, sittingOut: false };
const lou: AllyOption = { id: "lou", name: "Lou", position: { x: 60, z: 0 }, down: false, sittingOut: false };

function view(changes: Partial<CrewView>): CrewView {
	return {
		self: { x: 40, z: 0 },
		order: { kind: "regroup", point: VAN },
		holding: "nothing",
		formation: { x: 38, z: 0 },
		rivals: [],
		weaponRange: 100,
		melee: false,
		van: VAN,
		allyLeftVan: false,
		routeBlocked: false,
		...changes,
	};
}
const seen = (x: number) => [{ id: "rival", position: { x, z: 0 } }];

describe("Pointing at something gives the right order", () => {
	it("collects loot, covers a friend, and holds open ground", () => {
		expect(orderFromPoint("frankie", { x: 101, z: 1 }, [cash], [boss, lou]).kind).toBe("collect");
		expect(orderFromPoint("frankie", { x: 61, z: 0 }, [cash], [boss, lou]).allyId).toBe("lou");
		expect(orderFromPoint("frankie", { x: 0, z: 80 }, [cash], [boss, lou]).kind).toBe("hold");
	});

	it("puts a downed teammate ahead of the loot beside them", () => {
		const downed = { ...lou, down: true, position: cash.position };
		expect(orderFromPoint("frankie", cash.position, [cash], [boss, downed]).kind).toBe("rescue");
	});

	it("never tells someone to cover or rescue themselves", () => {
		expect(orderFromPoint("lou", lou.position, [], [boss, lou]).kind).toBe("hold");
	});

	it("ignores loot that is already in someone's hands", () => {
		expect(orderFromPoint("frankie", cash.position, [{ ...cash, state: "carried" }], [boss]).kind).toBe("hold");
	});

	it("warns before a rescue makes them drop loot", () => {
		const order = { kind: "rescue" as const, point: VAN, allyId: "lou" };
		expect(describeOrder(order, [], [lou], true)).toContain("drops loot");
	});
});

describe("Hold", () => {
	const order = { kind: "hold" as const, point: POST };
	it("shoots what it sees but never leaves the post", () => {
		const decision = decide(view({ order, self: POST, rivals: seen(80) }));
		expect(decision.attackId).toBe("rival");
		expect(decision.goal).toEqual(POST);
	});
	it("does not chase, even with a bat", () => {
		const decision = decide(view({ order, self: POST, rivals: seen(60), melee: true, weaponRange: 7 }));
		expect(decision.attackId).toBeUndefined();
		expect(decision.goal).toEqual(POST);
	});
});

describe("Collect", () => {
	const order = { kind: "collect" as const, point: cash.position, lootId: 1 };
	const loot = { position: cash.position, state: "home" as const, mine: false };
	it("goes to the loot, takes it, brings it back and finishes", () => {
		expect(decide(view({ order, loot })).goal).toEqual(cash.position);
		expect(decide(view({ order, loot, self: { x: 97, z: 0 } })).hands).toBe("take");
		const carrying = { order, holding: "loot" as const, loot: { ...loot, state: "carried" as const, mine: true } };
		expect(decide(view(carrying)).goal).toEqual(VAN);
		const home = decide(view({ ...carrying, self: { x: 3, z: 0 } }));
		expect(home.hands).toBe("deliver");
		expect(home.finished).toBe(true);
	});
	it("cannot attack with full hands", () => {
		expect(decide(view({ order, holding: "loot", loot, rivals: seen(45) })).attackId).toBeUndefined();
	});
	it("stops and says so when the route closes", () => {
		const decision = decide(view({ order, loot, routeBlocked: true }));
		expect(decision.problem).toBe("Route blocked");
		expect(decision.goal).toEqual({ x: 40, z: 0 });
	});
	it("goes back for loot that was shoved out of its hands", () => {
		const dropped = { position: { x: 70, z: 0 }, state: "dropped" as const, mine: false };
		expect(decide(view({ order, loot: dropped })).goal).toEqual({ x: 70, z: 0 });
	});
});

describe("Rescue", () => {
	const order = { kind: "rescue" as const, point: lou.position, allyId: "lou" };
	const ally = { name: "Lou", position: lou.position, down: true, sittingOut: false, carriedByOther: false };
	it("drops loot first, then lifts, then carries to the van", () => {
		expect(decide(view({ order, ally, holding: "loot" })).hands).toBe("drop");
		expect(decide(view({ order, ally, self: { x: 58, z: 0 } })).hands).toBe("lift");
		expect(decide(view({ order, ally, holding: "person" })).goal).toEqual(VAN);
	});
	it("stands down once they are safe", () => {
		expect(decide(view({ order, ally: { ...ally, sittingOut: true } })).finished).toBe(true);
	});
});

describe("Cover and regroup", () => {
	const order = { kind: "cover" as const, point: lou.position, allyId: "lou" };
	const ally = { name: "Lou", position: { x: 5, z: 0 }, down: false, sittingOut: false, carriedByOther: false };
	it("breaks off when the ally reaches the van, but not before they set out", () => {
		expect(decide(view({ order, ally, allyLeftVan: true })).finished).toBe(true);
		expect(decide(view({ order, ally, allyLeftVan: false })).finished).toBeUndefined();
	});
	it("steps out with a bat only to someone close", () => {
		const near = { order, ally: { ...ally, position: { x: 60, z: 0 } }, melee: true, weaponRange: 7 };
		expect(decide(view({ ...near, rivals: seen(70) })).goal).toEqual({ x: 70, z: 0 });
		expect(decide(view({ ...near, rivals: seen(90) })).goal).toEqual({ x: 60, z: 0 });
	});
	it("keeps hold of whatever it carries when regrouping", () => {
		const decision = decide(view({ holding: "loot" }));
		expect(decision.hands).toBeUndefined();
		expect(decision.goal).toEqual({ x: 38, z: 0 });
	});
});
