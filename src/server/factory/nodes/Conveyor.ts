/**
 * Conveyor: a one-cell directed transport segment. Chains of conveyor cells
 * form belts; merges happen naturally because side ports accept items.
 *
 * Items are NOT physical objects. Each is a (type, pos) pair where pos ∈ [0, 1]
 * is the normalized distance along the cell. Per tick every item advances by
 * speed × dt, clamped so it never closes within ITEM_SPACING of the item ahead.
 * The front item is handed to the downstream node once it reaches pos = 1; if
 * the downstream node refuses, the item parks at 1 and everything behind
 * compresses against it — that is the entire "belt backup" mechanic.
 *
 * Capacity  = floor(1 / ITEM_SPACING) items per cell.
 * Max rate  = speed / ITEM_SPACING items per second (quantized to whole ticks).
 */

import { CONVEYOR_CELL_CAPACITY, CONVEYOR_SPEED, ITEM_SPACING } from "shared/constants";
import { Direction, ItemType, MachineState, PackedConveyorItems, PlacedNodeSchema, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

interface ConveyorItem {
	readonly itemType: ItemType;
	pos: number;
}

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back, PortSide.Left, PortSide.Right];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward];

export class Conveyor extends FactoryNode {
	public readonly speed: number;
	/** Index 0 is the front of the belt (largest pos). */
	private readonly items = new Array<ConveyorItem>();

	constructor(schema: PlacedNodeSchema) {
		super(schema);
		this.speed = schema.config?.speed ?? CONVEYOR_SPEED;
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	public canAccept(itemType: ItemType, travelDir: Direction): boolean {
		if (!this.isInputDir(travelDir)) return false;
		if (this.items.size() >= CONVEYOR_CELL_CAPACITY) return false;
		const last = this.items[this.items.size() - 1];
		// The entry point (pos 0) must be clear by one spacing.
		return last === undefined || last.pos >= ITEM_SPACING;
	}

	public accept(itemType: ItemType): void {
		this.items.push({ itemType, pos: 0 });
	}

	public tick(dt: number): void {
		const count = this.items.size();
		if (count === 0) {
			this.state = MachineState.Idle;
			return;
		}

		// Advance front-to-back; each item is limited by the one ahead of it.
		for (let i = 0; i < count; i++) {
			const item = this.items[i];
			const limit = i === 0 ? 1 : this.items[i - 1].pos - ITEM_SPACING;
			const advanced = item.pos + this.speed * dt;
			item.pos = math.max(item.pos, math.min(advanced, limit));
		}

		// Hand the front item over once it reaches the end of the cell.
		const front = this.items[0];
		if (front.pos >= 1 && this.tryPush(PortSide.Forward, front.itemType)) {
			this.items.shift();
		}

		this.state = this.items.size() > 0 && this.items[0].pos >= 1 ? MachineState.Blocked : MachineState.Processing;
	}

	/** Flat [type, pos, type, pos, ...] array for snapshot replication, front first. */
	public packItems(): PackedConveyorItems {
		const packed = new Array<number>();
		for (const item of this.items) {
			packed.push(item.itemType);
			packed.push(item.pos);
		}
		return packed;
	}

	public isEmpty(): boolean {
		return this.items.size() === 0;
	}

	/** Internal state for hashing: item type/pos pairs, front first. */
	public debugBuffers(): string {
		const parts = new Array<string>();
		for (const item of this.items) {
			parts.push(`${item.itemType}@${"%.4f".format(item.pos)}`);
		}
		return parts.join(",");
	}
}
