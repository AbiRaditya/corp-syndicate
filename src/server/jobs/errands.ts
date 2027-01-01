/** A recruit who is sent somewhere to do one thing there: wind a winch, throw a breaker, take some keys. */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { inReach } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { Specialty } from "shared/family/familyTypes";
import { High } from "shared/places/place";

const THERE = 5;

interface Errand {
	readonly to: High;
	readonly seconds: number;
	readonly does: () => void;
	since?: number;
}

export function hasTalent(scene: Scene, recruit: Body, specialty: Specialty): boolean {
	return scene.on.families.recruitOf(scene.family, recruit.setup.id)?.specialty === specialty;
}

/** On this floor, and close. */
export function isAt(scene: Scene, body: Body, spot: High, reach: number): boolean {
	return inReach({ ...scene.spotOf(body), y: scene.on.fighters.standingAt(body).y }, spot, reach);
}

export class JobErrands {
	private readonly errands = new Map<string, Errand>();

	constructor(private readonly scene: Scene) {}

	/** Off they go. Once there it takes them this long. */
	public send({ setup }: Body, to: High, seconds: number, does: () => void): void {
		this.scene.on.crew.goHold(setup.id, this.scene.world(to), to.y ?? 0);
		this.errands.set(setup.id, { to, seconds, does });
	}

	/** Something else to do, or back to the Boss. */
	public drop({ setup }: Body): void {
		this.errands.delete(setup.id);
	}

	/** Call it a few times a second. */
	public step(): void {
		const { scene } = this;
		const now = scene.now();
		for (const [id, errand] of this.errands) {
			const body = scene.on.fighters.get(id);
			if (body === undefined || !isUp(body.fighter)) {
				this.errands.delete(id);
				continue;
			}
			if (!isAt(scene, body, errand.to, THERE)) continue;
			errand.since ??= now;
			if (now - errand.since < errand.seconds) continue;
			this.errands.delete(id);
			errand.does();
		}
	}
}
