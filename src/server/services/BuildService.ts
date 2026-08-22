/**
 * BuildService: every player-driven factory mutation flows through here.
 *
 * Request lifecycle (identical for single places, batched drag-paints,
 * removes and splitter edits):
 *
 *   remote → RemoteGuard (types/ranges/rate) → ownership (plot claim)
 *   → policy hooks (tech unlock / funds — wired in M2) → grid mutation
 *   → layout delta broadcast → BuildResult verdict
 *
 * The service core is Instance-free so headless tests exercise the exact
 * validation chain hostile clients would hit.
 */

import { PLOT_SIZE } from "shared/plot";
import { Direction, NodeKind, PortSide } from "shared/types";
import { FactoryGrid } from "../factory/FactoryGrid";
import { RemoteGuard } from "./RemoteGuard";

export type PolicyHook = (kind: NodeKind, plotIndex: number) => true | string;

export interface BuildDeps {
	/** plotIndex → grid. Mutations happen only through these. */
	readonly gridFor: (plotIndex: number) => FactoryGrid | undefined;
	readonly guard: RemoteGuard;
	/** Optional M2 hooks; default allows everything at zero cost. */
	readonly canPlaceKind?: PolicyHook;
	/** Charged through the ledger right before a successful placement. */
	readonly chargeFor?: (kind: NodeKind, plotIndex: number) => boolean;
	/** Paid out after a successful removal. */
	readonly refundFor?: (kind: NodeKind, plotIndex: number) => void;
}

export class BuildService {
	constructor(private readonly deps: BuildDeps) {}

	private static readonly MAX_PLOTS = 64;

	private resolve(plotIndex: number): FactoryGrid | undefined {
		if (plotIndex !== math.floor(plotIndex) || plotIndex < 0 || plotIndex >= BuildService.MAX_PLOTS)
			return undefined;
		return this.deps.gridFor(plotIndex);
	}

	public place(
		playerPlot: number,
		cellX: number,
		cellZ: number,
		rotation: number,
		kind: number,
		config?: object,
		tag?: number,
	): { ok: boolean; reason?: string; tag?: number } {
		const kindV = this.deps.guard.kind(kind);
		const rot = this.deps.guard.rotation(rotation);
		if (kindV === undefined || rot === undefined) return { ok: false, reason: "bad_kind_or_rotation", tag };
		const localCell = this.deps.guard.cell({ x: cellX, z: cellZ });
		if (localCell === undefined) return { ok: false, reason: "bad_cell", tag };
		const guarded = this.deps.guard.ownedCell(localCell, playerPlot);
		if (guarded === undefined) return { ok: false, reason: "not_your_plot", tag };
		if (
			guarded.local.x < 0 ||
			guarded.local.x >= PLOT_SIZE ||
			guarded.local.z < 0 ||
			guarded.local.z >= PLOT_SIZE
		) {
			return { ok: false, reason: "out_of_bounds", tag };
		}
		const grid = this.resolve(guarded.plotIndex);
		if (grid === undefined) return { ok: false, reason: "no_grid", tag };
		const policy = this.deps.canPlaceKind?.(kindV, guarded.plotIndex);
		if (policy !== undefined && policy !== true) return { ok: false, reason: policy as string, tag };
		let cleanConfig;
		if (config !== undefined) {
			cleanConfig = this.deps.guard.config(config);
			// A provided-but-invalid config rejects the whole placement rather
			// than silently placing with defaults.
			if (cleanConfig === undefined) return { ok: false, reason: "bad_config", tag };
		}
		const node = grid.place(kindV, guarded.local, rot as Direction, cleanConfig);
		if (node === undefined) return { ok: false, reason: "occupied", tag };
		return { ok: true, tag };
	}

