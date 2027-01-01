/** Duchess on a night when somebody wants everything. Quiet people can walk past her, sausages make her yours, and nobody else should come near her once it is loud. */

import { Scene } from "server/jobs/scene";
import { Duchess } from "server/jobs/tow/dog";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Watch } from "server/watch/Watch";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { BARKS_FOR } from "shared/jobs/tow";
import { CHAIN, DUCHESS } from "shared/places/towyard";
import { Spot } from "shared/world/districtLayout";

const BITES_WITHIN = CHAIN * 0.55;
const BITES_AGAIN = 1.5;
const BITE = 9;

export class YardDog {
	private readonly duchess: Duchess;
	private steppedAt = os.clock();
	private bitAt = 0;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		private readonly sausages: boolean,
	) {
		this.duchess = new Duchess(scene, level);
	}

	public chore(here: Spot): Chore | undefined {
		if (!this.sausages || !this.duchess.canBeFed(here)) return undefined;
		return { key: "sausage", label: "Throw her a sausage", seconds: 0, done: () => this.feed() };
	}

	private feed(): void {
		this.duchess.feed();
		this.scene.say("Duchess", "Six sausages later, she works for you.");
	}

	public step(watch: Watch): void {
		const now = os.clock();
		const seconds = math.min(0.5, now - this.steppedAt);
		this.steppedAt = now;
		const { duchess, scene } = this;
		const boss = scene.boss();
		const ours = boss !== undefined ? [boss, ...scene.crew()] : [];
		const before = duchess.mood();
		duchess.step(
			ours.map((body) => ({
				at: scene.spotOf(body),
				pace: body.root.AssemblyLinearVelocity.mul(new Vector3(1, 0, 1)).Magnitude,
			})),
			seconds,
		);
		const mood = duchess.mood();
		if (mood === "listens" && before === "sleeps") scene.say("Duchess", "Hrrm?");
		if (mood === "barks" && before !== "barks") scene.say("Duchess", "WOOF! WOOF WOOF!");
		if (!watch.isLoud()) {
			if (duchess.barked() > BARKS_FOR) watch.raise("Duchess told everybody");
			return;
		}
		if (mood !== "barks") duchess.wake();
		if (now - this.bitAt > BITES_AGAIN) this.bite(ours, now);
	}

	/** Whoever she does not know well. */
	private bite(ours: ReadonlyArray<Body>, now: number): void {
		const { scene } = this;
		const theirs = scene.rivals.mapFiltered((id) => scene.on.fighters.get(id));
		const whom = this.duchess.isFriend() ? theirs : ours;
		const near = whom.find((body) => isUp(body.fighter) && distance(scene.spotOf(body), DUCHESS) < BITES_WITHIN);
		if (near === undefined) return;
		this.bitAt = now;
		scene.on.combat.stagger(near, 0.35, BITE);
	}
}
