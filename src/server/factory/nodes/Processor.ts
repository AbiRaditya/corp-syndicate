/**
 * Processor: transforms exactly one input item type into one output item type
 * over a fixed duration. Duration is converted to whole ticks at construction,
 * so every craft takes an identical, predictable number of simulation steps.
 *
 * State machine: Starved → Processing → (Blocked) → Starved.
 */

import { TICKS_PER_SECOND } from "shared/constants";
import { PROCESSOR_RECIPES, ProcessorRecipe } from "shared/recipes";
import { Direction, ItemType, MachineState, PlacedNodeSchema, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward];
const INPUT_BUFFER_CAP = 4;
const OUTPUT_BUFFER_CAP = 4;

export class Processor extends FactoryNode {
	public readonly recipe: ProcessorRecipe;
	private readonly durationTicks: number;
	private inputBuffer = 0;
	private outputBuffer = 0;
	private ticksRemaining = 0;
	/** True while a finished craft is held inside the machine waiting for buffer space. */
	private holdingFinished = false;

	constructor(schema: PlacedNodeSchema) {
		super(schema);
		this.recipe = PROCESSOR_RECIPES[schema.config?.recipeId ?? 0];
		this.durationTicks = math.max(1, math.floor(this.recipe.duration * TICKS_PER_SECOND + 0.5));
		this.state = MachineState.Starved;
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	public canAccept(itemType: ItemType, travelDir: Direction): boolean {
		return this.isInputDir(travelDir) && itemType === this.recipe.input && this.inputBuffer < INPUT_BUFFER_CAP;
	}

	public accept(): void {
		this.inputBuffer++;
	}

	public tick(): void {
		// 1. Drain finished goods downstream (downstream nodes already ticked this step).
		while (this.outputBuffer > 0 && this.tryPush(PortSide.Forward, this.recipe.output)) {
			this.outputBuffer--;
		}

		// 2. A craft stuck inside the machine moves to the buffer as soon as space frees.
		if (this.holdingFinished) {
			if (this.outputBuffer >= OUTPUT_BUFFER_CAP) {
				this.state = MachineState.Blocked;
				return;
			}
			this.outputBuffer++;
			this.holdingFinished = false;
		}

		// 3. Run the craft timer.
		if (this.ticksRemaining > 0) {
			this.ticksRemaining--;
			if (this.ticksRemaining === 0) {
				if (this.outputBuffer < OUTPUT_BUFFER_CAP) {
					this.outputBuffer++;
				} else {
					this.holdingFinished = true;
					this.state = MachineState.Blocked;
					return;
				}
			} else {
				this.state = MachineState.Processing;
				return;
			}
		}

		// 4. Start the next craft if an input is available.
		if (this.inputBuffer > 0) {
			this.inputBuffer--;
			this.ticksRemaining = this.durationTicks;
			this.state = MachineState.Processing;
		} else {
			this.state = MachineState.Starved;
		}
	}

	/** Internal state for hashing: buffers, timer, latch. */
	public debugBuffers(): string {
		return `i${this.inputBuffer},o${this.outputBuffer},t${this.ticksRemaining},h${this.holdingFinished ? 1 : 0}`;
	}
}
