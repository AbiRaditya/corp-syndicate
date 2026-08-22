/**
 * Engine spec helpers shared by the headless suites.
 */

import type { Direction, ItemType } from "shared/types";
import { Simulation } from "server/factory/Simulation";
import type { FactoryGrid } from "server/factory/FactoryGrid";
import type { FactoryNode } from "server/factory/nodes/NodeBase";
import { CONVEYOR_CELL_CAPACITY } from "shared/constants";
import type { Conveyor } from "server/factory/nodes/Conveyor";

/** Advance a grid exactly `ticks` simulation steps. */
export function tickGrid(grid: FactoryGrid, ticks: number): void {
	const sim = new Simulation([grid]);
	for (let i = 0; i < ticks; i++) sim.stepOnce();
}

/** An item travelling in the node's own rotation direction enters its Back port. */
export function travelEnteringBack(node: FactoryNode): Direction {
	return node.rotation;
}

/** Offer one item to the node's Back port (must be accepted). */
export function feedBack(node: FactoryNode, item: ItemType): boolean {
	const dir = travelEnteringBack(node);
	if (!node.canAccept(item, dir)) return false;
	node.accept(item, dir);
	return true;
}

/** Count items delivered per type through a recording sink callback set. */
export class DeliveryRecorder {
	public readonly counts = new Map<ItemType, number>();
	public readonly handler = (itemType: ItemType, count: number) => {
		this.counts.set(itemType, (this.counts.get(itemType) ?? 0) + count);
	};
	public total(): number {
		let sum = 0;
		for (const [, c] of this.counts) sum += c;
		return sum;
	}
}

/** Fill a belt cell to hard capacity (items advance between accepts). */
export function saturate(belt: Conveyor, grid: FactoryGrid, itemType: ItemType): void {
	for (let i = 0; i < CONVEYOR_CELL_CAPACITY; i++) {
		if (!belt.canAccept(itemType, belt.rotation)) error("saturate: belt refused unexpectedly");
		(belt as FactoryNode).accept(itemType, belt.rotation);
		tickGrid(grid, 3);
	}
	tickGrid(grid, 10);
}
