/**
 * Broadcaster v2: subscription-based replication with delta snapshots.
 *
 * - A player is ALWAYS subscribed to their own plot, plus any plot their
 *   character stands on (proximity visiting), plus nothing else.
 * - Snapshots are per-plot and delta-encoded: only conveyors whose packed
 *   item arrays changed and machines whose state changed are sent. A full
 *   re-sync rides along every FULL_SYNC_INTERVAL snapshots so drift heals.
 * - LayoutSync goes exactly to the subscribers of the edited plot.
 */

import { CELL_SIZE, SNAPSHOT_INTERVAL } from "shared/constants";
import { PLOT_COUNT, plotIndexOf, plotWorldOffsetX, PLOT_SIZE } from "shared/plot";
import { RemoteName } from "shared/remotes";

import { ContractsUpdate, FactorySnapshot, MachineState, PackedConveyorItems, PlacedNodeSchema } from "shared/types";

const FULL_SYNC_INTERVAL = 50;
const PROXIMITY_PERIOD = 1;

interface PlotSubscription {
	readonly own: number;
	readonly visiting: Set<number>;
}

export class Broadcaster {
	private readonly subscriptions = new Map<Player, PlotSubscription>();
	private readonly lastConveyors = new Map<number, Map<number, string>>();
	private readonly lastStates = new Map<number, Map<number, MachineState>>();
	private snapshotTimer = 0;
	private contractsTimer = 0;
	private proximityTimer = 0;
	private snapshotSeq = 0;

	constructor(
		private readonly gridForPlot: (plotIndex: number) => PlacedNodeSchema[] | undefined,
		private readonly packPlot: (plotIndex: number) => {
			conveyors: Map<number, PackedConveyorItems>;
			states: Map<number, MachineState>;
		},
		private readonly contractsFor: (player: Player) => ContractsUpdate | undefined,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
	) {}

	// ── Subscription lifecycle ────────────────────────────────────────────

	public assignOwnPlot(player: Player, plotIndex: number): void {
		this.subscriptions.set(player, { own: plotIndex, visiting: new Set<number>() });
		this.sendAssignment(player, plotIndex);
		// Re-announce shortly after join: remotes fired before client scripts
		// connect are dropped, so one retry closes that race.
		task.delay(3, () => {
			const sub = this.subscriptions.get(player);
			if (sub !== undefined && sub.own === plotIndex) {
				this.sendAssignment(player, plotIndex);
				this.sendLayout(player, plotIndex);
			}
		});
	}

	private sendAssignment(player: Player, plotIndex: number): void {
		this.remotes.get(RemoteName.PlotAssignment)?.FireClient(player, {
			plotIndex,
			originX: plotWorldOffsetX(plotIndex),
			size: PLOT_SIZE,
		});
	}

	public releasePlayer(player: Player): void {
		this.subscriptions.delete(player);
	}

	public subscriberCount(): number {
		return this.subscriptions.size();
	}

	/** Broadcast a fresh layout of one plot to its subscribers after an edit. */
	public layoutChanged(plotIndex: number): void {
		for (const [player, sub] of this.subscriptions) {
			if (sub.own === plotIndex || sub.visiting.has(plotIndex)) this.sendLayout(player, plotIndex);
		}
	}

	private subscribes(sub: PlotSubscription, plotIndex: number): boolean {
		return sub.own === plotIndex || sub.visiting.has(plotIndex);
	}

	private sendLayout(player: Player, plotIndex: number): void {
		const nodes = this.gridForPlot(plotIndex);
		if (nodes === undefined) return;
		const copy: Array<PlacedNodeSchema> = [];
		for (const n of nodes) copy.push(n);
		this.remotes.get(RemoteName.LayoutSync)?.FireClient(player, plotIndex, copy);
	}

	// ── Tick-driven feeds ─────────────────────────────────────────────────

	public start(
		simulationTicks: (cb: (dt: number) => void) => void,
		heartbeat: (cb: (dt: number) => void) => void,
	): void {
		simulationTicks((dt) => {
			this.snapshotTimer += dt;
			if (this.snapshotTimer >= SNAPSHOT_INTERVAL) {
				this.snapshotTimer = 0;
				this.snapshotSeq++;
				this.broadcastSnapshots();
			}
			this.contractsTimer += dt;
			if (this.contractsTimer >= 1) {
				this.contractsTimer = 0;
				for (const [player] of this.subscriptions) {
					const update = this.contractsFor(player);
					if (update !== undefined) this.remotes.get(RemoteName.Contracts)?.FireClient(player, update);
				}
			}
		});
		heartbeat((dt) => {
			this.proximityTimer += dt;
			if (this.proximityTimer >= PROXIMITY_PERIOD) {
				this.proximityTimer = 0;
				this.updateProximitySubscriptions();
			}
		});
	}

	private updateProximitySubscriptions(): void {
		const players = game.GetService("Players");
		for (const player of players.GetPlayers()) {
			const sub = this.subscriptions.get(player);
			if (sub === undefined) continue;
			const character = player.Character;
			const root =
				character !== undefined
					? (character.FindFirstChild("HumanoidRootPart") as BasePart | undefined)
					: undefined;
			const nextVisiting = new Set<number>();
			if (root !== undefined) {
				const cell = { x: math.floor(root.Position.X / CELL_SIZE), z: math.floor(root.Position.Z / CELL_SIZE) };
				const plotIndex = plotIndexOf(cell);
				if (plotIndex >= 0 && plotIndex !== sub.own) nextVisiting.add(plotIndex);
			}
			// Diff: send layouts for newly visited plots.
			for (const idx of nextVisiting) {
				if (!sub.visiting.has(idx)) this.sendLayout(player, idx);
			}
			sub.visiting.clear();
			for (const idx of nextVisiting) sub.visiting.add(idx);
		}
	}

	private broadcastSnapshots(): void {
		for (let plotIndex = 0; plotIndex < PLOT_COUNT; plotIndex++) {
			const fresh = this.packPlot(plotIndex);
			if (fresh.conveyors.size() === 0 && fresh.states.size() === 0) continue;

			let lastC = this.lastConveyors.get(plotIndex);
			let lastS = this.lastStates.get(plotIndex);
			if (lastC === undefined) {
				lastC = new Map<number, string>();
				this.lastConveyors.set(plotIndex, lastC);
			}
			if (lastS === undefined) {
				lastS = new Map<number, MachineState>();
				this.lastStates.set(plotIndex, lastS);
			}

			const fullResync = this.snapshotSeq % FULL_SYNC_INTERVAL === 0;
			const deltaConveyors = new Map<number, PackedConveyorItems>();
			const deltaStates = new Map<number, MachineState>();

			for (const [id, packed] of fresh.conveyors) {
				let key = "";
				for (const v of packed) key += "%.3f".format(v) + ",";
				const prev = lastC.get(id);
				if (fullResync || prev === undefined || prev !== key) {
					deltaConveyors.set(id, packed);
					lastC.set(id, key);
				}
			}
			for (const [id, state] of fresh.states) {
				const prev = lastS.get(id);
				if (fullResync || prev === undefined || prev !== state) {
					deltaStates.set(id, state);
					lastS.set(id, state);
				}
			}

			if (deltaConveyors.size() === 0 && deltaStates.size() === 0) continue;
			const payload: FactorySnapshot = { conveyors: deltaConveyors, machineStates: deltaStates };
			for (const [player, sub] of this.subscriptions) {
				if (sub.own === plotIndex || sub.visiting.has(plotIndex)) {
					this.remotes.get(RemoteName.Snapshot)?.FireClient(player, plotIndex, payload);
				}
			}
		}
	}
}
