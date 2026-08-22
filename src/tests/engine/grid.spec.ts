/**
 * Grid mechanics: rotation-aware link resolution, relinking on removal,
 * and the downstream-first deterministic update ordering.
 */

import { Direction, ItemType, NodeKind } from "shared/types";
import { expect, describe, it } from "../framework";
import { DeliveryRecorder, feedBack, tickGrid } from "../helpers/engine";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { Conveyor } from "server/factory/nodes/Conveyor";
import { DeliveryTerminal } from "server/factory/nodes/DeliveryTerminal";
import { PortSide } from "shared/types";

const E = Direction.East;
const S = Direction.South;
const N = Direction.North;

function beltAt(grid: FactoryGrid, x: number, z: number, rot = E): Conveyor {
	return grid.place(NodeKind.Conveyor, { x, z }, rot) as Conveyor;
}

describe("FactoryGrid", () => {
	it("resolves output links only when the neighbor exposes a facing input port", () => {
		const grid = new FactoryGrid();
		const a = beltAt(grid, 0, 0, E);
		const b = beltAt(grid, 1, 0, E);
		const link = a.getOutputLink(PortSide.Forward);
		expect(link).toBeDefined();
		if (link !== undefined) expect(link.target.id).toBe(b.id);

		// Facing away: b's output points east into empty space.
		expect(b.getOutputLink(PortSide.Forward)).toBeUndefined();
	});

	it("respects rotation: a south-facing belt north of a machine feeds its Back port", () => {
		const grid = new FactoryGrid();
		const extractor = grid.place(NodeKind.Extractor, { x: 0, z: 0 }, E);
		const belt = beltAt(grid, 1, 0, S);
		expect(extractor).toBeDefined();
		// Extractor pushes east into the belt; belt accepts (item travels south into Back).
		const link = extractor!.getOutputLink(PortSide.Forward);
		expect(link).toBeDefined();
		if (link !== undefined) expect(link.target.id).toBe(belt.id);
		expect(belt.canAccept(ItemType.FerriteOre, S)).toBe(true);
	});

	it("refuses placement onto occupied cells and reuses nothing about removed ids", () => {
		const grid = new FactoryGrid();
		beltAt(grid, 0, 0);
		expect(grid.canPlace({ x: 0, z: 0 })).toBe(false);
		expect(grid.place(NodeKind.Conveyor, { x: 0, z: 0 }, E)).toBeUndefined();
		const nextIdBefore = grid.getSchemaNextId();
		expect(grid.remove(999)).toBe(false); // unknown id
		expect(grid.getSchemaNextId()).toBe(nextIdBefore);
	});

	it("relinks neighbors when a middle node is removed", () => {
		const grid = new FactoryGrid();
		const a = beltAt(grid, 0, 0, E);
		const b = beltAt(grid, 1, 0, E);
		const c = beltAt(grid, 2, 0, E);
		expect(a.getOutputLink(PortSide.Forward)!.target.id).toBe(b.id);

		grid.remove(b.id);
		expect(a.getOutputLink(PortSide.Forward)).toBeUndefined();
		expect(c.getInputSides().size()).toBe(3); // unchanged, still a belt
		// Replacing b restores the chain.
		const b2 = beltAt(grid, 1, 0, E);
		expect(a.getOutputLink(PortSide.Forward)!.target.id).toBe(b2.id);
	});

	it("orders consumers before producers (downstream-first)", () => {
		const grid = new FactoryGrid();
		const a = beltAt(grid, 0, 0, E);
		const b = beltAt(grid, 1, 0, E);
		const c = beltAt(grid, 2, 0, E);
		grid.place(NodeKind.DeliveryTerminal, { x: 3, z: 0 }, N);

		const order = grid.getUpdateOrder();
		const indexOf = (n: Conveyor) => {
			for (let i = 0; i < order.size(); i++) {
				if (order[i].id === n.id) return i;
			}
			return -1;
		};
		const terminalIndex = indexOf(grid.getNodeAt({ x: 3, z: 0 }) as Conveyor);
		expect(indexOf(c)).toBeLessThan(indexOf(b));
		expect(indexOf(b)).toBeLessThan(indexOf(a));
		expect(terminalIndex).toBeLessThan(indexOf(c)); // sink first of all
	});

	it("is stable: the same layout always yields the same update order", () => {
		const build = () => {
			const grid = new FactoryGrid();
			beltAt(grid, 0, 0, E);
			beltAt(grid, 1, 0, E);
			beltAt(grid, 0, 1, E);
			grid.place(NodeKind.DeliveryTerminal, { x: 2, z: 0 }, N);
			return grid
				.getUpdateOrder()
				.map((n) => n.id)
				.join(",");
		};
		expect(build()).toBe(build());
		expect(build()).toBe(build());
	});

	it("flows end-to-end through a placed chain without any manual wiring", () => {
		const grid = new FactoryGrid();
		const recorder = new DeliveryRecorder();
		const source = beltAt(grid, 0, 0, E);
		beltAt(grid, 1, 0, E);
		const terminal = grid.place(NodeKind.DeliveryTerminal, { x: 2, z: 0 }, N) as DeliveryTerminal;
		terminal.setDeliveryHandler(recorder.handler);

		feedBack(source, ItemType.NeuralProcessor);
		tickGrid(grid, 20);
		expect(recorder.total()).toBe(1);
	});
});
