import { beforeEach, describe, expect, it } from "../framework";
import { RemoteGuard } from "server/services/RemoteGuard";
import { LootBoard } from "shared/carry/carryRules";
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
		expect(board.take("p7", 1, { x: SAFE.x + PICKUP_REACH + 1, z: 0 }).action).toBe("none");
		expect(board.take("p7", 1, { x: SAFE.x + PICKUP_REACH, z: 0 }).action).toBe("pickup");
		expect(board.carriedBy("p7")?.id).toBe(1);
	});

	it("reaches nothing through a ceiling, and puts things down on the floor one stands on", () => {
		const upstairs = { x: SAFE.x, z: SAFE.z, y: 18 };
		expect(board.take("p7", 1, upstairs).action).toBe("none");
		board.take("p7", 1, SAFE);
		expect(board.release("p7", upstairs)?.position.y).toBe(18);
		expect(board.take("p8", 1, SAFE).action).toBe("none");
		// A step or a slope in between is no other floor.
		expect(board.take("p8", 1, { ...upstairs, y: 14 }).action).toBe("pickup");
		// The trunk is down in the street.
		expect(board.deliver("p8", { ...VAN, y: 18 }).action).toBe("none");
		expect(board.deliver("p8", VAN).action).toBe("deliver");
	});

	it("lets nobody take an item someone else is holding", () => {
		board.take("p7", 1, SAFE);
		expect(board.take("p8", 1, SAFE).action).toBe("none");
		expect(board.carriedBy("p8")).toBeUndefined();
	});

	it("holds one item at a time", () => {
		board.take("p7", 1, SAFE);
		expect(board.take("p7", 2, BAY).action).toBe("none");
		expect(board.release("p7", BAY)?.position).toEqual(BAY);
		expect(board.take("p7", 2, BAY).action).toBe("pickup");
	});

	it("delivers only at the right van, and only once", () => {
		board.take("p7", 1, SAFE);
		expect(board.deliver("p7", { x: 400, z: 0 }).action).toBe("none");
		expect(board.deliver("p7", { x: VAN_REACH + 0.1, z: 0 }).action).toBe("none");
		expect(board.deliver("p7", { x: VAN_REACH, z: 0 }).action).toBe("deliver");
		expect(board.deliver("p7", VAN).action).toBe("none");
		expect(board.take("p7", 1, VAN).action).toBe("none");
	});

	it("drops where the carrier fell, ready for anyone to take", () => {
		board.take("p7", 1, SAFE);
		board.release("p7", { x: 20, z: 5 });
		expect(board.take("p8", 1, { x: 20, z: 5 }).action).toBe("pickup");
	});

	it("returns dropped loot to where it was taken from, and only dropped loot", () => {
		board.take("p7", 1, SAFE);
		expect(board.returnHome(1)).toBeUndefined();
		board.release("p7", { x: 20, z: 5 });
		expect(board.returnHome(1)?.position).toEqual(SAFE);
		expect(board.take("p8", 1, SAFE).action).toBe("pickup");
	});

	it("stays locked until the raid lets one side take it", () => {
		board.allow(0, "locked");
		expect(board.take("p7", 1, SAFE, "raiders").action).toBe("none");
		board.allow(0, "raiders");
		expect(board.take("p8", 1, SAFE, "neighbours").action).toBe("none");
		expect(board.take("p7", 1, SAFE, "raiders").action).toBe("pickup");
	});

	it("lets only teammates lift someone who is down, one carrier at a time", () => {
		const lying = { x: 20, z: 0 };
		board.add({ id: 9, district: 0, kind: "person", home: lying, van: VAN, team: "a", fighterId: "f" });
		expect(board.take("p7", 9, lying, "b").action).toBe("none");
		expect(board.take("p7", 9, lying, "a").item?.id).toBe(9);
		expect(board.take("p8", 9, lying, "a").action).toBe("none");
		expect(board.deliver("p7", VAN).action).toBe("deliver");
	});

	it("keeps carriers slower than walkers", () => {
		expect(CARRY_SPEED).toBeLessThan(WALK_SPEED);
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
