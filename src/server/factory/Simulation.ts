/**
 * Simulation: the deterministic heartbeat of the factory.
 *
 * Real frame time is accumulated and consumed in fixed TICK_DT steps, so the
 * simulation result is a pure function of (layout, tick count) regardless of
 * frame rate. A catch-up cap prevents a long hitch from spiralling; the sim
 * slows down rather than exploding, and stays deterministic either way.
 */

import { MAX_CATCHUP_TICKS, TICK_DT } from "shared/constants";
import { FactoryGrid } from "./FactoryGrid";

export class Simulation {
	public tickCount = 0;
	private accumulator = 0;
	private connection: RBXScriptConnection | undefined;
	private readonly afterTick = new Array<(dt: number) => void>();

	constructor(private readonly grid: FactoryGrid) {}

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
		for (const node of this.grid.getUpdateOrder()) {
			node.tick(TICK_DT);
		}
		for (const callback of this.afterTick) {
			callback(TICK_DT);
		}
		this.tickCount++;
	}
}
