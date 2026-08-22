/**
 * Deterministic recipe tables.
 *
 * Processors: 1 input type → 1 output type over a fixed duration.
 * Assemblers: multiple input types at exact ratios → 1 output over a fixed duration.
 * Durations are in seconds and are converted to whole ticks by the machines,
 * so processing time is exactly predictable at the simulation tick rate.
 *
 * Ids are dense (0..N-1) WITHIN each table and double as the array index that
 * NodeConfig.recipeId selects, so ids may repeat across the two tables; tech
 * gating (`unlocksRecipes`) resolves them per machine kind — see content.spec.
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
	// Munitions branch: brass casings drawn from ferrite (gated by munitions_1).
	{ id: 3, input: ItemType.FerriteIngot, output: ItemType.Casings, duration: 3 },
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
	// ── T2 components (electronics_1). ──
	{
		id: 2,
		inputs: [
			{ itemType: ItemType.SilicaWafer, count: 2 },
			{ itemType: ItemType.FerriteIngot, count: 1 },
		],
		output: ItemType.CircuitBoard,
		outputCount: 1,
		duration: 4,
	},
	{
		id: 3,
		inputs: [
			{ itemType: ItemType.FerriteIngot, count: 2 },
			{ itemType: ItemType.SilicaWafer, count: 1 },
		],
		output: ItemType.Heatsink,
		outputCount: 1,
		duration: 5,
	},
	{
		id: 4,
		inputs: [
			{ itemType: ItemType.SilicaWafer, count: 1 },
			{ itemType: ItemType.Microchip, count: 1 },
		],
		output: ItemType.SensorArray,
		outputCount: 1,
		duration: 6,
	},
	{
		id: 5,
		inputs: [
			{ itemType: ItemType.FerriteIngot, count: 2 },
			{ itemType: ItemType.SyntheticTissue, count: 1 },
		],
		output: ItemType.Actuator,
		outputCount: 1,
		duration: 6,
	},
	// ── T3 products (manufacturing_2): wider ratios begin. ──
	{
		id: 6,
		inputs: [
			{ itemType: ItemType.Actuator, count: 1 },
			{ itemType: ItemType.CircuitBoard, count: 1 },
		],
		output: ItemType.ServoDrive,
		outputCount: 1,
		duration: 8,
	},
	{
		id: 7,
		inputs: [
			{ itemType: ItemType.CircuitBoard, count: 2 },
			{ itemType: ItemType.SensorArray, count: 1 },
			{ itemType: ItemType.Heatsink, count: 1 },
		],
		output: ItemType.ControlUnit,
		outputCount: 1,
		duration: 12,
	},
	{
		id: 8,
		inputs: [
			{ itemType: ItemType.Heatsink, count: 2 },
			{ itemType: ItemType.SensorArray, count: 1 },
		],
		output: ItemType.FusionCell,
		outputCount: 1,
		duration: 14,
	},
	{
		id: 9,
		inputs: [
			{ itemType: ItemType.Actuator, count: 2 },
			{ itemType: ItemType.FerriteIngot, count: 1 },
		],
		output: ItemType.PrecisionGearset,
		outputCount: 1,
		duration: 10,
	},
	// ── T4 flagships (flagships tech). ──
	{
		id: 10,
		inputs: [
			{ itemType: ItemType.NeuralProcessor, count: 4 },
			{ itemType: ItemType.SyntheticTissue, count: 2 },
			{ itemType: ItemType.Microchip, count: 1 },
		],
		output: ItemType.QuantumLedger,
		outputCount: 1,
		duration: 30,
	},
	{
		id: 11,
		inputs: [
			{ itemType: ItemType.NeuralProcessor, count: 2 },
			{ itemType: ItemType.ControlUnit, count: 1 },
			{ itemType: ItemType.SensorArray, count: 2 },
		],
		output: ItemType.SynapseCore,
		outputCount: 1,
		duration: 24,
	},
	{
		id: 12,
		inputs: [
			{ itemType: ItemType.FusionCell, count: 1 },
			{ itemType: ItemType.ServoDrive, count: 2 },
			{ itemType: ItemType.SensorArray, count: 1 },
		],
		output: ItemType.OrbitalNavModule,
		outputCount: 1,
		duration: 28,
	},
	// ── Munitions branch (munitions_1): defense consumables, no production
	// chain beyond these lines for now. ──
	{
		id: 13,
		inputs: [
			{ itemType: ItemType.CrudeBiomass, count: 2 },
			{ itemType: ItemType.Saltpeter, count: 2 },
		],
		output: ItemType.Propellant,
		outputCount: 1,
		duration: 5,
	},
	{
		id: 14,
		inputs: [
			{ itemType: ItemType.Casings, count: 4 },
			{ itemType: ItemType.Propellant, count: 2 },
		],
		output: ItemType.AmmoCrate,
		outputCount: 1,
		duration: 8,
	},
	{
		id: 15,
		inputs: [
			{ itemType: ItemType.Casings, count: 2 },
			{ itemType: ItemType.Propellant, count: 2 },
			{ itemType: ItemType.FerriteIngot, count: 1 },
		],
		output: ItemType.Shell,
		outputCount: 1,
		duration: 10,
	},
	{
		id: 16,
		inputs: [
			{ itemType: ItemType.SilicaWafer, count: 2 },
			{ itemType: ItemType.SyntheticTissue, count: 1 },
		],
		output: ItemType.ChargeCell,
		outputCount: 1,
		duration: 7,
	},
];
