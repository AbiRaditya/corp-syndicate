/** The place itself, as the job has described it, in the world's own studs. */

import { Scene } from "server/jobs/scene";
import { apart, sameFloor } from "server/watch/tools";
import { RemoteName } from "shared/remotes";
import { WatchEvent } from "shared/watch/events";
import { DarkCorner, HidingPlace, Place, WatchPlan } from "shared/watch/plan";
import { At } from "shared/watch/senses";

/** Close enough to use something. */
export const TOUCH = 5.5;

export class Ground {
	constructor(
		public readonly scene: Scene,
		public readonly plan: WatchPlan,
	) {}

	public world(at: Place): At {
		const { x, z } = this.scene.world(at);
		return { x, y: at.y ?? 0, z };
	}

	public isNear(at: At, place: Place, reach = TOUCH): boolean {
		const there = this.world(place);
		return sameFloor(at, there) && apart(at, there) <= reach;
	}

	public hidingNear(at: At, reach: number): HidingPlace | undefined {
		return this.plan.hiding?.find((place) => this.isNear(at, place, reach));
	}

	public isIn(at: At, corner: DarkCorner): boolean {
		return this.isNear(at, corner, corner.reach);
	}

	public tell(event: WatchEvent): void {
		const { family } = this.scene;
		if (!family.gone) this.scene.on.remotes.get(RemoteName.Watch)!.FireClient(family.player, event);
	}
}
