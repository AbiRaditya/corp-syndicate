/** Holds a Boss to a spot on something that moves. Welded on, so every screen draws both in the same place. */

import { Scene } from "server/jobs/scene";
import { Spot } from "shared/world/districtLayout";

/** From the middle of a standing body to its soles. */
export const FEET = 3;

export class Seat {
	private weld: WeldConstraint | undefined;
	private held: BasePart | undefined;
	private taken = false;

	/** `spot` is an unseen part of what moves, where the middle of the body goes. */
	constructor(
		private readonly scene: Scene,
		private readonly spot: BasePart,
	) {}

	public take(): void {
		const boss = this.scene.boss();
		if (boss === undefined) return;
		this.taken = true;
		this.weld?.Destroy();
		this.scene.on.fighters.root(boss.setup.id, true);
		boss.model.PivotTo(this.spot.CFrame);
		const weld = new Instance("WeldConstraint");
		weld.Name = "SeatWeld";
		weld.Part0 = this.spot;
		weld.Part1 = boss.root;
		weld.Parent = this.spot;
		this.weld = weld;
		this.held = boss.root;
	}

	/** Somebody who dropped out and came back has a new body, which belongs in the same seat. */
	public step(): void {
		const boss = this.scene.boss();
		if (this.taken && boss !== undefined && boss.root !== this.held) this.take();
	}

	public release(): void {
		if (!this.taken) return;
		this.taken = false;
		this.weld?.Destroy();
		this.weld = undefined;
		this.held = undefined;
		const boss = this.scene.boss();
		if (boss !== undefined) this.scene.on.fighters.root(boss.setup.id, false);
	}

	/** Step off somewhere. */
	public leave(to: Spot, floor: number, facing: Vector3): void {
		this.release();
		const boss = this.scene.boss();
		if (boss !== undefined) this.scene.on.fighters.place(boss.setup.id, this.scene.world(to), floor, facing);
	}
}

/** Bring the recruits along, a moment after their Boss. */
export function bringCrew(scene: Scene, spots: ReadonlyArray<Spot>, floor: number, facing: Vector3): void {
	scene.crew().forEach((body, index) => {
		const spot = spots[index % spots.size()];
		scene.on.crew.recall(body.setup.id);
		scene.on.fighters.place(body.setup.id, scene.world(spot), floor, facing);
	});
}

/** They wait where they are while their Boss rides. */
export function leaveCrew(scene: Scene): void {
	for (const body of scene.crew()) scene.on.crew.goHold(body.setup.id, scene.on.fighters.pointOf(body));
}
