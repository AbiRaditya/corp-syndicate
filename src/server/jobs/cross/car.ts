/**
 * The other crew's car. Whatever gets into its boot is never lost: it drives
 * to the toll arm, gets stuck there and gives everything back.
 */

import { Goods } from "server/jobs/cross/case";
import { Arm, buildTheirCar, GARAGE } from "server/jobs/cross/props";
import { buildSolid } from "server/jobs/scenery";
import { Scene } from "server/jobs/scene";
import { LANE_Z, PARKED, SPILLS, STUCK, STUCK_X, THEIR_CAR_X } from "shared/jobs/crossLayout";
import { CAR_SPEED, CAR_WAITS, NICO } from "shared/jobs/crossRules";
import { clearTrack } from "shared/jobs/moving";
import { Rect, Spot } from "shared/world/districtLayout";

/** They don't wait for each other for ever. */
const MOST_PATIENCE = 25;

export class TheirCar {
	private phase: "parked" | "driving" | "stuck" = "parked";
	private readonly boot = new Array<Goods>();
	private readonly spilled = new Array<Goods>();
	private loadedAt = 0;
	private solid: Part | undefined;
	private readonly model: Model;
	private readonly arm: Arm;

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
	) {
		const place = (spot: Spot, y?: number) => scene.place(spot, y);
		this.model = buildTheirCar(place, level);
		this.solid = buildSolid(PARKED, GARAGE, scene.placement, level);
		this.arm = new Arm(place, level);
	}

	public isStuck(): boolean {
		return this.phase === "stuck";
	}

	/** Still there to put something in. */
	public isParked(): boolean {
		return this.phase === "parked";
	}

	public where(): Spot {
		return this.scene.whereIs(this.model) ?? { x: this.isStuck() ? STUCK_X : THEIR_CAR_X, z: LANE_Z };
	}

	public load(goods: Goods): void {
		goods.load("trunk");
		this.boot.push(goods);
		this.loadedAt = this.scene.now();
	}

	/** Too late for the car, but it isn't going anywhere either. */
	public leaveBehind(goods: Goods): void {
		if (!this.isStuck()) return;
		const free = SPILLS.find((at) => !this.spilled.some((each) => each.liesAt(at))) ?? SPILLS[0];
		this.spilled.push(goods);
		goods.put({ ...free, y: 0 });
	}

	/** `expecting` is true while one of them is still seeing to another case. */
	public step(expecting: boolean): void {
		const now = this.scene.now();
		if (this.phase === "parked") {
			const waited = now - this.loadedAt;
			if (this.boot.size() > 0 && waited >= CAR_WAITS && (!expecting || waited > MOST_PATIENCE)) this.drive();
			return;
		}
		if (this.phase !== "stuck") return;
		// It twitches, and falls shut again.
		this.arm.lift(now % 2 < 0.3 ? 7 : 0);
		if (this.solid === undefined && this.isClear(STUCK)) {
			this.solid = buildSolid(STUCK, GARAGE, this.scene.placement, this.level);
		}
	}

	/** Never turn solid around somebody. */
	private isClear({ x0, x1, z0, z1 }: Rect): boolean {
		const boss = this.scene.boss();
		const near = this.scene.crew();
		if (boss !== undefined) near.push(boss);
		return near.every((body) => {
			const { x, z } = this.scene.spotOf(body);
			return x < x0 - 2 || x > x1 + 2 || z < z0 - 2 || z > z1 + 2;
		});
	}

	private drive(): void {
		const { scene } = this;
		this.phase = "driving";
		this.solid?.Destroy();
		this.solid = undefined;
		scene.say(NICO, "Go, go, go! We're off!");
		const route = [THEIR_CAR_X, STUCK_X].map((x) => new Vector3(x, 0.1, LANE_Z));
		scene.send(this.model, route, CAR_SPEED, { arrived: () => this.stick() });
	}

	private stick(): void {
		clearTrack(this.model);
		this.phase = "stuck";
		this.boot.forEach((goods, i) => {
			goods.put({ ...SPILLS[i % SPILLS.size()], y: 0 });
			this.spilled.push(goods);
		});
		this.boot.clear();
		this.scene.say("The toll arm", "Exact change only. Thank you. Exact change only.");
		this.scene.say("You see", "They braked so hard that the boot flew open!");
	}
}
