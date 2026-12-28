/** One job shared by two Bosses. Everything a scenario needs to talk to both of them. */

import { Goal, Scene, Services } from "server/jobs/scene";
import { bossId } from "server/services/CrewService";
import { Family } from "server/services/FamilyService";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Dock, DOCKS } from "shared/jobs/basinLayout";
import { RemoteName } from "shared/remotes";
import { Spot } from "shared/world/districtLayout";

export class PairScene extends Scene {
	constructor(
		on: Services,
		public readonly families: Record<Dock, Family>,
		site: number,
		seed: number,
	) {
		super(on, families.west, site, seed, false, false);
	}

	public bossOf(dock: Dock): Body | undefined {
		return this.on.fighters.get(bossId(this.families[dock].id));
	}

	/** Every body on this job, whichever family they belong to. */
	public everyone(): Array<Body> {
		const out = new Array<Body>();
		for (const dock of DOCKS) {
			const boss = this.bossOf(dock);
			if (boss !== undefined) out.push(boss);
			for (const id of this.on.families.fieldCrew(this.families[dock])) {
				const body = this.on.fighters.get(id);
				if (body !== undefined && body.site === this.site) out.push(body);
			}
		}
		return out;
	}

	public crew(): Array<Body> {
		return this.everyone().filter((each) => !each.setup.isPlayer);
	}

	public tell(message: string): void {
		for (const dock of DOCKS) this.tellOne(dock, message);
	}

	public tellOne(dock: Dock, message: string): void {
		const { gone, player } = this.families[dock];
		if (!gone) this.on.remotes.get(RemoteName.Notice)!.FireClient(player, message);
	}

	public say(who: string, line: string): void {
		for (const dock of DOCKS) this.sayTo(dock, who, line);
	}

	public sayTo(dock: Dock, who: string, line: string): void {
		const { gone, player } = this.families[dock];
		if (!gone) this.on.remotes.get(RemoteName.Caption)!.FireClient(player, who, line);
	}
}

export interface PairScenario {
	readonly starts: Record<Dock, Spot>;
	readonly facing: Spot;
	readonly giveUps: Record<Dock, Spot>;
	build(): Instance;
	begin(): void;
	/** Both cases are where they belong. The Bosses still have to meet. */
	isSecured(): boolean;
	task(dock: Dock): string;
	goal(dock: Dock): Goal | undefined;
	choreFor(boss: Body, here: Spot, dock: Dock): Chore | undefined;
	step?(): void;
	delivered?(itemId: number): void;
	close?(): void;
}
