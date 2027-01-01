/**
 * A job told in stages. Each stage knows what there is to do, what can be done
 * there, and where to begin again if everybody goes down. Going from one to
 * the next is up to the job, so there can be more than one way through.
 */

import { Comeback, Goal, Scenario, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Aftermath } from "shared/jobs/deeds";
import { Place } from "shared/places/place";
import { Rect, Spot } from "shared/world/districtLayout";

export interface Beat {
	/** What to do now, in a few words. */
	readonly task: string | (() => string);
	readonly goal?: Goal | (() => Goal | undefined);
	/** Anything one can do here besides what is always possible. */
	readonly chores?: (boss: Body, here: Spot) => Chore | undefined;
	/** On getting here, and again after a second chance. */
	readonly enter?: () => void;
	/** Ten times a second. */
	readonly step?: () => void;
	/** Where they get up if everybody goes down. Without one it is where the last stage with one began. */
	readonly from?: Comeback;
}

export abstract class StagedJob<Id extends string> implements Scenario {
	public abstract readonly start: Spot;
	public abstract readonly facing: Spot;
	public abstract readonly leave: string;
	public readonly bounds: Rect;
	protected level: Instance | undefined;
	protected beat!: Id;
	private from: Comeback | undefined;
	private readonly waiting = new Set<thread>();
	private closed = false;

	constructor(
		protected readonly scene: Scene,
		protected readonly place: Place,
	) {
		this.bounds = place.bounds;
	}

	protected abstract readonly beats: Record<Id, Beat>;
	/** Put the place together. */
	protected abstract raise(): Instance;
	public abstract begin(): void;
	public abstract exit(): Spot;
	public abstract units(): number;
	/** Put rivals and things back to where this stage began. */
	protected abstract putBack(beat: Id): void;
	public abstract aftermath(): Aftermath;

	public build(): Instance {
		this.level = this.raise();
		return this.level;
	}

	protected go(beat: Id): void {
		if (this.closed) return;
		this.beat = beat;
		const { enter, from } = this.beats[beat];
		if (from !== undefined) this.from = from;
		enter?.();
	}

	/** Later, unless it is over by then. */
	protected after(seconds: number, what: () => void): void {
		const wait: thread = task.delay(seconds, () => {
			this.waiting.delete(wait);
			if (!this.closed) what();
		});
		this.waiting.add(wait);
	}

	public task(): string {
		const { task: text } = this.beats[this.beat];
		return typeIs(text, "string") ? text : text();
	}

	public goal(): Goal | undefined {
		const { goal } = this.beats[this.beat];
		return typeIs(goal, "function") ? goal() : goal;
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		return this.beats[this.beat].chores?.(boss, here);
	}

	public step(): void {
		this.beats[this.beat].step?.();
	}

	public secondChance(): Comeback | undefined {
		if (this.from === undefined) return undefined;
		this.putBack(this.beat);
		return this.from;
	}

	public close(): void {
		this.closed = true;
		for (const wait of this.waiting) task.cancel(wait);
		this.waiting.clear();
	}
}
