/**
 * Simulation: the deterministic heartbeat of every factory plot.
 *
 * Real frame time is accumulated and consumed in fixed TICK_DT steps, so the
 * simulation result is a pure function of (layouts, tick count) regardless of
 * frame rate. All plots share ONE heartbeat and tick in stable plot order —
 * plots never interact through the sim, so cross-plot determinism holds
 * trivially. A catch-up cap prevents long hitches from spiralling.
 */

import { MAX_CATCHUP_TICKS, TICK_DT } from "shared/constants";
import { FactoryGrid } from "./FactoryGrid";

export class Simulation {
	public tickCount = 0;
	private accumulator = 0;
	private connection: RBXScriptConnection | undefined;
	private readonly afterTick = new Array<(dt: number) => void>();
	private readonly grids: ReadonlyArray<FactoryGrid>;

	constructor(grids: ReadonlyArray<FactoryGrid>) {
		this.grids = grids;
	}

	/** Register a callback run once per simulation tick (contracts, profiling). */
	public onTick(callback: (dt: number) => void): void {
		this.afterTick.push(callback);
	}

	public start(): void {
		if (this.connection !== undefined) return;
		const runService = game.GetService("RunService");
		this.connection = runService.Heartbeat.Connect((frameDt) => {
			this.accumulator += frameDt;
			let steps = 0;
			while (this.accumulator >= TICK_DT && steps < MAX_CATCHUP_TICKS) {
				this.step();
				this.accumulator -= TICK_DT;
				steps++;
			}
			// If we hit the cap, drop the surplus instead of accruing debt forever.
			if (steps === MAX_CATCHUP_TICKS && this.accumulator > TICK_DT) {
				this.accumulator = 0;
			}
		});
	}

	public stop(): void {
		this.connection?.Disconnect();
		this.connection = undefined;
	}

	/** Advance exactly one tick — used by headless tests to drive the sim deterministically. */
	public stepOnce(): void {
		this.step();
	}

	/** One deterministic step: every node ticks exactly once, consumers before producers. */
	private step(): void {
		for (const grid of this.grids) {
			for (const node of grid.getUpdateOrder()) {
				node.tick(TICK_DT);
			}
		}
		for (const callback of this.afterTick) {
			callback(TICK_DT);
		}
		this.tickCount++;
	}
}
