/** A recruit who was pointed at somebody on watch: round behind them, an arm round their shoulders, and good night. */

import { Body } from "server/services/FighterService";
import { Guard } from "server/watch/Guard";
import { apart, footing, sameFloor, WatchTools } from "server/watch/tools";
import { speak } from "server/world/Speech";
import { At } from "shared/watch/senses";

const LULL_SECONDS = 1.5;
/** Walk up to here, and start from here. */
const BEHIND = 2.3;
const STARTS = 3.2;
/** After this long the moment has passed. */
const GIVES_UP_SECONDS = 30;

interface Errand {
	readonly guard: Guard;
	readonly since: number;
	sings: number | undefined;
}

/** Just behind somebody's back. */
export function behind({ root }: Body, away: number): At {
	const at = root.Position.sub(root.CFrame.LookVector.mul(new Vector3(1, 0, 1)).mul(away));
	return { x: at.X, y: root.Position.Y - 3, z: at.Z };
}

export class Errands {
	private readonly errands = new Map<string, Errand>();

	constructor(
		private readonly on: WatchTools,
		private readonly asleep: (guard: Guard) => void,
	) {}

	public send(recruit: Body, guard: Guard): string {
		const { id, name } = recruit.setup;
		this.end(id);
		this.errands.set(id, { guard, since: os.clock(), sings: undefined });
		return `${name} tucks ${guard.plan.name} in`;
	}

	public isOut(id: string): boolean {
		return this.errands.has(id);
	}

	/** Busy with their hands on somebody. Anyone who sees that understands it. */
	public isSinging(id: string): boolean {
		return this.errands.get(id)?.sings !== undefined;
	}

	/** They were told something else. */
	public end(id: string): void {
		const errand = this.errands.get(id);
		if (errand === undefined) return;
		this.errands.delete(id);
		if (errand.sings === undefined) return;
		errand.guard.hold(false);
		this.on.crew.guide(id, undefined);
	}

	public endAll(): void {
		for (const [id] of this.errands) this.end(id);
	}

	public step(now: number): void {
		const { crew, fighters } = this.on;
		for (const [id, errand] of this.errands) {
			const recruit = fighters.get(id);
			const body = errand.guard.body();
			if (recruit === undefined || body === undefined) {
				this.errands.delete(id);
				continue;
			}
			const { guard } = errand;
			if (errand.sings !== undefined) {
				if (now - errand.sings < LULL_SECONDS) continue;
				this.errands.delete(id);
				crew.guide(id, undefined);
				this.asleep(guard);
				crew.recall(id);
				continue;
			}
			if (!guard.isFree() || now - errand.since > GIVES_UP_SECONDS) {
				this.errands.delete(id);
				if (!guard.asleep) speak(recruit.model, "He's not in the mood.");
				crew.recall(id);
				continue;
			}
			const here = footing(recruit);
			const there = footing(body);
			const back = behind(body, BEHIND);
			const inReach = apart(here, there) < STARTS && apart(here, back) < BEHIND && sameFloor(here, there);
			if (!inReach) {
				crew.goHold(id, back, math.max(0, back.y));
				continue;
			}
			errand.sings = now;
			guard.hold(true);
			const mood = "lull";
			crew.guide(id, { at: back, floor: back.y, mood, pace: 6, sneaks: true, status: "Singing him to sleep" });
			this.on.combat.face(recruit, body.root.Position.sub(recruit.root.Position), 0.99);
		}
	}
}
