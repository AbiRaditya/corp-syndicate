/**
 * Programmable logistics: SmartSplitter rule matching + strict latching,
 * OverflowValve primary-first semantics, LoadBalancer even distribution.
 */

import { Direction, ItemType, NodeKind, PortSide } from "shared/types";
import { expect, describe, it } from "../framework";
import { DeliveryRecorder, feedBack, saturate, tickGrid } from "../helpers/engine";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { SmartSplitter } from "server/factory/nodes/SmartSplitter";
import { OverflowValve } from "server/factory/nodes/OverflowValve";
import { LoadBalancer } from "server/factory/nodes/LoadBalancer";
import { DeliveryTerminal } from "server/factory/nodes/DeliveryTerminal";
import { Conveyor } from "server/factory/nodes/Conveyor";

const E = Direction.East;
const N = Direction.North;

describe("SmartSplitter", () => {
	it("routes by first matching rule, else default side", () => {
		const grid = new FactoryGrid();
		const splitter = grid.place(NodeKind.SmartSplitter, { x: 0, z: 0 }, E, {
			rules: [{ itemType: ItemType.FerriteIngot, side: PortSide.Left }],
			defaultSide: PortSide.Forward,
		}) as SmartSplitter;

		// Forward (east) and Left (north) exits.
		grid.place(NodeKind.DeliveryTerminal, { x: 1, z: 0 }, N);
		grid.place(NodeKind.DeliveryTerminal, { x: 0, z: -1 }, N);

		const recorderForward = new DeliveryRecorder();
		const terminalFwd = grid.getNodeAt({ x: 1, z: 0 }) as DeliveryTerminal;
		const recorderLeft = new DeliveryRecorder();
		const terminalLeft = grid.getNodeAt({ x: 0, z: -1 }) as DeliveryTerminal;
		// One shared handler per terminal; record which type landed where via separate counters.
		terminalFwd.setDeliveryHandler(recorderForward.handler);
		terminalLeft.setDeliveryHandler(recorderLeft.handler);

		expect(feedBack(splitter, ItemType.FerriteIngot)).toBe(true);
		tickGrid(grid, 2);
		expect(recorderLeft.total()).toBe(1);
		expect(recorderForward.total()).toBe(0);

		expect(feedBack(splitter, ItemType.FerriteOre)).toBe(true); // no rule → default
		tickGrid(grid, 2);
		expect(recorderForward.total()).toBe(1);
	});

	it("waits (strict) when the chosen exit is blocked, without rerouting", () => {
		const grid = new FactoryGrid();
		const splitter = grid.place(NodeKind.SmartSplitter, { x: 0, z: 0 }, E, {
			rules: [{ itemType: ItemType.FerriteIngot, side: PortSide.Left }],
			defaultSide: PortSide.Forward,
		}) as SmartSplitter;
		// Left exit leads to a dead-end belt (no downstream) — permanently jammed.
		const deadEnd = grid.place(NodeKind.Conveyor, { x: 0, z: -1 }, Direction.North) as Conveyor;
		saturate(deadEnd, grid, ItemType.RawSilica);

		feedBack(splitter, ItemType.FerriteIngot);
		tickGrid(grid, 10);
		expect(splitter.debugBuffers()).toContain(`l${ItemType.FerriteIngot}`); // still latched

		// A default-side item must NOT overtake while the latch holds.
		expect(splitter.canAccept(ItemType.FerriteOre, E)).toBe(false);
	});
});

describe("OverflowValve", () => {
	it("always prefers primary; overflow only on primary refusal", () => {
		const grid = new FactoryGrid();
		const valve = grid.place(NodeKind.OverflowValve, { x: 0, z: 0 }, E) as OverflowValve;
		const recorderPrimary = new DeliveryRecorder();
		const recorderOverflow = new DeliveryRecorder();
		const tPrimary = grid.place(NodeKind.DeliveryTerminal, { x: 1, z: 0 }, N) as DeliveryTerminal;
		// Overflow side (Right of an East-facing valve) is south.
		const tOverflow = grid.place(NodeKind.DeliveryTerminal, { x: 0, z: 1 }, N) as DeliveryTerminal;
		tPrimary.setDeliveryHandler(recorderPrimary.handler);
		tOverflow.setDeliveryHandler(recorderOverflow.handler);

		for (let i = 0; i < 5; i++) {
			expect(feedBack(valve, ItemType.Microchip)).toBe(true);
			tickGrid(grid, 2);
		}
		expect(recorderPrimary.total()).toBe(5);
		expect(recorderOverflow.total()).toBe(0);
	});

	it("spills to overflow while primary is saturated", () => {
		const grid = new FactoryGrid();
		const valve = grid.place(NodeKind.OverflowValve, { x: 0, z: 0 }, E) as OverflowValve;
		const recorderOverflow = new DeliveryRecorder();
		const tOverflow = grid.place(NodeKind.DeliveryTerminal, { x: 0, z: 1 }, N) as DeliveryTerminal;
		tOverflow.setDeliveryHandler(recorderOverflow.handler);
		// Primary leads into a jammed single belt with no downstream.
		const jam = grid.place(NodeKind.Conveyor, { x: 1, z: 0 }, E) as Conveyor;
		feedBack(jam, ItemType.RawSilica);

		for (let i = 0; i < 5; i++) {
			expect(feedBack(valve, ItemType.Microchip)).toBe(true);
			tickGrid(grid, 3);
		}
		// The jammed belt absorbed exactly one chip before saturating; the rest spilled.
		expect((grid.getNodeAt({ x: 1, z: 0 }) as Conveyor).packItems().size()).toBe(4);
		expect(recorderOverflow.total()).toBe(4);
	});
});

describe("LoadBalancer", () => {
	it("distributes round-robin within one item of even", () => {
		const grid = new FactoryGrid();
		const balancer = grid.place(NodeKind.LoadBalancer, { x: 0, z: 0 }, E) as LoadBalancer;
		const recA = new DeliveryRecorder();
		const recB = new DeliveryRecorder();
		(grid.place(NodeKind.DeliveryTerminal, { x: 1, z: 0 }, N) as DeliveryTerminal).setDeliveryHandler(recA.handler);
		(grid.place(NodeKind.DeliveryTerminal, { x: 0, z: -1 }, N) as DeliveryTerminal).setDeliveryHandler(
			recB.handler,
		);

		for (let i = 0; i < 8; i++) {
			expect(feedBack(balancer, ItemType.FerriteOre)).toBe(true);
			tickGrid(grid, 2);
		}
		expect(math.abs(recA.total() - recB.total())).toBeLessThanOrEqual(1);
		expect(recA.total() + recB.total()).toBe(8);
	});

	it("skips a blocked output without losing fairness long-run", () => {
		const grid = new FactoryGrid();
		const balancer = grid.place(NodeKind.LoadBalancer, { x: 0, z: 0 }, E) as LoadBalancer;
		const recAlive = new DeliveryRecorder();
		(grid.place(NodeKind.DeliveryTerminal, { x: 1, z: 0 }, N) as DeliveryTerminal).setDeliveryHandler(
			recAlive.handler,
		);
		// North output dead-ends into a fully saturated belt.
		const dead = grid.place(NodeKind.Conveyor, { x: 0, z: -1 }, N) as Conveyor;
		saturate(dead, grid, ItemType.RawSilica);

		for (let i = 0; i < 6; i++) {
			expect(feedBack(balancer, ItemType.FerriteOre)).toBe(true);
			tickGrid(grid, 2);
		}
		expect(recAlive.total()).toBe(6); // everything routed to the live exit
	});
});
