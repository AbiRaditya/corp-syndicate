/**
 * M1 gates: multi-plot determinism — one heartbeat over several grids must
 * behave identically to isolated grids, and plot edits never disturb
 * neighbors.
 */

import { Direction, NodeKind } from "shared/types";
import { describe, expect, it } from "../framework";
import { tickGrid } from "../helpers/engine";
import { hashGrid } from "../helpers/stateHash";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { Simulation } from "server/factory/Simulation";

function beltChain(grid: FactoryGrid, x0: number, z: number, length: number): void {
	for (let i = 0; i < length; i++) grid.place(NodeKind.Conveyor, { x: x0 + i, z }, Direction.East);
	grid.place(NodeKind.DeliveryTerminal, { x: x0 + length, z }, Direction.North);
}

describe("Multi-plot simulation", () => {
	it("ticks all plots in one heartbeat with identical results to isolated ticking", () => {
		const a = new FactoryGrid();
		const b = new FactoryGrid();
		beltChain(a, 0, 0, 4);
		beltChain(b, 2, 2, 6);

		const shared = new Simulation([a, b]);
		for (let i = 0; i < 500; i++) shared.stepOnce();

		// Independent reference run of the same layouts, same total ticks.
		const refA = new FactoryGrid();
		beltChain(refA, 0, 0, 4);
		const refB = new FactoryGrid();
		beltChain(refB, 2, 2, 6);
		tickGrid(refA, 500);
		tickGrid(refB, 500);

		expect(hashGrid(a)).toBe(hashGrid(refA));
		expect(hashGrid(b)).toBe(hashGrid(refB));
	});

	it("keeps plot edits from disturbing a neighbor's hash trajectory", () => {
		const a = new FactoryGrid();
		const b = new FactoryGrid();
		beltChain(a, 0, 0, 3);
		beltChain(b, 0, 0, 3);

		const shared = new Simulation([a, b]);
		for (let i = 0; i < 100; i++) shared.stepOnce();

		// Mutate plot b heavily.
		b.place(NodeKind.Extractor, { x: 10, z: 10 }, Direction.East);
		for (let i = 0; i < 100; i++) shared.stepOnce();

		expect(hashGrid(b)).toBeDefined();
		// a's hash continues from where it was (steady state) — unchanged by b.
		const aRef = new FactoryGrid();
		beltChain(aRef, 0, 0, 3);
		const refSim = new Simulation([aRef]);
		for (let i = 0; i < 200; i++) refSim.stepOnce();
		expect(hashGrid(a)).toBe(hashGrid(aRef));
	});
});
