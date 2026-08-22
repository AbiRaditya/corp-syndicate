/**
 * OverflowValve: items always take the primary (Forward) exit; the overflow
 * exits (Left, then Right) are used only when the primary path refuses the
 * item — i.e. the downstream belt or machine has reached capacity. This is
 * the pressure-relief gate that stops one full belt from backing up an
 * entire production chain.
 */

import { Direction, ItemType, MachineState, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward, PortSide.Left, PortSide.Right];
const OVERFLOW_ORDER: ReadonlyArray<PortSide> = [PortSide.Left, PortSide.Right];

export class OverflowValve extends FactoryNode {
	private latched: ItemType | undefined;

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	public canAccept(itemType: ItemType, travelDir: Direction): boolean {
		return this.isInputDir(travelDir) && this.latched === undefined;
	}

	public accept(itemType: ItemType): void {
		this.latched = itemType;
	}

	public tick(): void {
		if (this.latched === undefined) {
			this.state = MachineState.Idle;
			return;
		}
		// Primary first; overflow only on refusal.
		if (this.tryPush(PortSide.Forward, this.latched)) {
			this.latched = undefined;
			this.state = MachineState.Processing;
			return;
		}
		for (const side of OVERFLOW_ORDER) {
			if (this.tryPush(side, this.latched)) {
				this.latched = undefined;
				this.state = MachineState.Processing;
				return;
			}
		}
		this.state = MachineState.Blocked;
	}

	/** Internal state for hashing. */
	public debugBuffers(): string {
		return `l${this.latched === undefined ? -1 : this.latched}`;
	}
}
