/** Somebody of theirs who has had enough, and runs for it with what is worth most to them. Whoever knocks them down has it. */

import { isAt } from "server/jobs/errands";
import { Scene } from "server/jobs/scene";
import { Guard } from "server/watch/Guard";
import { drawnSize, wear } from "server/world/Kit";
import { isUp } from "shared/combat/combatRules";
import { High } from "shared/places/place";

const THERE = 4;
const CASE = "steel/pay case";

export class Runner {
	/** How many of the stops on the way are behind them. */
	public passed = 0;
	private bag: Instance | undefined;

	constructor(
		private readonly scene: Scene,
		public readonly guard: Guard,
		private readonly way: ReadonlyArray<High>,
		private readonly pace: number,
	) {}

	/** In one hand, for everybody to see. */
	public hold(): void {
		const body = this.guard.body();
		const hand = body?.model.FindFirstChild("RightHand");
		const size = drawnSize(CASE);
		if (this.bag !== undefined || size === undefined || hand?.IsA("BasePart") !== true) return;
		this.bag = wear(CASE, size, hand, new CFrame(0, -size.Y / 2, 0));
		if (this.bag !== undefined) this.bag.Parent = body!.model;
	}

	public letGo(): void {
		this.bag?.Destroy();
		this.bag = undefined;
	}

	/** Call it a few times a second. Where they have got to, or how it ended. */
	public step(): "runs" | "fell" | "there" {
		const { guard, scene, way } = this;
		const body = guard.body();
		if (body === undefined || !isUp(body.fighter)) return "fell";
		const to = way[this.passed];
		if (isAt(scene, body, to, THERE)) {
			if (this.passed === way.size() - 1) return "there";
			this.passed += 1;
		}
		const ahead = way[this.passed];
		// Again and again: being told that it is loud would otherwise send them off to fight.
		const at = { ...scene.world(ahead), y: ahead.y };
		scene.on.crew.guide(guard.id, { at, floor: ahead.y ?? 0, pace: this.pace, sneaks: false });
		return "runs";
	}

	/** They fight like everybody else from here on. */
	public release(): void {
		this.scene.on.crew.guide(this.guard.id, undefined);
	}
}
