/**
 * Scout your own streets: carry a copy of the ledger to the van one way, while
 * a runner takes the other. Then say which way leaves the gap.
 */

import { ChapterScene, paintLine, paintRing } from "server/campaign/chapterScene";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildSign } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import {
	Approach,
	BLIND_CORNERS,
	LEDGER_SPOT,
	otherWay,
	RUNS,
	silasGoes,
	STAND_START,
	wayTaken,
} from "shared/campaign/lastStand";
import { CORNERS, postOf } from "shared/defense/layout";
import { sheetOf, usablePost } from "shared/defense/sheet";
import { Spot, VAN_DROP } from "shared/world/districtLayout";

const GOLD = Color3.fromRGB(246, 178, 50);
const BLUE = Color3.fromRGB(66, 128, 220);
const RED = Color3.fromRGB(214, 62, 56);
const TURN_REACH = 4;
const NAMES: Record<Approach, string> = { road: "MAIN ROAD", lane: "SERVICE LANE" };

export class RaceScene extends ChapterScene {
	public readonly start = STAND_START;
	public readonly facing: Spot = { x: -1, z: 0 };
	private readonly sheet = sheetOf(this.scene.family.id, this.scene.family.state);
	private ledger = 0;
	private taken: Approach | undefined;
	/** The next bend the runner makes for. */
	private bend = 0;
	private home = false;
	private wrongOnce = false;

	public build(): Instance {
		return this.buildStreets([], this.sheet.plan);
	}

	public begin(): void {
		const { scene } = this;
		scene.keepCalm();
		this.ledger = scene.putCase(LEDGER_SPOT, VAN_DROP, "the copy");
		scene.hire([{ name: "Runner", weapon: "fists", at: { x: 48, y: 0, z: -114 } }]);
		scene.say(
			"Rosa",
			"Play the thief for once. Take the copy to the van, front door or back. I'll time a runner the other way.",
		);
	}

	/** Where the family's guards would stand, by its own plan. */
	private guards(): Array<Spot> {
		return this.sheet.guards.map(({ plan }) => {
			const { order } = plan;
			if (order.kind === "hold") return postOf(this.sheet.plan, usablePost(order.post, this.sheet.built));
			const [from, to] = [CORNERS[order.from], CORNERS[order.to]];
			return { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
		});
	}

	private gap(): Approach {
		const way = silasGoes(this.guards());
		return way === "safe" ? "lane" : way;
	}

	public step(): void {
		const { scene } = this;
		const boss = scene.boss();
		if (this.taken === undefined) {
			const carrying = scene.on.carry.board.get(this.ledger)?.carrier;
			if (boss === undefined || carrying === undefined) return;
			this.taken = wayTaken(scene.spotOf(boss));
			if (this.taken !== undefined)
				scene.say("Runner", this.taken === "road" ? "Then I'll take the back!" : "Then I'll take the front!");
			return;
		}
		if (!this.home) this.run(otherWay(this.taken));
	}

	private run(way: Approach): void {
		const { scene } = this;
		const body = scene.on.fighters.get(scene.rivals[0]);
		const to = RUNS[way][this.bend];
		if (body === undefined || to === undefined) return;
		if (distance(scene.spotOf(body), to) <= TURN_REACH) this.bend += 1;
		else scene.on.crew.goHold(scene.rivals[0], scene.world(to));
	}

	public delivered(itemId: number): void {
		const { scene, level } = this;
		if (itemId !== this.ledger || level === undefined) return;
		this.home = true;
		this.taken ??= "road";
		paintLine(scene, [LEDGER_SPOT, ...RUNS[this.taken]], GOLD, level, 0.9);
		paintLine(scene, [LEDGER_SPOT, ...RUNS[otherWay(this.taken)]], BLUE, level, 0.9);
		for (const way of ["road", "lane"] as const) {
			const at = BLIND_CORNERS[way];
			paintRing(scene, at, way === this.taken ? GOLD : BLUE, level);
			buildSign(
				NAMES[way],
				scene.place(at, 9),
				way === "road" ? new Vector3(-1, 0, 0) : new Vector3(1, 0, 0),
				11,
				level,
			);
		}
		scene.say(
			"Rosa",
			"Gold is you, blue is the runner. Which of the two gets out of sight first? Mark that corner.",
		);
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (!this.home || this.isDone()) return undefined;
		for (const way of ["road", "lane"] as const) {
			if (!this.near(here, BLIND_CORNERS[way], 7)) continue;
			return { key: `gap ${way}`, label: "Mark this gap", seconds: 0.5, done: () => this.mark(way) };
		}
		return undefined;
	}

	private mark(way: Approach): void {
		const { scene, level } = this;
		if (way === this.gap()) {
			scene.say("Rosa", "That's where I'd come in too. I'll mark it on your defense plan.");
			this.finish({ gap: way });
			return;
		}
		this.wrongOnce = true;
		const corner = BLIND_CORNERS[way];
		let nearest: Spot | undefined;
		for (const guard of this.guards()) {
			if (nearest === undefined || distance(guard, corner) < distance(nearest, corner)) nearest = guard;
		}
		if (nearest !== undefined && level !== undefined) paintLine(scene, [nearest, corner], RED, level, 0.5);
		scene.say("Rosa", "Your guard sees this corner, look at the red line. Try the other way.");
	}

	public goal(): Goal | undefined {
		if (this.home) {
			const way = this.wrongOnce ? this.gap() : (this.taken ?? "road");
			return { at: BLIND_CORNERS[way], label: "Corner" };
		}
		const carried = this.scene.on.carry.board.get(this.ledger)?.carrier !== undefined;
		return carried ? { at: VAN_DROP, label: "Van" } : { at: LEDGER_SPOT, label: "Copy" };
	}

	public task(): string {
		if (this.isDone()) return "The gap is on your plan";
		return this.home ? "Mark the corner your guards can't see" : "Carry the copy to the van, any way you like";
	}
}
