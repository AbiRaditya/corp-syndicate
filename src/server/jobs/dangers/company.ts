/** Another crew that wants the same thing. They come in from the street a while after you, and they are nobody's friends. */

import { Scene } from "server/jobs/scene";
import { isUp } from "shared/combat/combatRules";
import { Skills } from "shared/family/crewTraits";
import { Place } from "shared/watch/plan";

/** Time to get in, and to have a look at what there is. */
const COMES_AFTER = 40;
const LOOKS_AGAIN = 4;
const SKILLS: Skills = { level: 2, trait: "steady", specialty: "enforcer" };
const PEOPLE = [
	{ name: "Somebody else", weapon: "bat" },
	{ name: "Somebody else's cousin", weapon: "crowbar" },
] as const;
const JACKET = Color3.fromRGB(122, 96, 40);

export class Company {
	private readonly from: number;
	private people: ReadonlyArray<string> | undefined;
	private looksAt = 0;

	constructor(
		private readonly scene: Scene,
		private readonly spots: ReadonlyArray<Place>,
	) {
		this.from = scene.now();
	}

	public step(): void {
		const { scene } = this;
		const now = scene.now();
		if (this.people === undefined) {
			if (now - this.from < COMES_AFTER) return;
			scene.say("Somebody else", "Well, well. Full house. We're here for the same thing, so hands off.");
			this.people = scene.hire(
				PEOPLE.map(({ name, weapon }, index) => {
					const at = this.spots[index % this.spots.size()];
					const team = `company:${scene.family.id}`;
					return { name, weapon, team, skills: SKILLS, jacket: JACKET, at: { ...at, y: at.y ?? 0 } };
				}),
			);
			return;
		}
		if (now < this.looksAt) return;
		this.looksAt = now + LOOKS_AGAIN;
		const boss = scene.boss();
		if (boss === undefined || !isUp(boss.fighter)) return;
		const at = scene.on.fighters.standingAt(boss);
		scene.on.crew.alert(this.people, at, at.y);
	}
}
