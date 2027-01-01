/** Boxed in between two tow trucks: everybody gets out, it is settled on foot, and then the ride goes on. */

import { DriveCar } from "server/jobs/drive/car";
import { Pursuit } from "server/jobs/drive/pursuit";
import { Scene } from "server/jobs/scene";
import { distance } from "shared/carry/carryRules";
import { CHASE_WALLS, YARD } from "shared/places/towyard";
import { Spot } from "shared/world/districtLayout";

/** Where people wait who are not to be seen: in a car, for all anybody knows. */
export const PEN: Spot = { x: -172, z: -40 };

/** Into the car, whoever's it is. */
export function tuck(scene: Scene, id: string): void {
	const { fighters, crew } = scene.on;
	crew.station(id, scene.world(PEN), undefined, false);
	fighters.setEncounter(id, 0);
	fighters.root(id, true);
}

export class Boxed {
	constructor(
		private readonly scene: Scene,
		private readonly car: DriveCar,
		/** Who sits in which truck. */
		private readonly drivers: ReadonlyArray<string>,
	) {}

	private out(id: string, spot: Spot, ours: boolean): void {
		const { scene } = this;
		const { fighters, crew } = scene.on;
		const world = scene.world(spot);
		crew.station(id, world, ours ? undefined : { ...world, floor: 0 }, !ours);
		fighters.root(id, false);
		fighters.draw(id, true);
		fighters.setEncounter(id, scene.stage.encounter);
	}

	public begin(pursuit: Pursuit, near: ReadonlyArray<number>): void {
		const { scene, car } = this;
		const boss = scene.boss();
		if (boss === undefined) return;
		const { fighters, crew } = scene.on;
		const at = car.where();
		const way = car.ahead();
		car.leave();
		// Wedged in on both sides: over the hood, then.
		if (car.isDriven()) {
			car.release();
			car.park(at, way);
			fighters.place(boss.setup.id, scene.world({ x: at.x + way.x * 9, z: at.z + way.z * 9 }));
		}
		fighters.draw(boss.setup.id, true);
		fighters.setEncounter(boss.setup.id, scene.stage.encounter);
		scene.crew().forEach((body, index) => {
			const side = index === 0 ? 5 : -5;
			const spot = { x: at.x + way.z * side - way.x * 3, z: at.z - way.x * side - way.z * 3 };
			this.out(body.setup.id, spot, true);
		});
		for (const index of near) {
			const theirs = pursuit.cars[index];
			theirs.leave();
			pursuit.hunt.retire(index);
			const id = this.drivers[index];
			if (id === undefined) continue;
			const [a, b] = [theirs.door(1), theirs.door(-1)];
			this.out(id, this.room(a) >= this.room(b) ? a : b, false);
		}
		scene.wakeUp();
		crew.alert([...this.drivers], scene.world(at));
	}

	/** How far it is to the nearest wall. */
	private room(spot: Spot): number {
		let least = math.huge;
		for (const wall of CHASE_WALLS) {
			const { x0, x1, z0, z1 } = wall;
			if (wall !== YARD && x1 - x0 > 290 && z1 - z0 > 280) continue;
			const near = { x: math.clamp(spot.x, x0, x1), z: math.clamp(spot.z, z0, z1) };
			least = math.min(least, distance(spot, near));
		}
		return least;
	}

	public isSettled(near: ReadonlyArray<number>): boolean {
		return near.every((index) => {
			const fighter = this.scene.on.fighters.get(this.drivers[index])?.fighter;
			return fighter === undefined || fighter.downSince !== undefined || fighter.sittingOut;
		});
	}
}
