/**
 * Last Pickup, first run: the first case is just inside the vault door. From
 * there you see the second one, who guards it and who walks past outside. Take
 * the one and go, or go deeper with a crew that can be lost.
 */

import { FactoryJob } from "server/jobs/factory";
import { Cargo } from "server/jobs/pickup/cargo";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { DEEP_CASE, DEEP_GUARD, NEAR_CASE, takeOutSpot, VAULT_PATROL } from "shared/jobs/pickupLayout";
import { Spot } from "shared/world/districtLayout";
import { PICKUP_RIVALS } from "shared/world/factoryLayout";

const VAULT_REACH = 16;

export class CaseJob extends FactoryJob {
	public readonly crewFetches = true;
	private readonly cargo = new Cargo(this.scene, () => takeOutSpot(this.exit()));
	/** They have been to the vault and seen what is in it. */
	private arrived = false;

	protected furnish(): void {}

	public begin(): void {
		const { scene } = this;
		scene.putCase(NEAR_CASE, this.exit(), "the first case");
		scene.putCase(DEEP_CASE, this.exit(), "the second case");
		scene.hire([
			{ name: "Watchman", weapon: "fists", at: PICKUP_RIVALS[0] },
			{ name: "Foreman", weapon: "bat", at: VAULT_PATROL.from, walksTo: VAULT_PATROL.to },
			{ name: "Boss man", weapon: "crowbar", at: DEEP_GUARD },
		]);
		// A Boss alone meets nobody on the back lane.
		if (!scene.easy) scene.hire([{ name: "Driver", weapon: "bat", at: PICKUP_RIVALS[3] }]);
		scene.say("Dee, night foreman", "First one's just inside the vault. The second has a man sitting on it.");
	}

	public step(): void {
		super.step();
		if (this.arrived) return;
		const boss = this.scene.boss();
		if (boss === undefined || !this.scene.near(this.scene.spotOf(boss), NEAR_CASE, VAULT_REACH)) return;
		this.arrived = true;
		this.scene.say("You see", "One case here. The other's at the back, with a man and a crowbar beside it.");
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		return this.cargo.choreFor(here) ?? super.choreFor(boss, here);
	}

	public delivered(itemId: number): void {
		this.cargo.add(itemId);
	}

	public units(): number {
		return this.cargo.cases();
	}

	public task(): string {
		const inCar = this.cargo.task();
		if (inCar !== undefined) return inCar;
		return this.arrived ? "Take one and go, or go deeper" : "Get to the vault at the back of the works";
	}

	public hasRoom(person: boolean): boolean {
		return this.cargo.hasRoom(person);
	}
}
