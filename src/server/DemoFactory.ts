/**
 * DemoFactory: programmatically builds a complete production chain that
 * exercises every node type. In a finished game this layout would come from
 * player placement; the grid API used here is exactly the placement API.
 *
 * Production graph (all belts run at default speed):
 *
 *   FerriteOre ──► LoadBalancer ──► 2× Smelter ──► merge ─┐  (mixed belt)
 *   RawSilica  ──► Wafer Processor ────────────────► merge ┤
 *                                                          ▼
 *                       SmartSplitter (IF FerriteIngot THEN Left, ELSE Forward)
 *                                                          ▼
 *                  Assembler A: 2 Wafer + 1 Ingot → Microchip (4s)
 *                                                          ▼
 *                  OverflowValve ── overflow ──► Terminal (spot market)
 *                        │ primary
 *                        ▼
 *   CrudeBiomass ─► Tissue Processor ─► Assembler B: 2 Chip + 1 Tissue → NeuralProcessor (10s)
 *                                                          ▼
 *                                                Delivery Terminal
 *
 * Deliberate imbalances (ingot surplus, tissue surplus, chip surplus vs B's
 * consumption) make backpressure, splitter latching, extractor halting and
 * valve overflow all observable within a couple of minutes.
 */

import { Direction, ItemType, NodeKind, PortSide } from "shared/types";
import { FactoryGrid } from "./factory/FactoryGrid";

export function buildDemoFactory(grid: FactoryGrid): void {
	const E = Direction.East;
	const S = Direction.South;
	const N = Direction.North;

	const belt = (x: number, z: number, dir: Direction) => grid.place(NodeKind.Conveyor, { x, z }, dir);
	const beltRun = (x0: number, x1: number, z: number, dir: Direction) => {
		for (let x = x0; x <= x1; x++) belt(x, z, dir);
	};

	// ── Ferrite line: 1 ore/s split across two 2s smelters → 1 ingot/s ──────
	grid.place(NodeKind.Extractor, { x: 0, z: 0 }, E, { extractedItem: ItemType.FerriteOre, extractInterval: 1 });
	belt(1, 0, E);
	grid.place(NodeKind.LoadBalancer, { x: 2, z: 0 }, E); // Forward → smelter 1, Right → smelter 2
	belt(3, 0, E);
	grid.place(NodeKind.Processor, { x: 4, z: 0 }, E, { recipeId: 0 }); // Ore → Ingot
	belt(2, 1, E);
	belt(3, 1, E);
	grid.place(NodeKind.Processor, { x: 4, z: 1 }, E, { recipeId: 0 });
	belt(5, 0, S); // Smelter 1 output drops down to the shared belt.

	// ── Silica line: wafers join the same belt → mixed-type belt ────────────
	grid.place(NodeKind.Extractor, { x: 0, z: 2 }, E, { extractedItem: ItemType.RawSilica, extractInterval: 1.5 });
	belt(1, 2, E);
	grid.place(NodeKind.Processor, { x: 2, z: 2 }, E, { recipeId: 1 }); // Silica → Wafer
	beltRun(3, 5, 2, E);
	belt(6, 2, N); // Wafers merge up into the mixed belt.

	// ── Mixed belt → SmartSplitter separates by item metadata ───────────────
	beltRun(5, 8, 1, E);
	grid.place(NodeKind.SmartSplitter, { x: 9, z: 1 }, E, {
		rules: [{ itemType: ItemType.FerriteIngot, side: PortSide.Left }],
		defaultSide: PortSide.Forward,
	});
	// Ingot branch loops over the top into Assembler A's north port.
	belt(9, 0, E);
	belt(10, 0, E);
	belt(11, 0, S);
	// Wafer branch feeds Assembler A's west port directly.
	belt(10, 1, E);
	grid.place(NodeKind.Assembler, { x: 11, z: 1 }, E, { recipeId: 0 }); // 2 Wafer + 1 Ingot → Microchip

	// ── Chip belt → OverflowValve: surplus chips sell at a side terminal ────
	belt(12, 1, E);
	grid.place(NodeKind.OverflowValve, { x: 13, z: 1 }, E);
	belt(13, 0, E);
	belt(14, 0, E);
	grid.place(NodeKind.DeliveryTerminal, { x: 15, z: 0 }, N); // Spot market (overflow).
	belt(14, 1, E);
	belt(15, 1, E);
	belt(16, 1, S); // Primary chips turn down into Assembler B's north port.

	// ── Biomass line: tissue runs the long southern belt to Assembler B ─────
	grid.place(NodeKind.Extractor, { x: 0, z: 4 }, E, { extractedItem: ItemType.CrudeBiomass, extractInterval: 2 });
	belt(1, 4, E);
	grid.place(NodeKind.Processor, { x: 2, z: 4 }, E, { recipeId: 2 }); // Biomass → Tissue
	beltRun(3, 15, 4, E);
	belt(16, 4, N);
	belt(16, 3, N);

	grid.place(NodeKind.Assembler, { x: 16, z: 2 }, E, { recipeId: 1 }); // 2 Chip + 1 Tissue → NeuralProcessor
	belt(17, 2, E);
	grid.place(NodeKind.DeliveryTerminal, { x: 18, z: 2 }, N); // Main contract delivery.
}
