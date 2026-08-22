/**
 * M2 content gates: catalog, recipe-table and tech-tree invariants for the
 * expansion (GDD §2.3). Pure data checks — no simulation involved.
 *
 * Recipe ids are dense per table and double as the NodeConfig.recipeId index,
 * so the two tables share numeric ranges; tech gating (`unlocksRecipes`) is
 * resolved against the machine kind. GATES below is the executable statement
 * of that mapping (munitions_1's entry 3 is the processor Casings recipe).
 */

import { ItemType, NodeKind } from "shared/types";
import { ITEM_DEFS } from "shared/items";
import { ASSEMBLER_RECIPES, PROCESSOR_RECIPES } from "shared/recipes";
import { BASE_KINDS, TECH_TREE, requirementsMet, techById, unlockedKinds } from "shared/tech";
import { describe, expect, it } from "../framework";

const MIN_ITEMS = 24;
const MIN_RECIPES = 18;
const MAX_TIER = 5;

const ALL_ITEM_TYPES: ReadonlyArray<ItemType> = [
	ItemType.FerriteOre,
	ItemType.RawSilica,
	ItemType.CrudeBiomass,
	ItemType.FerriteIngot,
	ItemType.SilicaWafer,
	ItemType.SyntheticTissue,
	ItemType.Microchip,
	ItemType.NeuralProcessor,
	ItemType.Saltpeter,
	ItemType.CircuitBoard,
	ItemType.Heatsink,
	ItemType.SensorArray,
	ItemType.Actuator,
	ItemType.ServoDrive,
	ItemType.ControlUnit,
	ItemType.FusionCell,
	ItemType.PrecisionGearset,
	ItemType.Casings,
	ItemType.Propellant,
	ItemType.AmmoCrate,
	ItemType.Shell,
	ItemType.ChargeCell,
	ItemType.QuantumLedger,
	ItemType.SynapseCore,
	ItemType.OrbitalNavModule,
];

const MUNITIONS: ReadonlyArray<ItemType> = [
	ItemType.Casings,
	ItemType.Propellant,
	ItemType.AmmoCrate,
	ItemType.Shell,
	ItemType.ChargeCell,
];

interface GateAttribution {
	readonly tech: string;
	readonly table: "processor" | "assembler";
	readonly ids: ReadonlyArray<number>;
}

const GATES: ReadonlyArray<GateAttribution> = [
	{ tech: "assembly_1", table: "assembler", ids: [0] },
	{ tech: "neurotech", table: "assembler", ids: [1] },
	{ tech: "electronics_1", table: "assembler", ids: [2, 3, 4, 5] },
	{ tech: "manufacturing_2", table: "assembler", ids: [6, 7, 8, 9] },
	{ tech: "flagships", table: "assembler", ids: [10, 11, 12] },
	{ tech: "munitions_1", table: "assembler", ids: [13, 14, 15, 16] },
	{ tech: "munitions_1", table: "processor", ids: [3] },
];

function assemblerProducing(itemType: ItemType): (typeof ASSEMBLER_RECIPES)[number] {
	for (const recipe of ASSEMBLER_RECIPES) {
		if (recipe.output === itemType) return recipe;
	}
	error(`no assembler recipe produces ItemType.${itemType}`);
}

describe("Item catalog integrity", () => {
	it("defines every item exactly once with sane name and tier", () => {
		expect(ITEM_DEFS.size()).toBe(ALL_ITEM_TYPES.size());
		expect(ITEM_DEFS.size()).toBeGreaterThanOrEqual(MIN_ITEMS);
		const seen = new Set<number>();
		for (const itemType of ALL_ITEM_TYPES) {
			expect(seen.has(itemType)).toBe(false);
			seen.add(itemType);
			const def = ITEM_DEFS.get(itemType);
			expect(def).toBeDefined();
			if (def === undefined) continue;
			expect(def.name.size() > 0).toBe(true);
			expect(def.tier % 1 === 0).toBe(true);
			expect(def.tier).toBeGreaterThanOrEqual(0);
			expect(def.tier).toBeLessThanOrEqual(MAX_TIER);
		}
	});

	it("spans five production tiers with distinct readable colors", () => {
		const tiers = new Set<number>();
		const palette = new Set<string>();
		for (const [, def] of ITEM_DEFS) {
			tiers.add(def.tier);
			expect(def.color).toBeDefined();
			const rgb = def.color;
			const key = `${math.floor(rgb.R * 255 + 0.5)},${math.floor(rgb.G * 255 + 0.5)},${math.floor(rgb.B * 255 + 0.5)}`;
			expect(palette.has(key)).toBe(false);
			palette.add(key);
		}
		for (let tier = 0; tier <= 4; tier++) {
			expect(tiers.has(tier)).toBe(true);
		}
	});
});

