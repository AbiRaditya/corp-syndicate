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

export const ITEM_DEFS: ReadonlyMap<ItemType, ItemDef> = new Map<ItemType, ItemDef>([
	[ItemType.FerriteOre, { name: "Ferrite Ore", tier: 0, color: Color3.fromRGB(140, 90, 60) }],
	[ItemType.RawSilica, { name: "Raw Silica", tier: 0, color: Color3.fromRGB(230, 220, 200) }],
	[ItemType.CrudeBiomass, { name: "Crude Biomass", tier: 0, color: Color3.fromRGB(90, 130, 60) }],
	[ItemType.FerriteIngot, { name: "Ferrite Ingot", tier: 1, color: Color3.fromRGB(200, 140, 100) }],
	[ItemType.SilicaWafer, { name: "Silica Wafer", tier: 1, color: Color3.fromRGB(120, 180, 240) }],
	[ItemType.SyntheticTissue, { name: "Synthetic Tissue", tier: 1, color: Color3.fromRGB(220, 120, 180) }],
	[ItemType.Microchip, { name: "Microchip", tier: 2, color: Color3.fromRGB(60, 220, 160) }],
	[ItemType.NeuralProcessor, { name: "Neural Processor", tier: 3, color: Color3.fromRGB(170, 90, 255) }],
]);

export function itemName(itemType: ItemType): string {
	const def = ITEM_DEFS.get(itemType);
	return def !== undefined ? def.name : `Item#${itemType}`;
}
