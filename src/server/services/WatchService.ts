/** Keeps every place where people are on watch, and passes on to it what happens there. */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { WatchTools } from "server/watch/tools";
import { Watch } from "server/watch/Watch";
import { WatchPlan } from "shared/watch/plan";

export class WatchService {
	/** By the numbered place they are in. */
	private readonly watches = new Map<number, Watch>();

	constructor(private readonly on: WatchTools) {
		const { combat, crew, hands } = on;
		hands.offer((body) => this.watches.get(body.site)?.choreFor(body));
		combat.onSound = (by, kind) => this.watches.get(by.site)?.fought(by, kind);
		const told = combat.onInterrupted;
		combat.onInterrupted = (id) => {
			told(id);
			const site = on.fighters.get(id)?.site;
			if (site !== undefined) this.watches.get(site)?.hurt(id);
		};
		crew.onTold = (recruit) => this.watches.get(recruit.site)?.told(recruit);
		crew.onErrand = (recruit, at) => this.watches.get(recruit.site)?.pointed(recruit, at);
	}

	public open(scene: Scene, plan: WatchPlan): Watch {
		this.watches.get(scene.site)?.end();
		const watch = new Watch(this.on, scene, plan);
		this.watches.set(scene.site, watch);
		return watch;
	}

	public toss(boss: Body, aim: Vector3): void {
		this.watches.get(boss.site)?.toss(boss, aim);
	}

	/** Call it a few times a second. Whatever place is closed ends its watch here. */
	public step(): void {
		for (const [site, watch] of this.watches) {
			if (!watch.isOver()) {
				watch.step();
				continue;
			}
			watch.end();
			this.watches.delete(site);
		}
	}
}
