/**
 * Broadcaster: the only bridge between simulation state and clients.
 *
 * - Layout: full Array<PlacedNodeSchema> sent on join and after edits. Static.
 * - Snapshots: at SNAPSHOT_INTERVAL, packed conveyor item positions plus
 *   machine states. Clients interpolate between snapshots by advancing item
 *   positions at the conveyor's known speed — the server never replicates
 *   per-frame motion, and no item ever exists as a physical object.
 * - Contracts: progress/IPM/credits once per second.
 */

import { SNAPSHOT_INTERVAL } from "shared/constants";
import { RemoteName } from "shared/remotes";
import { FactorySnapshot, MachineState, NodeKind, PackedConveyorItems, PlacedNodeSchema } from "shared/types";
import { ContractManager } from "../contracts/ContractManager";
import { FactoryGrid } from "../factory/FactoryGrid";
import { Conveyor } from "../factory/nodes/Conveyor";
import { Simulation } from "../factory/Simulation";

const CONTRACTS_INTERVAL = 1;

export class Broadcaster {
	private snapshotTimer = 0;
	private contractsTimer = 0;

	constructor(
		private readonly grid: FactoryGrid,
		private readonly contracts: ContractManager,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
	) {}

	public start(simulation: Simulation): void {
		const players = game.GetService("Players");
		players.PlayerAdded.Connect((player) => this.sendLayout(player));
		for (const player of players.GetPlayers()) {
			this.sendLayout(player);
		}

		simulation.onTick((dt) => {
			this.snapshotTimer += dt;
			if (this.snapshotTimer >= SNAPSHOT_INTERVAL) {
				this.snapshotTimer = 0;
				this.remotes.get(RemoteName.Snapshot)!.FireAllClients(this.buildSnapshot());
			}
			this.contractsTimer += dt;
			if (this.contractsTimer >= CONTRACTS_INTERVAL) {
				this.contractsTimer = 0;
				this.remotes.get(RemoteName.Contracts)!.FireAllClients(this.contracts.getUpdate());
			}
		});
	}

	public sendLayout(player: Player): void {
		const layout = new Array<PlacedNodeSchema>();
		for (const node of this.grid.getNodes()) {
			layout.push(node.schema);
		}
		this.remotes.get(RemoteName.LayoutSync)!.FireClient(player, layout);
	}

	private buildSnapshot(): FactorySnapshot {
		const conveyors = new Map<number, PackedConveyorItems>();
		const machineStates = new Map<number, MachineState>();
		for (const node of this.grid.getNodes()) {
			if (node.kind === NodeKind.Conveyor) {
				conveyors.set(node.id, (node as Conveyor).packItems());
			} else {
				machineStates.set(node.id, node.state);
			}
		}
		return { conveyors, machineStates };
	}
}
