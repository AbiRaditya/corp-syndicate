/** What is in the getaway car: two spaces, and a case comes out again whenever somebody needs one. */

import { Scene } from "server/jobs/scene";
import { Chore } from "server/services/HandsService";
import { CAR_SPACES, carTask, isFull, TAKE_OUT, TAKE_OUT_REACH } from "shared/jobs/pickupRules";
import { Spot } from "shared/world/districtLayout";

export class Cargo {
	/** Cases in the car, as loot ids. */
	private readonly loaded = new Array<number>();

	constructor(
		private readonly scene: Scene,
		/** Beside the car, where cases are put down again. */
		private readonly beside: () => Spot,
	) {}

	public add(itemId: number): void {
		this.loaded.push(itemId);
	}

	public cases(): number {
		return this.loaded.size();
	}

	public isFull(): boolean {
		return isFull(this.cases(), this.scene.saved.size());
	}

	/** The wounded always get a space, even if a case has to come out. */
	public hasRoom(person: boolean): boolean {
		if (!this.isFull()) return true;
		const { scene } = this;
		if (!person) {
			scene.tell(`The car is full. It has ${CAR_SPACES} spaces`);
			return false;
		}
		if (this.takeOut()) scene.tell("Took a case out to make room");
		return true;
	}

	private takeOut(): boolean {
		const out = this.loaded.pop();
		if (out === undefined) return false;
		this.scene.on.carry.unload(out, this.scene.world(this.beside()));
		return true;
	}

	/** Changing your mind is always allowed, right up to driving off. */
	public choreFor(here: Spot): Chore | undefined {
		if (this.loaded.size() === 0 || !this.scene.near(here, this.beside(), TAKE_OUT_REACH)) return undefined;
		const done = () => {
			this.takeOut();
		};
		return { key: "take out", label: TAKE_OUT, seconds: 1, done };
	}

	public task(): string | undefined {
		return carTask(this.cases(), this.scene.saved.size());
	}
}
