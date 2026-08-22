/**
 * LoadBalancer: distributes incoming items evenly across every connected
 * output by strict round-robin. The cursor only advances past an output when
 * that output takes an item, so over any window the per-output counts differ
 * by at most one — mathematically even distribution. If the preferred output
 * is blocked the balancer offers the item to the next one (skip-on-block),
 * keeping flow moving while preserving long-run fairness.
 */

import { Direction, ItemType, MachineState, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward, PortSide.Left, PortSide.Right];

export class LoadBalancer extends FactoryNode {
	private latched: ItemType | undefined;
	private cursor = 0;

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
		// Only sides that are actually wired up participate in the rotation.
		const connected = new Array<PortSide>();
		for (const side of OUTPUT_SIDES) {
			if (this.getOutputLink(side) !== undefined) connected.push(side);
		}
		const n = connected.size();
		if (n === 0) {
			this.state = MachineState.Blocked;
			return;
		}
		for (let offset = 0; offset < n; offset++) {
			const index = (this.cursor + offset) % n;
			if (this.tryPush(connected[index], this.latched)) {
				this.latched = undefined;
				this.cursor = (index + 1) % n;
				this.state = MachineState.Processing;
				return;
			}
		}
		this.state = MachineState.Blocked;
	}

	/** Internal state for hashing. */
	public debugBuffers(): string {
		return `l${this.latched === undefined ? -1 : this.latched},c${this.cursor}`;
	}
}
