/**
 * DemoFactory: programmatically builds a complete production chain that
 * exercises every node type. The grid API used here is exactly the player
 * placement API, so this doubles as the reference layout for onboarding.
 *
 * Production graph (v2 — surplus-safe: every imbalance drains to a sink,
 * so the factory reaches steady state instead of deadlocking):
 *
 *   FerriteOre ──► LoadBalancer ──► 2× Smelter ──► merge ──┐ (row z=0)
 *                                                           ▼
 *                                    OverflowValve ── primary ──► Assembler A (ingot port)
 *                          (ingot surplus) ── overflow ──► Delivery Terminal (spot market)
 *
 *   RawSilica ──► Wafer Processor ────────────────────────────► Assembler A (wafer port)
 *                                                                   │  2 Wafer + 1 Ingot → Microchip (4s)
 *                                                                   ▼
 *                                    SmartSplitter (IF Microchip THEN Left)
 *                                                                   ▼
 *   CrudeBiomass ─► Tissue Processor ─────────────────────► Assembler B: 2 Chip + 1 Tissue
 *                                                                 → NeuralProcessor (10s)
 *                                                                   ▼
 *                                                          Delivery Terminal (contracts)
 *
 * Deliberate imbalances (ingot surplus sold at the spot terminal, tissue
 * surplus halting its extractor periodically, chip pulses backing up at B)
 * make backpressure, splitter latching and overflow selling observable
 * within minutes — without starving the contract line.
 */

import { Direction, ItemType, NodeKind, PortSide } from "shared/types";
import { FactoryGrid } from "./factory/FactoryGrid";

export function buildDemoFactory(grid: FactoryGrid): void {
	const E = Direction.East;
	const S = Direction.South;
	const N = Direction.North;

	const belt = (x: number, z: number, dir: Direction) => grid.place(NodeKind.Conveyor, { x, z }, dir);

	// ── Ferrite line: ore split across two 2s smelters, ingots east on z=0 ──
	grid.place(NodeKind.Extractor, { x: 0, z: 0 }, E, { extractedItem: ItemType.FerriteOre, extractInterval: 3 });
	belt(1, 0, E);
	grid.place(NodeKind.LoadBalancer, { x: 2, z: 0 }, E); // Forward → smelter 1, Right → smelter 2
	belt(3, 0, E);
	grid.place(NodeKind.Processor, { x: 4, z: 0 }, E, { recipeId: 0 }); // Ore → Ingot
	belt(2, 1, E);
	belt(3, 1, E);
	grid.place(NodeKind.Processor, { x: 4, z: 1 }, E, { recipeId: 0 }); // Ore → Ingot
	// Smelter 1 continues east on z=0; smelter 2 merges up at x=7.
	belt(5, 0, E);
	belt(6, 0, E);
	belt(7, 0, E);
	belt(5, 1, E);
	belt(6, 1, E);
	belt(7, 1, N); // north into (7,0)

	// ── Ingot surplus valve: primary feeds A's ingot port, overflow sells ──
	grid.place(NodeKind.OverflowValve, { x: 8, z: 0 }, E);
	belt(9, 0, E);
	belt(10, 0, E);
	belt(11, 0, S); // down into Assembler A's left port
	// Overflow lane (north): surplus ingots sold at the spot market.
	belt(8, -1, E);
	belt(9, -1, E);
	grid.place(NodeKind.DeliveryTerminal, { x: 10, z: -1 }, N);

	// ── Silica line: wafers run z=2, then north into A's wafer (back) port ──
	grid.place(NodeKind.Extractor, { x: 0, z: 2 }, E, { extractedItem: ItemType.RawSilica, extractInterval: 1.5 });
	belt(1, 2, E);
	grid.place(NodeKind.Processor, { x: 2, z: 2 }, E, { recipeId: 1 }); // Silica → Wafer
	for (let x = 3; x <= 9; x++) belt(x, 2, E);
	belt(10, 2, N);
	belt(10, 1, E);

	// ── Assembler A: 2 Wafer + 1 Ingot → Microchip (4s) ────────────────────
	grid.place(NodeKind.Assembler, { x: 11, z: 1 }, E, { recipeId: 0 });

	// ── Chip line: splitter routes chips left toward Assembler B ───────────
	belt(12, 1, E);
	grid.place(NodeKind.SmartSplitter, { x: 13, z: 1 }, E, {
		rules: [{ itemType: ItemType.Microchip, side: PortSide.Left }],
		defaultSide: PortSide.Forward,
	});
	belt(13, 0, E);
	belt(14, 0, E);
	belt(15, 0, S); // down into Assembler B's left port

	// ── Biomass line: tissue runs the southern belt into B's right port ────
	grid.place(NodeKind.Extractor, { x: 0, z: 4 }, E, { extractedItem: ItemType.CrudeBiomass, extractInterval: 2 });
	belt(1, 4, E);
	grid.place(NodeKind.Processor, { x: 2, z: 4 }, E, { recipeId: 2 }); // Biomass → Tissue
	for (let x = 3; x <= 14; x++) belt(x, 4, E);
	belt(15, 4, N);
	belt(15, 3, N);
	belt(15, 2, N);

	// ── Assembler B: 2 Chip + 1 Tissue → NeuralProcessor (10s) ─────────────
	grid.place(NodeKind.Assembler, { x: 15, z: 1 }, E, { recipeId: 1 });
	belt(16, 1, E);
	grid.place(NodeKind.DeliveryTerminal, { x: 17, z: 1 }, N); // Main contract delivery.
}
