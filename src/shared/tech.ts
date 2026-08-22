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
	// ── Content expansion tiers (GDD §2.3). Recipe ids in `unlocksRecipes` are
	// per-table (see recipes.ts): assembler ids unless noted otherwise;
	// munitions_1's entry 3 refers to the processor Casings recipe. ──
	{
		id: "electronics_1",
		name: "Printed Electronics",
		cost: 450,
		requires: ["assembly_1"],
		unlocksRecipes: [2, 3, 4, 5],
		description: "Unlocks Circuit Board, Heatsink, Sensor Array and Actuator assembly.",
	},
	{
		id: "manufacturing_2",
		name: "Advanced Manufacturing",
		cost: 1200,
		requires: ["electronics_1"],
		unlocksRecipes: [6, 7, 8, 9],
		description: "Unlocks Servo Drive, Control Unit, Fusion Cell and Precision Gearset production.",
	},
	{
		id: "flagships",
		name: "Flagship Products",
		cost: 4000,
		requires: ["manufacturing_2"],
		unlocksRecipes: [10, 11, 12],
		description: "Unlocks the Quantum Ledger, Synapse Core and Orbital Nav Module lines.",
	},
	{
		id: "munitions_1",
		name: "Munitions Prototyping",
		cost: 800,
		requires: ["assembly_1"],
		unlocksRecipes: [3, 13, 14, 15, 16],
		description: "Unlocks the defense consumables line: Casings, Propellant, Ammo Crate, Shell and Charge Cell.",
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
