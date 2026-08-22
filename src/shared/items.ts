/**
 * Item catalog: display data and tiering for every item in the production graph.
 * Tier drives contract rewards; color drives client rendering.
 */

import { ItemType } from "shared/types";

export interface ItemDef {
	readonly name: string;
	readonly tier: number;
	readonly color: Color3;
}

type Color3Like = { fromRGB: (r: number, g: number, b: number) => Color3 };

/**
 * Headless bridge: the Lune test runner publishes Roblox datatypes on `_G`
 * (shared across modules) but bare globals are per-module there, so resolve
 * Color3 through `_G` first and fall back to the real global in-game.
 */
const color3Bridge = (_G as unknown as Record<string, unknown>).Color3 as Color3Like | undefined;

function color3(r: number, g: number, b: number): Color3 {
	return color3Bridge !== undefined ? color3Bridge.fromRGB(r, g, b) : Color3.fromRGB(r, g, b);
}

export const ITEM_DEFS: ReadonlyMap<ItemType, ItemDef> = new Map<ItemType, ItemDef>([
	[ItemType.FerriteOre, { name: "Ferrite Ore", tier: 0, color: color3(140, 90, 60) }],
	[ItemType.RawSilica, { name: "Raw Silica", tier: 0, color: color3(230, 220, 200) }],
	[ItemType.CrudeBiomass, { name: "Crude Biomass", tier: 0, color: color3(90, 130, 60) }],
	[ItemType.FerriteIngot, { name: "Ferrite Ingot", tier: 1, color: color3(200, 140, 100) }],
	[ItemType.SilicaWafer, { name: "Silica Wafer", tier: 1, color: color3(120, 180, 240) }],
	[ItemType.SyntheticTissue, { name: "Synthetic Tissue", tier: 1, color: color3(220, 120, 180) }],
	[ItemType.Microchip, { name: "Microchip", tier: 2, color: color3(60, 220, 160) }],
	[ItemType.NeuralProcessor, { name: "Neural Processor", tier: 3, color: color3(170, 90, 255) }],
	// ── Content expansion (GDD §2.3): T0 raws → T4 flagships plus the munitions branch. ──
	[ItemType.Saltpeter, { name: "Saltpeter", tier: 0, color: color3(226, 222, 248) }],
	[ItemType.CircuitBoard, { name: "Circuit Board", tier: 2, color: color3(60, 200, 85) }],
	[ItemType.Heatsink, { name: "Heatsink", tier: 2, color: color3(178, 198, 214) }],
	[ItemType.SensorArray, { name: "Sensor Array", tier: 2, color: color3(255, 196, 64) }],
	[ItemType.Actuator, { name: "Actuator", tier: 2, color: color3(80, 220, 235) }],
	[ItemType.ServoDrive, { name: "Servo Drive", tier: 3, color: color3(85, 125, 255) }],
	[ItemType.ControlUnit, { name: "Control Unit", tier: 3, color: color3(255, 105, 95) }],
	[ItemType.FusionCell, { name: "Fusion Cell", tier: 3, color: color3(250, 238, 160) }],
	[ItemType.PrecisionGearset, { name: "Precision Gearset", tier: 3, color: color3(192, 162, 222) }],
	[ItemType.Casings, { name: "Casings", tier: 3, color: color3(212, 175, 55) }],
	[ItemType.Propellant, { name: "Propellant", tier: 3, color: color3(232, 62, 62) }],
	[ItemType.AmmoCrate, { name: "Ammo Crate", tier: 3, color: color3(152, 164, 72) }],
	[ItemType.Shell, { name: "Shell", tier: 3, color: color3(242, 122, 42) }],
	[ItemType.ChargeCell, { name: "Charge Cell", tier: 3, color: color3(188, 255, 64) }],
	[ItemType.QuantumLedger, { name: "Quantum Ledger", tier: 4, color: color3(248, 248, 255) }],
	[ItemType.SynapseCore, { name: "Synapse Core", tier: 4, color: color3(255, 82, 202) }],
	[ItemType.OrbitalNavModule, { name: "Orbital Nav Module", tier: 4, color: color3(158, 255, 250) }],
]);

export function itemName(itemType: ItemType): string {
	const def = ITEM_DEFS.get(itemType);
	return def !== undefined ? def.name : `Item#${itemType}`;
}
