/**
 * Which raid ends a night against which rival. A raid is a scenario like any
 * job's. The crew with its wounds, the exit, being picked up, a dropped
 * connection and who is left behind are seen to for it. All it has to do is
 * build the place, make use of the tricks and know what is in the car.
 */

import { Scenario, Scene } from "server/jobs/scene";
import { HaleRaid } from "server/night/hale/raid";
import { CrownRaid } from "server/night/nico/raid";
import { RivalId } from "shared/night/rivals";
import { TrickId } from "shared/night/tricks";
import { Goods } from "shared/raid/raidRules";

export interface RaidPlan {
	readonly rival: RivalId;
	/** What they found on the way, and may use here. */
	readonly tricks: ReadonlyArray<TrickId>;
	/** They have never raided anybody. */
	readonly first: boolean;
}

/** `units` is anything but 0 once there is something in the car. */
export interface RaidScenario extends Scenario {
	/** What has been carried to the car so far. */
	taken(): Goods;
}

type Maker = (scene: Scene, plan: RaidPlan) => RaidScenario;

const MAKERS: Record<RivalId, Maker> = {
	hale: (scene, plan) => new HaleRaid(scene, plan),
	nico: (scene, plan) => new CrownRaid(scene, plan),
};

export function makeRaid(scene: Scene, plan: RaidPlan): RaidScenario {
	return MAKERS[plan.rival](scene, plan);
}
