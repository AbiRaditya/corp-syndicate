/**
 * Carries a Boss along a laundry line or off an awning. The server owns where
 * everyone is, so it holds them still and moves them a little every frame.
 */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { alongRide, Ride } from "shared/jobs/fareLayout";

export class Rider {
	private held: BasePart | undefined;

	constructor(private readonly scene: Scene) {}

	public busy(): boolean {
		return this.held !== undefined;
	}

	public start(boss: Body, ride: Ride): void {
		if (this.held !== undefined) return;
		const { root } = boss;
		const { from, to, seconds } = ride;
		const facing = new Vector3(to.x - from.x, 0, to.z - from.z).Unit;
		root.Anchored = true;
		this.held = root;
		task.spawn(() => {
			const since = os.clock();
			let share = 0;
			// Someone who drops out and returns has a new body, and this one is left alone.
			while (share < 1 && this.held === root && boss.root === root) {
				share = math.min(1, (os.clock() - since) / seconds);
				const at = alongRide(ride, share);
				this.scene.on.fighters.place(boss.setup.id, this.scene.world(at), at.y, facing);
				task.wait();
			}
			if (this.held === root) this.stop();
		});
	}

	public stop(): void {
		if (this.held !== undefined) this.held.Anchored = false;
		this.held = undefined;
	}
}
