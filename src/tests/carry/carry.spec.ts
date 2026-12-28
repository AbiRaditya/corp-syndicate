import { beforeEach, describe, expect, it } from "../framework";
import { RemoteGuard } from "server/services/RemoteGuard";
import { LootBoard, resolveAction } from "shared/carry/carryRules";
import { CARRY_SPEED, PICKUP_REACH, VAN_REACH, WALK_SPEED } from "shared/config/balance";

const VAN = { x: 0, z: 0 };
const SAFE = { x: 50, z: 0 };
const BAY = { x: 100, z: 0 };
let board: LootBoard;

describe("Carrying loot", () => {
	beforeEach(() => {
		board = new LootBoard([
			{ id: 1, district: 0, kind: "cash", home: SAFE, van: VAN },
			{ id: 2, district: 0, kind: "crate", home: BAY, van: VAN },
			{ id: 3, district: 1, kind: "cash", home: { x: 500, z: 0 }, van: { x: 400, z: 0 } },
		]);
	});

	it("only picks up within reach", () => {
		expect(board.act("p7", { x: SAFE.x + PICKUP_REACH + 1, z: 0 }).action).toBe("none");
		expect(board.act("p7", { x: SAFE.x + PICKUP_REACH, z: 0 }).action).toBe("pickup");
		expect(board.carriedBy("p7")?.id).toBe(1);
	});

	it("lets nobody take an item someone else is holding", () => {
		board.act("p7", SAFE);
		expect(board.act("p8", SAFE).action).toBe("none");
		expect(board.carriedBy("p8")).toBeUndefined();
	});

	it("holds one item at a time: a second press drops the first", () => {
		board.act("p7", SAFE);
		expect(board.act("p7", BAY).action).toBe("drop");
		expect(board.carriedBy("p7")).toBeUndefined();
		expect(board.all()[0].position).toEqual(BAY);
	});

	it("delivers only at the van, and only once", () => {
		board.act("p7", SAFE);
		expect(board.act("p7", { x: VAN_REACH, z: 0 }).action).toBe("deliver");
		expect(board.act("p7", VAN).action).toBe("none");
		expect(board.allDelivered(0)).toBe(false);
	});

	it("does not accept loot at another district's van", () => {
		board.act("p7", SAFE);
		expect(board.act("p7", { x: 400, z: 0 }).action).toBe("drop");
	});

	it("drops where the carrier fell, ready for anyone to take", () => {
		board.act("p7", SAFE);
		board.release("p7", { x: 20, z: 5 });
		expect(board.act("p8", { x: 20, z: 5 }).action).toBe("pickup");
	});

	it("resets one district without touching another", () => {
		board.act("p7", SAFE);
		board.act("p7", VAN);
		board.act("p8", { x: 500, z: 0 });
		board.resetDistrict(0);
		expect(board.all()[0].state).toBe("home");
		expect(board.carriedBy("p8")?.id).toBe(3);
	});

	it("lets only teammates lift someone who is down, one carrier at a time", () => {
		board.add({ id: 9, district: 0, kind: "person", home: { x: 20, z: 0 }, van: VAN, team: "a", fighterId: "f" });
		expect(board.act("p7", { x: 20, z: 0 }, "b").action).toBe("none");
		expect(board.act("p7", { x: 20, z: 0 }, "a").item?.id).toBe(9);
		expect(board.act("p8", { x: 20, z: 0 }, "a").action).toBe("none");
		expect(board.act("p7", VAN, "a").action).toBe("deliver");
	});

	it("finishes a round on loot alone, and forgets people when it resets", () => {
		board.add({ id: 9, district: 0, kind: "person", home: SAFE, van: VAN, team: "a", fighterId: "f" });
		for (const spot of [SAFE, BAY]) {
			board.act("p7", spot);
			board.act("p7", VAN);
		}
		expect(board.allDelivered(0)).toBe(true);
		board.resetDistrict(0);
		expect(board.get(9)).toBeUndefined();
	});

	it("keeps carriers slower than walkers", () => {
		expect(CARRY_SPEED).toBeLessThan(WALK_SPEED);
		expect(resolveAction(false, 0, undefined)).toBe("none");
	});
});

describe("RemoteGuard", () => {
	it("drops a flood, recovers, and keeps players separate", () => {
		const guard = new RemoteGuard();
		let allowed = 0;
		for (let i = 0; i < 100; i++) if (guard.allow(1, "Action", 0)) allowed++;
		expect(allowed).toBe(12);
		expect(guard.allow(2, "Action", 0)).toBe(true);
		expect(guard.allow(1, "Action", 1)).toBe(true);
	});
});