describe("Recipe tables", () => {
	it("keeps processor ids dense, inputs known and durations in range", () => {
		for (let i = 0; i < PROCESSOR_RECIPES.size(); i++) {
			const recipe = PROCESSOR_RECIPES[i];
			expect(recipe.id).toBe(i);
			expect(ITEM_DEFS.has(recipe.input)).toBe(true);
			expect(ITEM_DEFS.has(recipe.output)).toBe(true);
			expect(recipe.duration).toBeGreaterThanOrEqual(1.5);
			expect(recipe.duration).toBeLessThanOrEqual(30);
		}
	});

	it("keeps assembler ids dense with 2-4 distinct inputs and tiered outputs", () => {
		for (let i = 0; i < ASSEMBLER_RECIPES.size(); i++) {
			const recipe = ASSEMBLER_RECIPES[i];
			expect(recipe.id).toBe(i);
			const distinct = new Set<ItemType>();
			for (const input of recipe.inputs) {
				distinct.add(input.itemType);
				expect(input.count).toBeGreaterThanOrEqual(1);
				expect(ITEM_DEFS.has(input.itemType)).toBe(true);
			}
			expect(distinct.size()).toBe(recipe.inputs.size());
			expect(distinct.size()).toBeGreaterThanOrEqual(2);
			expect(distinct.size()).toBeLessThanOrEqual(4);
			const outputDef = ITEM_DEFS.get(recipe.output);
			expect(outputDef).toBeDefined();
			expect(outputDef!.tier).toBeGreaterThan(0);
			expect(recipe.duration).toBeGreaterThanOrEqual(1.5);
			expect(recipe.duration).toBeLessThanOrEqual(30);
		}
	});

	it("fields at least 18 recipes across both machines", () => {
		expect(PROCESSOR_RECIPES.size() + ASSEMBLER_RECIPES.size()).toBeGreaterThanOrEqual(MIN_RECIPES);
	});

	it("builds the Quantum Ledger flagship at the mandated wide ratio", () => {
		const ledger = assemblerProducing(ItemType.QuantumLedger);
		expect(ledger.inputs.size()).toBe(3);
		expect(ledger.inputs[0]).toEqual({ itemType: ItemType.NeuralProcessor, count: 4 });
		expect(ledger.inputs[1]).toEqual({ itemType: ItemType.SyntheticTissue, count: 2 });
		expect(ledger.inputs[2]).toEqual({ itemType: ItemType.Microchip, count: 1 });
		expect(ledger.duration).toBe(30);
	});

	it("exposes the munitions branch as buildable consumable lines", () => {
		for (const itemType of MUNITIONS) {
			const def = ITEM_DEFS.get(itemType);
			expect(def).toBeDefined();
			expect(def!.tier).toBe(3);
		}
		let touched = 0;
		for (const recipe of PROCESSOR_RECIPES) {
			if (MUNITIONS.indexOf(recipe.input) >= 0 || MUNITIONS.indexOf(recipe.output) >= 0) touched++;
		}
		for (const recipe of ASSEMBLER_RECIPES) {
			const touches =
				MUNITIONS.indexOf(recipe.output) >= 0 ||
				recipe.inputs.some((input) => MUNITIONS.indexOf(input.itemType) >= 0);
			if (touches) touched++;
		}
		expect(touched).toBeGreaterThanOrEqual(4);

		expect(PROCESSOR_RECIPES[3].input).toBe(ItemType.FerriteIngot);
		expect(PROCESSOR_RECIPES[3].output).toBe(ItemType.Casings);

		const crate = assemblerProducing(ItemType.AmmoCrate);
		expect(crate.inputs.some((i) => i.itemType === ItemType.Casings)).toBe(true);
		expect(crate.inputs.some((i) => i.itemType === ItemType.Propellant)).toBe(true);

		const shell = assemblerProducing(ItemType.Shell);
		expect(shell.inputs.some((i) => i.itemType === ItemType.Casings)).toBe(true);
		expect(shell.inputs.some((i) => i.itemType === ItemType.Propellant)).toBe(true);

		const cell = assemblerProducing(ItemType.ChargeCell);
		expect(cell.inputs.some((i) => i.itemType === ItemType.SilicaWafer)).toBe(true);
		expect(cell.inputs.some((i) => i.itemType === ItemType.SyntheticTissue)).toBe(true);
	});
});

