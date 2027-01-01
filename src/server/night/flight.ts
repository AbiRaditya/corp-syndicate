/** The boss of the place takes what he cares about most, runs for it with it, and is gone unless somebody stops him in time. */

import { Scene } from "server/jobs/scene";
import { Runner } from "server/night/runner";
import { Guard } from "server/watch/Guard";
import { High } from "shared/places/place";

export interface FlightPlan {
	readonly guard: Guard;
	readonly way: ReadonlyArray<High>;
	readonly pace: number;
	/** He has it once this many stops are behind him. */
	readonly grabsAfter: number;
	/** Seconds at the end of the way until he is off. */
	readonly waits: number;
	/** False when somebody was quicker. */
	readonly takes: () => boolean;
	/** He has it in his hand now. */
	readonly grabbed: () => void;
	/** He has got to the end of his way. */
	readonly waiting?: () => void;
	/** It lies here again. */
	readonly drops: (at: High) => void;
	/** Time to go. False when there is no way out, and then he stays and fights for it. */
	readonly leaves: () => boolean;
}

export class Flight {
	private readonly runner: Runner;
	private has = false;
	private leavesAt: number | undefined;
	private over = false;

	constructor(
		private readonly scene: Scene,
		private readonly plan: FlightPlan,
	) {
		this.runner = new Runner(scene, plan.guard, plan.way, plan.pace);
	}

	public isOver(): boolean {
		return this.over;
	}

	/** Call it a few times a second. */
	public step(now: number): void {
		if (this.over) return;
		const { plan, runner } = this;
		const how = runner.step();
		if (how === "fell") {
			this.drop();
			return;
		}
		if (!this.has && runner.passed >= plan.grabsAfter) {
			if (!plan.takes()) {
				this.over = true;
				runner.release();
				return;
			}
			this.has = true;
			runner.hold();
			plan.grabbed();
		}
		if (how !== "there" || !this.has) return;
		if (this.leavesAt === undefined) {
			this.leavesAt = now + plan.waits;
			plan.waiting?.();
		}
		if (now < this.leavesAt) return;
		if (plan.leaves()) {
			this.over = true;
			this.scene.on.crew.dismiss(plan.guard.id);
			return;
		}
		this.drop();
		runner.release();
	}

	/** He lies there, or would rather have both hands free. Either way it is on the ground beside him. */
	private drop(): void {
		this.over = true;
		const body = this.plan.guard.body();
		if (!this.has || body === undefined) return;
		this.runner.letGo();
		const { y } = this.scene.on.fighters.standingAt(body);
		this.plan.drops({ ...this.scene.spotOf(body), y });
	}
}
