/** What the last calls of the Bell Street story share: people who only play a part, and things that happen later. */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Actor, Look } from "server/jobs/tuesday/actor";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Specialty } from "shared/family/familyTypes";
import { JobId } from "shared/jobs/catalog";
import { Spot } from "shared/world/districtLayout";

export abstract class StoryJob implements Scenario {
	public abstract readonly start: Spot;
	public abstract readonly facing: Spot;
	public abstract readonly leave: string;
	protected level!: Folder;
	private readonly cast = new Array<Actor>();
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(protected readonly scene: Scene) {}

	public abstract build(): Instance;
	public abstract begin(): void;
	public abstract exit(): Spot;
	public abstract task(): string;
	public abstract units(): number;
	public abstract goal(): Goal | undefined;
	public abstract choreFor(boss: Body, here: Spot): Chore | undefined;

	/** Whatever this version checks every moment. */
	protected tick(): void {}

	public step(): void {
		const now = this.scene.now();
		const ready = this.due.filter((each) => each.at <= now);
		if (ready.size() > 0) {
			this.due = this.due.filter((each) => each.at > now);
			for (const each of ready) each.run();
		}
		this.tick();
		for (const actor of this.cast) actor.step();
	}

	protected later(seconds: number, run: () => void): void {
		this.due.push({ at: this.scene.now() + seconds, run });
	}

	protected add(look: Look, spot: Spot, facing: Spot): Actor {
		const actor = new Actor(this.scene, look, this.level, spot, facing);
		this.cast.push(actor);
		return actor;
	}

	/** What only happens once in the story is not told again on a repeat. */
	protected firstTime(job: JobId): boolean {
		return this.scene.family.state.cleared[job] !== true;
	}

	protected isA(recruit: Body, specialty: Specialty): boolean {
		return this.scene.on.families.recruitOf(this.scene.family, recruit.setup.id)?.specialty === specialty;
	}
}
