/** Stands in until a rival has a place of their own: what they have lies about on an ordinary block. Tricks do nothing here. */

import { Comeback, Goal, Scenario, Scene } from "server/jobs/scene";
import { RaidPlan } from "server/night/raids";
import { arrange, buildDistrict, lightBay } from "server/world/WorldBuilder";
import { crateSpots, postOf } from "shared/defense/layout";
import { ORIGINAL_PLAN, PostId } from "shared/defense/plan";
import { Prize, RivalInfo, RIVALS } from "shared/night/rivals";
import { Goods } from "shared/raid/raidRules";
import { ATTACK_START, DISTRICT_BOUNDS, SAFE_SPOTS, Spot, TILL_SPOTS, VAN_DROP } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");
const TOWARDS: Spot = { x: 0, z: -1 };
const CASH: ReadonlyArray<Spot> = [...SAFE_SPOTS, TILL_SPOTS.garage, TILL_SPOTS["pool hall"]];
const CRATES = crateSpots(ORIGINAL_PLAN);
const POSTS: ReadonlyArray<PostId> = ["safe", "warehouse", "garage till", "pool hall till"];

export class BlockRaid implements Scenario {
	public readonly bounds = DISTRICT_BOUNDS;
	public readonly start = ATTACK_START;
	public readonly facing = TOWARDS;
	public readonly leave = "Drive off";
	public readonly crewFetches = true;
	private readonly rival: RivalInfo;
	/** What is still there, by what one carries. */
	private readonly there = new Map<number, Prize>();
	private cash = 0;
	private crates = 0;

	constructor(
		private readonly scene: Scene,
		plan: RaidPlan,
	) {
		this.rival = RIVALS[plan.rival];
	}

	public build(): Instance {
		const { family, placement } = this.scene;
		const district = buildDistrict(placement, `NightRaid${family.home + 1}`, family.home);
		district.nameSign.Text = this.rival.title;
		arrange(district, { built: { garage: true }, floors: 0, plan: ORIGINAL_PLAN });
		lightBay(district, ORIGINAL_PLAN.bay);
		district.folder.Parent = Workspace;
		return district.folder;
	}

	public begin(): void {
		const { rival, scene } = this;
		const left = { cash: [...CASH], crate: [...CRATES] };
		for (const prize of rival.prizes) {
			const at = left[prize.kind].shift()!;
			const look = prize.kind === "crate" ? "loot/crate" : undefined;
			this.there.set(scene.putCase(at, VAN_DROP, prize.title.lower(), look), prize);
		}
		const guards = POSTS.filter((_, index) => index < rival.guards);
		scene.hire(
			guards.map((post, index) => ({
				name: `${rival.boss.split(" ").pop()}'s man ${index + 1}`,
				weapon: "bat",
				at: postOf(ORIGINAL_PLAN, post),
			})),
		);
	}

	public exit(): Spot {
		return VAN_DROP;
	}

	public task(): string {
		return this.there.size() > 0 ? `Empty ${this.rival.title}, then drive off` : "That was all of it. Drive off";
	}

	public goal(): Goal | undefined {
		return this.there.size() > 0 ? undefined : { at: VAN_DROP, label: "Car" };
	}

	public units(): number {
		return this.cash + this.crates > 0 ? 1 : 0;
	}

	public taken(): Goods {
		return { cash: this.cash, crates: this.crates };
	}

	public delivered(itemId: number): void {
		const prize = this.there.get(itemId);
		if (prize === undefined) return;
		this.there.delete(itemId);
		if (prize.kind === "cash") this.cash += prize.amount;
		else this.crates += prize.amount;
	}

	public secondChance(): Comeback {
		return { at: ATTACK_START, facing: TOWARDS };
	}
}
