/**
 * Assembler ratio enforcement, atomic consumption, and the BLOCKED state —
 * the bottleneck-identification mechanics.
 */

import { Direction, ItemType, MachineState, NodeKind } from "shared/types";
import { expect, describe, it } from "../framework";
import { feedBack, tickGrid } from "../helpers/engine";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { Assembler } from "server/factory/nodes/Assembler";

const E = Direction.East;

function assembler(grid: FactoryGrid): Assembler {
	return grid.place(NodeKind.Assembler, { x: 0, z: 0 }, E, { recipeId: 0 }) as Assembler;
}

describe("Assembler", () => {
	it("refuses a surplus ingredient once its buffer hits 2× recipe count", () => {
		const grid = new FactoryGrid();
		const a = assembler(grid);
		// Recipe 0 needs 2 wafers + 1 ingot → wafer cap 4, ingot cap 2.
		for (let i = 0; i < 4; i++) expect(feedBack(a, ItemType.SilicaWafer)).toBe(true);
		expect(feedBack(a, ItemType.SilicaWafer)).toBe(false); // surplus refused at the port
		expect(feedBack(a, ItemType.FerriteIngot)).toBe(true);
	});

	it("never consumes until every ingredient is present at exact counts", () => {
		const grid = new FactoryGrid();
		const a = assembler(grid);
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.FerriteIngot);
		tickGrid(grid, 5);
		expect(a.debugBuffers()).toContain("4=1"); // wafer still buffered
		expect(a.state).toBe(MachineState.Starved);
	});

	it("consumes atomically and emits after exactly duration ticks", () => {
		const grid = new FactoryGrid();
		const a = assembler(grid);
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.FerriteIngot);

		tickGrid(grid, 1); // start craft
		expect(a.debugBuffers()).toContain("4=0"); // wafers consumed
		expect(a.debugBuffers()).toContain("3=0"); // ingots consumed
		expect(a.state).toBe(MachineState.Processing);

		tickGrid(grid, 39); // recipe is 4s = 40 ticks
		expect(a.getOutputBufferCount()).toBe(0);
		tickGrid(grid, 1);
		expect(a.getOutputBufferCount()).toBe(1);
	});

	it("goes BLOCKED when the output cannot leave and recovers when it can", () => {
		const grid = new FactoryGrid();
		const a = assembler(grid);
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.FerriteIngot);
		tickGrid(grid, 41); // finish one craft; output buffer holds it (no downstream)
		// Fill remaining output buffer capacity with direct crafts.
		for (let i = 0; i < 4; i++) {
			feedBack(a, ItemType.SilicaWafer);
			feedBack(a, ItemType.SilicaWafer);
			feedBack(a, ItemType.FerriteIngot);
			tickGrid(grid, 40);
		}
		// Buffer cap is 4; next finished craft must be held inside → BLOCKED.
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.SilicaWafer);
		feedBack(a, ItemType.FerriteIngot);
		tickGrid(grid, 40);
		expect(a.state).toBe(MachineState.Blocked);
		expect(a.isHoldingFinished()).toBe(true);

		// Wire a terminal downstream: recovery happens without further crafting inputs.
		grid.place(NodeKind.DeliveryTerminal, { x: 1, z: 0 }, Direction.North);
		tickGrid(grid, 1);
		expect(a.isHoldingFinished()).toBe(false);
	});
});
