/** Things a job does a moment from now, and small movements that no route describes, such as a needle. */

import { Scene } from "server/jobs/scene";

/** Call step() with the job's own steps, so nothing happens while the job waits for its Boss or once it is over. */
export class Agenda {
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(private readonly scene: Scene) {}

	public after(seconds: number, run: () => void): void {
		this.due.push({ at: this.scene.now() + seconds, run });
	}

	public step(): void {
		const now = this.scene.now();
		const ready = this.due.filter((each) => each.at <= now);
		if (ready.size() === 0) return;
		this.due = this.due.filter((each) => each.at > now);
		for (const each of ready) each.run();
	}
}

/** Draw something from start to finish, a little each frame, for as long as `owner` is there. */
export function animate(owner: Instance, seconds: number, draw: (share: number) => void): void {
	task.spawn(() => {
		const since = os.clock();
		let share = 0;
		while (share < 1 && owner.Parent !== undefined) {
			share = math.min(1, (os.clock() - since) / seconds);
			draw(share);
			task.wait();
		}
	});
}

/** Slow, quick, slow. */
export function eased(share: number): number {
	return share * share * (3 - 2 * share);
}

/** Past the end, back, and still at 1. */
export function settling(share: number): number {
	return 1 - math.cos(share * math.pi * 5) * (1 - share) * (1 - share);
}
