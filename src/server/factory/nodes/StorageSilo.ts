/**
 * StorageSilo: buffer node. Accepts any item up to a large capacity,
 * pushes oldest-first toward its Forward port — smooths bursts and lets
 * munitions lines keep turrets fed through supply hiccups.
 */

import { Direction, ItemType, MachineState, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back, PortSide.Left, PortSide.Right];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward];
const SILO_CAP = 40;

export class StorageSilo extends FactoryNode {
	private readonly queue = new Array<ItemType>();

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	public canAccept(_itemType: ItemType, travelDir: Direction): boolean {
		return this.isInputDir(travelDir) && this.queue.size() < SILO_CAP;
	}

	public accept(itemType: ItemType): void {
		this.queue.push(itemType);
	}

	public tick(): void {
		if (this.queue.size() === 0) {
			this.state = MachineState.Idle;
			return;
		}
		const front = this.queue[0];
		if (this.tryPush(PortSide.Forward, front)) {
			this.queue.remove(0);
			this.state = MachineState.Processing;
		} else {
			this.state = MachineState.Blocked;
		}
	}

	/** Stored counts per type, ascending type order — deterministic text. */
	public debugBuffers(): string {
		const counts = new Map<ItemType, number>();
		for (const item of this.queue) counts.set(item, (counts.get(item) ?? 0) + 1);
		const keys = new Array<ItemType>();
		for (const [k] of counts) keys.push(k);
		keys.sort((a, b) => (a < b ? true : false));
		let text = "";
		for (const k of keys) text += `${k}:${counts.get(k)};`;
		return text;
	}
}
