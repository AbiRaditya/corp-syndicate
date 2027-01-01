/** What a driver, a fixer, an enforcer and a lookout can each do at the steelworks when they are sent to the right spot. */

import { hasTalent, isAt, JobErrands } from "server/jobs/errands";
import { Scene } from "server/jobs/scene";
import { Hook } from "server/places/hazards";
import { Body } from "server/services/FighterService";
import { isUp } from "shared/combat/combatRules";
import { ANSWERS, BREAKER, DOCK_GATE, HOOK } from "shared/jobs/payroll";
import { High } from "shared/places/place";
import { CAR_BOOT } from "shared/places/steelworks";
import { Spot } from "shared/world/districtLayout";

const REACH = 10;
const THERE = 5;
/** How wide the way of the hook is. */
const IN_THE_WAY = 5;

export interface Asked {
	readonly isCarHere: () => boolean;
	readonly bringCar: () => void;
	readonly fixLine: () => void;
}

export class Talents {
	private readonly errands: JobErrands;
	/** Whoever stays at the lever of the hook, and sends it when it pays. */
	private readonly minding = new Set<string>();

	constructor(
		private readonly scene: Scene,
		private readonly hook: Hook,
		private readonly asked: Asked,
	) {
		this.errands = new JobErrands(scene);
	}

	/** Somebody on their feet who sees what others miss. */
	public lookout(): Body | undefined {
		return this.scene.crew().find((body) => hasTalent(this.scene, body, "lookout") && isUp(body.fighter));
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		const { asked, scene } = this;
		if (hasTalent(scene, recruit, "driver") && asked.isCarHere() && scene.near(at, DOCK_GATE, REACH))
			return this.go(recruit, CAR_BOOT, 1, asked.bringCar, ANSWERS.driver);
		if (hasTalent(scene, recruit, "fixer") && scene.near(at, BREAKER, REACH))
			return this.go(recruit, BREAKER, 1.5, asked.fixLine, ANSWERS.fixer);
		const mind = () => this.minding.add(recruit.setup.id);
		if (hasTalent(scene, recruit, "enforcer") && scene.near(at, HOOK.lever, REACH))
			return this.go(recruit, HOOK.lever, 0.5, mind, ANSWERS.enforcer);
		return undefined;
	}

	private go(who: Body, to: High, seconds: number, does: () => void, answer: string): string {
		this.errands.send(who, to, seconds, does);
		return answer;
	}

	public step(loud: boolean): void {
		this.errands.step();
		if (loud && this.minding.size() > 0 && this.hook.isReady()) this.mindHook();
	}

	/** Something else to do, or back to the Boss. */
	public reordered(recruit: Body): void {
		this.errands.drop(recruit);
		this.minding.delete(recruit.setup.id);
	}

	private mindHook(): void {
		const { scene } = this;
		const bodyOf = (id: string) => scene.on.fighters.get(id);
		const isThere = [...this.minding].some((id) => {
			const body = bodyOf(id);
			return body !== undefined && isUp(body.fighter) && isAt(scene, body, HOOK.lever, THERE + 1);
		});
		if (!isThere) return;
		const isHit = (body: Body | undefined) => {
			if (body === undefined || !isUp(body.fighter)) return false;
			const { x, z } = scene.spotOf(body);
			return math.abs(x - HOOK.from.x) < IN_THE_WAY && z > HOOK.from.z && z < HOOK.to.z;
		};
		const ours = isHit(scene.boss()) || scene.crew().some(isHit);
		if (!ours && scene.rivals.some((id) => isHit(bodyOf(id)))) this.hook.send();
	}
}