	public remove(
		playerPlot: number,
		cellX: number,
		cellZ: number,
		tag?: number,
	): { ok: boolean; reason?: string; tag?: number } {
		const worldCell = this.deps.guard.cell({ x: cellX, z: cellZ });
		if (worldCell === undefined) return { ok: false, reason: "bad_cell", tag };
		const guarded = this.deps.guard.ownedCell(worldCell, playerPlot);
		if (guarded === undefined) return { ok: false, reason: "not_your_plot", tag };
		const grid = this.resolve(guarded.plotIndex);
		if (grid === undefined) return { ok: false, reason: "no_grid", tag };
		const node = grid.getNodeAt(guarded.local);
		if (node === undefined) return { ok: false, reason: "empty_cell", tag };
		grid.remove(node.id);
		this.deps.refundFor?.(node.kind, guarded.plotIndex);
		return { ok: true, tag };
	}

	public configureSplitter(
		playerPlot: number,
		cellX: number,
		cellZ: number,
		rules: unknown,
		defaultSide: number,
		tag?: number,
	): { ok: boolean; reason?: string; tag?: number } {
		const worldCell = this.deps.guard.cell({ x: cellX, z: cellZ });
		if (worldCell === undefined) return { ok: false, reason: "bad_cell", tag };
		const guarded = this.deps.guard.ownedCell(worldCell, playerPlot);
		if (guarded === undefined) return { ok: false, reason: "not_your_plot", tag };
		const side = this.deps.guard.portSide(defaultSide);
		const validatedRules = this.deps.guard.rules(rules);
		if (side === undefined || validatedRules === undefined) return { ok: false, reason: "bad_rules", tag };
		const grid = this.resolve(guarded.plotIndex);
		if (grid === undefined) return { ok: false, reason: "no_grid", tag };
		const node = grid.getNodeAt(guarded.local);
		if (node === undefined || node.kind !== NodeKind.SmartSplitter)
			return { ok: false, reason: "not_a_splitter", tag };

		// Id- and cell-preserving reconfiguration keeps network keys stable.
		const swapped = grid.replaceConfig(node.id, {
			rules: validatedRules,
			defaultSide: side as PortSide,
		});
		if (!swapped) return { ok: false, reason: "rebuild_failed", tag };
		return { ok: true, tag };
	}

	/**
	 * Batched drag-paint. All-or-nothing per entry: valid entries place even
	 * if a sibling fails (paint UX), but every entry is still individually
	 * validated — one bad payload never poisons the rest.
	 */
	public placeBatch(
		playerPlot: number,
		entries: ReadonlyArray<unknown>,
		tag?: number,
	): { ok: boolean; placed: number; rejected: number; tag?: number } {
		let placed = 0;
		let rejected = 0;
		for (const entry of entries) {
			if (!typeIs(entry, "table")) {
				rejected++;
				continue;
			}
			const rec = entry as Record<string, unknown>;
			const result = this.place(
				playerPlot,
				rec.cellX as number,
				rec.cellZ as number,
				rec.rotation as number,
				rec.kind as number,
				rec.config as object | undefined,
				tag,
			);
			if (result.ok) placed++;
			else rejected++;
		}
		return { ok: rejected === 0 || placed > 0, placed, rejected, tag };
	}

	public inspect(
		playerPlot: number,
		cellX: number,
		cellZ: number,
	): { ok: boolean; reason?: string; kind?: number; state?: number; buffers?: string; config?: object } {
		const worldCell = this.deps.guard.cell({ x: cellX, z: cellZ });
		if (worldCell === undefined) return { ok: false, reason: "bad_cell" };
		const guarded = this.deps.guard.ownedCell(worldCell, playerPlot);
		if (guarded === undefined) return { ok: false, reason: "not_your_plot" };
		const grid = this.resolve(guarded.plotIndex);
		if (grid === undefined) return { ok: false, reason: "no_grid" };
		const node = grid.getNodeAt(guarded.local);
		if (node === undefined) return { ok: false, reason: "empty_cell" };
		return {
			ok: true,
			kind: node.kind,
			state: node.state,
			buffers: node.debugBuffers(),
			config: node.schema.config,
		};
	}
}
