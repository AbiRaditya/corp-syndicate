/**
 * Server entry point: builds the world shell, the demo factory, and wires
 * simulation → contracts → replication together.
 */

import { CELL_SIZE } from "shared/constants";
import { createRemotes } from "shared/remotes";
import { NodeKind } from "shared/types";
import { ContractManager } from "./contracts/ContractManager";
import { buildDemoFactory } from "./DemoFactory";
import { FactoryGrid } from "./factory/FactoryGrid";
import { DeliveryTerminal } from "./factory/nodes/DeliveryTerminal";
import { Simulation } from "./factory/Simulation";
import { Broadcaster } from "./replication/Broadcaster";

/** Server-side floor + spawn so characters have something to stand on. The factory itself is client-rendered. */
function buildWorldShell(): void {
	const workspace = game.GetService("Workspace");

	const baseplate = new Instance("Part");
	baseplate.Name = "Baseplate";
	baseplate.Anchored = true;
	baseplate.Size = new Vector3(60 * CELL_SIZE, 1, 40 * CELL_SIZE);
	baseplate.Position = new Vector3(9 * CELL_SIZE, -0.5, 2 * CELL_SIZE);
	baseplate.Color = Color3.fromRGB(35, 38, 45);
	baseplate.Material = Enum.Material.Slate;
	baseplate.Parent = workspace;

	const spawn = new Instance("SpawnLocation");
	spawn.Anchored = true;
	spawn.Size = new Vector3(8, 1, 8);
	spawn.Position = new Vector3(9 * CELL_SIZE, 0.5, 10 * CELL_SIZE);
	spawn.Neutral = true;
	spawn.Parent = workspace;
}

buildWorldShell();

const remotes = createRemotes();
const grid = new FactoryGrid();
const contracts = new ContractManager(20260611); // Seeded: contract rolls are reproducible.

buildDemoFactory(grid);

// Every sink reports into the contract/profiling pipeline.
for (const node of grid.getNodes()) {
	if (node.kind === NodeKind.DeliveryTerminal) {
		(node as DeliveryTerminal).setDeliveryHandler((itemType, count) => contracts.onDelivery(itemType, count));
	}
}

const simulation = new Simulation(grid);
simulation.onTick((dt) => contracts.tick(dt));

const broadcaster = new Broadcaster(grid, contracts, remotes);
broadcaster.start(simulation);

simulation.start();
print(`[CorpSyndicate] Factory online: ${grid.getNodes().size()} nodes, deterministic tick loop running.`);
