/**
 * DeliveryTerminal: the factory's sink. Accepts any item from any side,
 * consumes it instantly, and reports the delivery to the contract system
 * (throughput profiling + contract progress).
 */

import { Direction, ItemType, MachineState, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

export type DeliveryHandler = (itemType: ItemType, count: number) => void;

const ALL_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward, PortSide.Right, PortSide.Back, PortSide.Left];
const NO_SIDES: ReadonlyArray<PortSide> = [];

export class DeliveryTerminal extends FactoryNode {
	private handler: DeliveryHandler | undefined;

	public setDeliveryHandler(handler: DeliveryHandler): void {
		this.handler = handler;
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return ALL_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return NO_SIDES;
	}

	public canAccept(itemType: ItemType, travelDir: Direction): boolean {
		return this.isInputDir(travelDir);
	}

	public accept(itemType: ItemType): void {
		if (this.handler !== undefined) this.handler(itemType, 1);
	}

	public tick(): void {
		this.state = MachineState.Idle;
	}
}
