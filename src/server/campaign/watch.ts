/**
 * Something makes the same round again and again, past a few places that look
 * alike. Only at one of them does the thing happen that a Boss came to see.
 */

import { ChapterScene, paintRing } from "server/campaign/chapterScene";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildSign } from "server/world/WorldBuilder";
import { Spot } from "shared/world/districtLayout";

const RING = Color3.fromRGB(236, 182, 44);
/** From this close there is nothing left to guess, so standing next to it counts too. */
const BESIDE = 13;
/** Long enough to see what happens before naming the place. */
const LOOK_FIRST = 1;

export interface Lookout {
	readonly at: Spot;
	readonly title: string;
}

export abstract class WatchScene extends ChapterScene {
	protected abstract readonly lookouts: ReadonlyArray<Lookout>;
	/** In, past every place, and away. */
	protected abstract readonly route: ReadonlyArray<Spot>;
	/** Which one it is, counted from 0. */
	protected abstract readonly telling: number;
	protected abstract readonly speed: number;
	protected abstract readonly pause: number;
	/** "Mark this booth" */
	protected abstract readonly mark: string;
	protected mover: PVInstance | undefined;
	/** A wrong guess makes the clue easier to see. */
	protected hinted = false;
	private stop = -1;
	private stoppedAt = 0;

	protected abstract buildMover(level: Instance): PVInstance;
	/** It has stopped here. Show what goes on. */
	protected abstract show(stop: number): void;
	protected abstract wrong(): void;
	protected abstract right(): void;

	public begin(): void {
		const { scene, level } = this;
		if (level === undefined) return;
		for (const { at, title } of this.lookouts) {
			paintRing(scene, at, RING, level);
			buildSign(title, scene.place(at, 9), new Vector3(0, 0, 1), 9, level);
		}
		this.mover = this.buildMover(level);
		this.round();
	}

	private round(): void {
		this.driveTo(0);
	}

	private driveTo(stop: number): void {
		const { scene, mover, route } = this;
		if (mover === undefined || this.level?.Parent === undefined) return;
		const flat = ({ x, z }: Spot) => new Vector3(x, 0, z);
		const last = stop >= route.size() - 2;
		scene.send(mover, [flat(route[stop]), flat(route[stop + 1])], this.speed, {
			arrived: () => {
				if (last) {
					this.round();
					return;
				}
				this.stop = stop;
				this.stoppedAt = scene.now();
				this.show(stop);
				task.delay(this.pause, () => {
					if (this.isDone()) return;
					this.stop = -1;
					this.driveTo(stop + 1);
				});
			},
		});
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { stop } = this;
		if (this.isDone() || stop < 0 || this.scene.now() - this.stoppedAt < LOOK_FIRST) return undefined;
		const watching = this.lookouts.some(({ at }) => this.near(here, at));
		if (!watching && !this.near(here, this.route[stop + 1], BESIDE)) return undefined;
		return { key: `mark ${stop}`, label: this.mark, seconds: 0.4, done: () => this.guess(stop) };
	}

	private guess(stop: number): void {
		if (stop !== this.telling) {
			this.hinted = true;
			this.wrong();
			return;
		}
		this.right();
		this.finish();
	}

	public goal(): Goal | undefined {
		if (this.hinted) return { at: this.route[this.telling + 1], label: "Look here" };
		const [first] = this.lookouts;
		return { at: first.at, label: "Watch from here" };
	}
}
