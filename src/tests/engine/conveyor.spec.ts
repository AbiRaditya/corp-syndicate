/**
 * Conveyor behavior: capacity, spacing compression, handoff, backpressure,
 * and merge contention — the emergent belt mechanics the whole game leans on.
 */

import { CONVEYOR_CELL_CAPACITY, ITEM_SPACING } from "shared/constants";
import { Direction, ItemType, MachineState, NodeKind } from "shared/types";
import { expect, describe, it } from "../framework";
import { DeliveryRecorder, feedBack, saturate, tickGrid } from "../helpers/engine";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { Conveyor } from "server/factory/nodes/Conveyor";
import { DeliveryTerminal } from "server/factory/nodes/DeliveryTerminal";

const E = Direction.East;
const W = Direction.West;
const S = Direction.South;

function beltAt(grid: FactoryGrid, x: number, z: number, rot = E): Conveyor {
	return grid.place(NodeKind.Conveyor, { x, z }, rot) as Conveyor;
}

describe("Conveyor", () => {
	it("accepts an item through its Back port when empty", () => {
		const grid = new FactoryGrid();
		const belt = beltAt(grid, 0, 0);
		expect(feedBack(belt, ItemType.FerriteOre)).toBe(true);
		expect(belt.packItems().size()).toBe(2); // one item = [type, pos]
	});

	it("refuses items entering through its Forward side", () => {
		const grid = new FactoryGrid();
		const belt = beltAt(grid, 0, 0);
		// Travelling West enters an East-facing belt through its Forward port.
		expect(belt.canAccept(ItemType.FerriteOre, W)).toBe(false);
	});

	it("advances items at speed × dt and hands off at the boundary", () => {
		const grid = new FactoryGrid();
		const a = beltAt(grid, 0, 0);
		const b = beltAt(grid, 1, 0);
		expect(feedBack(a, ItemType.FerriteOre)).toBe(true);

		// speed 1.5 cells/s at 10 Hz → 0.15/tick; needs ceil(1/0.15)=7 ticks to reach pos 1.
		tickGrid(grid, 6);
		expect(a.packItems().size()).toBe(2); // still holding, pos < 1
		tickGrid(grid, 1);
		expect(a.isEmpty()).toBe(true); // handed off
		expect(b.packItems()[0]).toBe(ItemType.FerriteOre as number);
	});

	it("caps at floor(1/ITEM_SPACING) items per cell", () => {
		const grid = new FactoryGrid();
		const belt = beltAt(grid, 0, 0);
		saturate(belt, grid, ItemType.FerriteOre);
		expect(belt.packItems().size()).toBe(CONVEYOR_CELL_CAPACITY * 2);
		// A saturated belt refuses further items.
		expect(belt.canAccept(ItemType.FerriteOre, Direction.East)).toBe(false);
	});

	it("compresses followers against a blocked front item (backpressure)", () => {
		const grid = new FactoryGrid();
		const a = beltAt(grid, 0, 0);
		const b = beltAt(grid, 1, 0);
		// Fully saturate b so nothing drains it during this test.
		saturate(b, grid, ItemType.FerriteOre);

		feedBack(a, ItemType.FerriteIngot);
		tickGrid(grid, 10);
		feedBack(a, ItemType.FerriteIngot); // second item compresses behind the first
		expect(a.packItems().size()).toBe(4); // 2 items

		tickGrid(grid, 40);
		// Front of a sits at 1 (blocked handoff), follower compressed at 1 - spacing.
		const packed = a.packItems();
		expect(packed[1]).toBeCloseTo(1, 4);
		expect(packed[3]).toBeCloseTo(1 - ITEM_SPACING, 4);
		expect(a.state).toBe(MachineState.Blocked);
		// b's front never left (nothing downstream).
		expect(b.packItems()[1]).toBeCloseTo(1, 4);
	});

	it("lets a freed slot refill within one tick of downstream accepting", () => {
		const grid = new FactoryGrid();
		const a = beltAt(grid, 0, 0);
		const b = beltAt(grid, 1, 0);
		// Fully jam b (front parked at boundary, cell full).
		saturate(b, grid, ItemType.FerriteOre);
		feedBack(a, ItemType.FerriteIngot);
		tickGrid(grid, 10);
		expect(a.packItems()[1]!).toBeCloseTo(1, 3); // a's front stuck at boundary
		expect(a.state).toBe(MachineState.Blocked);

		// Give b a downstream belt: consumers tick first, so a makes progress same tick.
		beltAt(grid, 2, 0);
		tickGrid(grid, 1);
		expect(a.isEmpty()).toBe(true);
	});

	it("arbitrates two merges by spacing, follower parks behind leader", () => {
		const grid = new FactoryGrid();
		const main = beltAt(grid, 0, 0, E); // accepts Back/Left/Right ports
		// A belt sitting NORTH of main, facing South, feeds main's Left port.
		const side = beltAt(grid, 0, -1, S);
		expect(feedBack(main, ItemType.FerriteOre)).toBe(true);
		expect(feedBack(side, ItemType.FerriteIngot)).toBe(true);

		tickGrid(grid, 10);
		expect(main.packItems().size()).toBe(4); // merged: two items on main
		const followerPos = main.packItems()[3];
		// Follower entered at pos 0 behind the leader — never ahead of it.
		expect(followerPos).toBeLessThan(main.packItems()[1]);
	});

	it("keeps end-of-line throughput within speed / spacing per second", () => {
		const grid = new FactoryGrid();
		beltAt(grid, 0, 0);
		beltAt(grid, 1, 0);
		beltAt(grid, 2, 0);
		const recorder = new DeliveryRecorder();
		const terminal = grid.place(NodeKind.DeliveryTerminal, { x: 3, z: 0 }, Direction.North) as DeliveryTerminal;
		terminal.setDeliveryHandler(recorder.handler);

		const source = grid.getNodeAt({ x: 0, z: 0 }) as Conveyor;
		for (let t = 0; t < 200; t++) {
			if (t % 2 === 0) feedBack(source, t % 4 === 0 ? ItemType.FerriteOre : ItemType.FerriteIngot);
			tickGrid(grid, 1);
		}
		// Handoff granularity quantizes throughput below the raw speed/spacing rate;
		// assert meaningful flow happened and was rate-bounded (not unlimited).
		expect(recorder.total()).toBeGreaterThan(30);
		expect(recorder.total()).toBeLessThanOrEqual(90);
	});
});
