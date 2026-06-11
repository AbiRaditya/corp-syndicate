/**
 * Deterministic recipe tables.
 *
 * Processors: 1 input type → 1 output type over a fixed duration.
 * Assemblers: multiple input types at exact ratios → 1 output over a fixed duration.
 * Durations are in seconds and are converted to whole ticks by the machines,
 * so processing time is exactly predictable at the simulation tick rate.
 */

import { ItemType } from "shared/types";

export interface ProcessorRecipe {
	readonly id: number;
	readonly input: ItemType;
	readonly output: ItemType;
	readonly duration: number;
}

export interface AssemblerRecipe {
	readonly id: number;
	/** Exact input ratio, e.g. 2× SilicaWafer + 1× FerriteIngot. */
	readonly inputs: ReadonlyArray<{ readonly itemType: ItemType; readonly count: number }>;
	readonly output: ItemType;
	readonly outputCount: number;
	readonly duration: number;
}

export const PROCESSOR_RECIPES: ReadonlyArray<ProcessorRecipe> = [
	{ id: 0, input: ItemType.FerriteOre, output: ItemType.FerriteIngot, duration: 2 },
	{ id: 1, input: ItemType.RawSilica, output: ItemType.SilicaWafer, duration: 1.5 },
	{ id: 2, input: ItemType.CrudeBiomass, output: ItemType.SyntheticTissue, duration: 3 },
];

export const ASSEMBLER_RECIPES: ReadonlyArray<AssemblerRecipe> = [
	{
		id: 0,
		inputs: [
			{ itemType: ItemType.SilicaWafer, count: 2 },
			{ itemType: ItemType.FerriteIngot, count: 1 },
		],
		output: ItemType.Microchip,
		outputCount: 1,
		duration: 4,
	},
	{
		id: 1,
		inputs: [
			{ itemType: ItemType.Microchip, count: 2 },
			{ itemType: ItemType.SyntheticTissue, count: 1 },
		],
		output: ItemType.NeuralProcessor,
		outputCount: 1,
		duration: 10,
	},
];
