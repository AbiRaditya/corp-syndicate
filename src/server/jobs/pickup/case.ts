/** Last Pickup, first run: two cases in the vault, and a car with two spaces for cases or the wounded. */

import { FactoryJob } from "server/jobs/factory";
import { PICKUP_RIVALS, VAULT_CASES } from "shared/world/factoryLayout";

const CAR_SPACES = 2;

export class CaseJob extends FactoryJob {
	protected furnish(): void {}

	public begin(): void {
		for (const spot of VAULT_CASES) this.scene.putCase(spot, this.exit());
		this.scene.hire([
			{ name: "Watchman", weapon: "pistol", at: PICKUP_RIVALS[0] },
			{ name: "Foreman", weapon: "bat", at: PICKUP_RIVALS[1] },
			{ name: "Driver", weapon: "pistol", at: PICKUP_RIVALS[2] },
			{ name: "Boss man", weapon: "shotgun", at: PICKUP_RIVALS[3] },
		]);
	}

	public units(): number {
		return this.loaded.size();
	}

	public task(): string {
		if (this.loaded.size() === 0) return "Clear the vault";
		const full = this.loaded.size() + this.scene.saved.size() >= CAR_SPACES;
		return full ? "Get to the car and drive off" : "One more case, or drive off now";
	}

	/** The wounded always get a space, even if a case has to come out. */
	public hasRoom(person: boolean): boolean {
		const { scene } = this;
		if (this.loaded.size() + scene.saved.size() < CAR_SPACES) return true;
		if (!person) {
			scene.tell("The car is full");
			return false;
		}
		const out = this.loaded.pop();
		if (out === undefined) return true;
		scene.on.carry.unload(out, scene.world({ x: this.exit().x + 7, z: this.exit().z }));
		scene.tell("Took a case out to make room");
		return true;
	}
}
