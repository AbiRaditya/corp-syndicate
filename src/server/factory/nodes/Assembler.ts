/**
 * Assembler: consumes multiple input types at exact recipe ratios and emits a
 * higher-tier product after a fixed duration.
 *
 * State machine:
 *
 *           inputs complete / consume atomically
 *   STARVED ────────────────────────────────────► PROCESSING
 *      ▲                                              │ timer reaches 0
 *      │ output emitted, inputs incomplete            ▼
 *      │◄────────────────────────────┬─── output buffer has space? ──┐
 *      │                             │ no                            │ yes
 *      │                          BLOCKED ◄──────────────────────────┘
 *      │                             │ space frees → emit            (emit, re-check inputs)
 *      └─────────────────────────────┘
 *
 * Ratio enforcement: each ingredient has its own buffer capped at 2× its recipe
 * count. A surplus ingredient is *refused* at the port once its buffer is full,
 * which backs up that ingredient's belt while the machine sits Starved on the
 * deficit ingredient — the bottleneck the spec requires, made visible.
 */

import { TICKS_PER_SECOND } from "shared/constants";
import { ASSEMBLER_RECIPES, AssemblerRecipe } from "shared/recipes";
import { Direction, ItemType, MachineState, PlacedNodeSchema, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back, PortSide.Left, PortSide.Right];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward];
const OUTPUT_BUFFER_CAP = 4;
const INPUT_BUFFER_RATIO = 2;

export class Assembler extends FactoryNode {
	public readonly recipe: AssemblerRecipe;
	private readonly durationTicks: number;
	/** Per-ingredient buffer, capped at INPUT_BUFFER_RATIO × recipe count. */
	private readonly inputBuffers = new Map<ItemType, number>();
	private outputBuffer = 0;
	private ticksRemaining = 0;
	private holdingFinished = false;

	constructor(schema: PlacedNodeSchema) {
		super(schema);
		this.recipe = ASSEMBLER_RECIPES[schema.config?.recipeId ?? 0];
		this.durationTicks = math.max(1, math.floor(this.recipe.duration * TICKS_PER_SECOND + 0.5));
		this.state = MachineState.Starved;
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	private ingredientCap(itemType: ItemType): number {
		for (const input of this.recipe.inputs) {
			if (input.itemType === itemType) return input.count * INPUT_BUFFER_RATIO;
		}
		return 0; // Not part of the recipe: never accepted.
	}

	public canAccept(itemType: ItemType, travelDir: Direction): boolean {
		if (!this.isInputDir(travelDir)) return false;
		return (this.inputBuffers.get(itemType) ?? 0) < this.ingredientCap(itemType);
	}

	public accept(itemType: ItemType): void {
		this.inputBuffers.set(itemType, (this.inputBuffers.get(itemType) ?? 0) + 1);
	}

	/** True only when every ingredient is present at its full recipe count. */
	private inputsComplete(): boolean {
		for (const input of this.recipe.inputs) {
			if ((this.inputBuffers.get(input.itemType) ?? 0) < input.count) return false;
		}
		return true;
	}

	/** Consume one full recipe's worth of inputs. Caller must have checked inputsComplete. */
	private consumeInputs(): void {
		for (const input of this.recipe.inputs) {
			this.inputBuffers.set(input.itemType, this.inputBuffers.get(input.itemType)! - input.count);
		}
	}

	public tick(): void {
		// 1. Drain finished products downstream.
		while (this.outputBuffer > 0 && this.tryPush(PortSide.Forward, this.recipe.output)) {
			this.outputBuffer--;
		}

		// 2. BLOCKED: a finished craft is stuck inside until the buffer has room.
		if (this.holdingFinished) {
			if (this.outputBuffer + this.recipe.outputCount > OUTPUT_BUFFER_CAP) {
				this.state = MachineState.Blocked;
				return;
			}
			this.outputBuffer += this.recipe.outputCount;
			this.holdingFinished = false;
		}

		// 3. PROCESSING: inputs were already consumed atomically; just run the timer.
		if (this.ticksRemaining > 0) {
			this.ticksRemaining--;
			if (this.ticksRemaining === 0) {
				if (this.outputBuffer + this.recipe.outputCount <= OUTPUT_BUFFER_CAP) {
					this.outputBuffer += this.recipe.outputCount;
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

		// 4. STARVED until every ingredient hits its exact recipe count, then start atomically.
		if (this.inputsComplete()) {
			this.consumeInputs();
			this.ticksRemaining = this.durationTicks;
			this.state = MachineState.Processing;
		} else {
			this.state = MachineState.Starved;
		}
	}

	/** Internal state for hashing: buffers, timer, latch. */
	public debugBuffers(): string {
		const keys = new Array<ItemType>();
		for (const [k] of this.inputBuffers) keys.push(k);
		keys.sort((a, b) => a < b);
		let text = "";
		for (const k of keys) text += `${k}=${this.inputBuffers.get(k)};`;
		return `${text}o${this.outputBuffer},t${this.ticksRemaining},h${this.holdingFinished ? 1 : 0}`;
	}

	/** Test/inspection accessor. */
	public getOutputBufferCount(): number {
		return this.outputBuffer;
	}

	/** Test/inspection accessor. */
	public isHoldingFinished(): boolean {
		return this.holdingFinished;
	}
}
