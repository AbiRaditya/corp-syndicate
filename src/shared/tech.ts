/**
 * Tech tree data: credits buy R&D, R&D unlocks content.
 *
 * Rule (GDD §2.3): tech never raises output per machine for free — it only
 * unlocks options. Throughput still comes from layout.
 *
 * The tree is a small DAG; `requires` entries must all be purchased first.
 * Kinds not unlocked by any tech are base content available from the start
 * (conveyor, extractor, processor, delivery terminal).
 */

import { NodeKind } from "./types";

export interface TechDef {
	readonly id: string;
	readonly name: string;
	readonly cost: number;
	readonly requires: ReadonlyArray<string>;
	/** NodeKinds placeable once this tech is owned. */
	readonly unlocksKinds?: ReadonlyArray<NodeKind>;
	/** Recipe ids usable in assemblers/processors once owned. */
	readonly unlocksRecipes?: ReadonlyArray<number>;
	readonly description: string;
}

export const TECH_TREE: ReadonlyArray<TechDef> = [
	{
		id: "logistics_1",
		name: "Programmatic Logistics",
		cost: 150,
		requires: [],
		unlocksKinds: [NodeKind.SmartSplitter, NodeKind.LoadBalancer, NodeKind.OverflowValve],
		description: "Unlocks Smart Splitter, Load Balancer and Overflow Valve.",
	},
	{
		id: "assembly_1",
		name: "Automated Assembly",
		cost: 300,
		requires: ["logistics_1"],
		unlocksKinds: [NodeKind.Assembler],
		unlocksRecipes: [0],
		description: "Unlocks the Assembler and the Microchip recipe.",
	},
	{
		id: "neurotech",
		name: "Neural Technologies",
		cost: 900,
		requires: ["assembly_1"],
		unlocksRecipes: [1],
		description: "Unlocks the Neural Processor recipe.",
	},
];

/** Kinds every player can always place. */
export const BASE_KINDS: ReadonlyArray<NodeKind> = [
	NodeKind.Extractor,
	NodeKind.Conveyor,
	NodeKind.Processor,
	NodeKind.DeliveryTerminal,
];

const byId = new Map<string, TechDef>();
for (const def of TECH_TREE) byId.set(def.id, def);

export function techById(id: string): TechDef | undefined {
	return byId.get(id);
}

/** True when `owned` contains everything `id` requires. */
export function requirementsMet(id: string, owned: ReadonlySet<string>): boolean {
	const def = byId.get(id);
	if (def === undefined) return false;
	for (const req of def.requires) {
		if (!owned.has(req)) return false;
	}
	return true;
}

/** All kinds placeable given a set of owned tech ids. */
export function unlockedKinds(owned: ReadonlySet<string>): Set<NodeKind> {
	const kinds = new Set<NodeKind>(BASE_KINDS);
	for (const def of TECH_TREE) {
		if (!owned.has(def.id) || def.unlocksKinds === undefined) continue;
		for (const kind of def.unlocksKinds) kinds.add(kind);
	}
	return kinds;
}
