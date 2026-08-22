/**
 * Extractor: generates one raw material at a fixed interval, determined by the
 * map resource node it was placed on (carried in schema.config.extractedItem).
 *
 * Backpressure: when the small output buffer is full the extraction timer
 * freezes at its threshold (state = Blocked) instead of overproducing, so a
 * stalled belt deterministically halts the whole upstream chain.
 */

import { TICKS_PER_SECOND } from "shared/constants";
import { ItemType, MachineState, PlacedNodeSchema, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward];
const NO_SIDES: ReadonlyArray<PortSide> = [];
const OUTPUT_BUFFER_CAP = 2;

export class Extractor extends FactoryNode {
	public readonly extractedItem: ItemType;
	private readonly intervalTicks: number;
	private elapsedTicks = 0;
	private outputBuffer = 0;

	constructor(schema: PlacedNodeSchema) {
		super(schema);
		this.extractedItem = schema.config?.extractedItem ?? ItemType.FerriteOre;
		const interval = schema.config?.extractInterval ?? 2;
		this.intervalTicks = math.max(1, math.floor(interval * TICKS_PER_SECOND + 0.5));
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return NO_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	public canAccept(): boolean {
		return false;
	}

	public accept(): void {
		error("Extractor cannot accept items");
	}

	public tick(): void {
		// Drain the buffer onto the belt first; downstream nodes already ticked.
		while (this.outputBuffer > 0 && this.tryPush(PortSide.Forward, this.extractedItem)) {
			this.outputBuffer--;
		}

		if (this.outputBuffer >= OUTPUT_BUFFER_CAP) {
			this.state = MachineState.Blocked;
			return; // Timer frozen: extraction halts under backpressure.
		}

		this.elapsedTicks++;
		if (this.elapsedTicks >= this.intervalTicks) {
			this.elapsedTicks = 0;
			this.outputBuffer++;
		}
		this.state = MachineState.Processing;
	}

	/** Internal state for hashing: timer + buffer. */
	public debugBuffers(): string {
		return `e${this.elapsedTicks},o${this.outputBuffer}`;
	}
}