describe("Tech DAG and gating coverage", () => {
	it("references only known techs and forms an acyclic rooted DAG", () => {
		const ids = new Set<string>();
		for (const def of TECH_TREE) {
			expect(ids.has(def.id)).toBe(false);
			ids.add(def.id);
		}
		const dependents = new Map<string, Array<string>>();
		const pending = new Set<string>();
		for (const def of TECH_TREE) {
			pending.add(def.id);
			for (const req of def.requires) {
				expect(ids.has(req)).toBe(true);
				const list = dependents.get(req) ?? [];
				list.push(def.id);
				dependents.set(req, list);
			}
		}
		let frontier = TECH_TREE.filter((def) => def.requires.size() === 0).map((def) => def.id);
		let processed = 0;
		while (frontier.size() > 0) {
			const frontierNext: Array<string> = [];
			for (const id of frontier) {
				processed++;
				pending.delete(id);
				for (const child of dependents.get(id) ?? []) frontierNext.push(child);
			}
			frontier = frontierNext;
		}
		expect(processed).toBe(TECH_TREE.size());
		expect(pending.size()).toBe(0);
	});

	it("chains the new tiers behind the existing roots at the planned costs", () => {
		const planned: ReadonlyArray<{ id: string; cost: number; requires: ReadonlyArray<string> }> = [
			{ id: "electronics_1", cost: 450, requires: ["assembly_1"] },
			{ id: "manufacturing_2", cost: 1200, requires: ["electronics_1"] },
			{ id: "flagships", cost: 4000, requires: ["manufacturing_2"] },
			{ id: "munitions_1", cost: 800, requires: ["assembly_1"] },
		];
		for (const plan of planned) {
			const def = techById(plan.id);
			expect(def).toBeDefined();
			expect(def!.cost).toBe(plan.cost);
			expect(def!.requires).toEqual(plan.requires);
		}
	});

	it("matches the declared gate attribution exactly", () => {
		const declared = new Map<string, Array<number>>();
		for (const gate of GATES) {
			expect(techById(gate.tech)).toBeDefined();
			const list = declared.get(gate.tech) ?? [];
			for (const id of gate.ids) list.push(id);
			declared.set(gate.tech, list);
		}
		for (const def of TECH_TREE) {
			if (def.unlocksRecipes === undefined) {
				expect(declared.has(def.id)).toBe(false);
				continue;
			}
			const expected = [...(declared.get(def.id) ?? [])].sort((a: number, b: number) => a < b);
			expect([...def.unlocksRecipes].sort((a: number, b: number) => a < b)).toEqual(expected);
			for (const entry of def.unlocksRecipes) {
				expect(entry).toBeGreaterThanOrEqual(0);
				expect(entry < PROCESSOR_RECIPES.size() || entry < ASSEMBLER_RECIPES.size()).toBe(true);
			}
		}
	});

	it("covers every non-base recipe exactly once and leaves base flow ungated", () => {
		const coverage = new Map<string, number>();
		const bump = (key: string) => coverage.set(key, (coverage.get(key) ?? 0) + 1);
		for (const gate of GATES) {
			for (const id of gate.ids) bump(`${gate.table}:${id}`);
		}
		for (let id = 0; id < PROCESSOR_RECIPES.size(); id++) {
			const gated = id > 2 ? 1 : 0;
			expect(coverage.get(`processor:${id}`) ?? 0).toBe(gated);
		}
		for (let id = 0; id < ASSEMBLER_RECIPES.size(); id++) {
			expect(coverage.get(`assembler:${id}`) ?? 0).toBe(1);
		}
	});
});

describe("Base flow sanity", () => {
	it("keeps base kinds free and resolves tech lookups", () => {
		expect(techById("logistics_1")).toBeDefined();
		expect(techById("does_not_exist")).toBeUndefined();
		expect(requirementsMet("assembly_1", new Set(["logistics_1"]))).toBe(true);
		expect(requirementsMet("neurotech", new Set(["logistics_1"]))).toBe(false);
		expect(requirementsMet("logistics_1", new Set())).toBe(true);

		const base = unlockedKinds(new Set<string>());
		expect(base.size()).toBe(BASE_KINDS.size());
		for (const kind of BASE_KINDS) expect(base.has(kind)).toBe(true);
		expect(base.has(NodeKind.Assembler)).toBe(false);
	});

	it("unlocks every kind once the whole tree is owned", () => {
		const everything = new Set<string>();
		for (const def of TECH_TREE) everything.add(def.id);
		const kinds = unlockedKinds(everything);
		for (const kind of BASE_KINDS) expect(kinds.has(kind)).toBe(true);
		expect(kinds.has(NodeKind.Assembler)).toBe(true);
		expect(kinds.has(NodeKind.SmartSplitter)).toBe(true);
	});
});
