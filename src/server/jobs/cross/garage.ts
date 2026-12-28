/** What every call in the garage shares: the building, the lift, both crews' cars, the brokers and two cases. */

import { TheirCar } from "server/jobs/cross/car";
import { AMBER, Goods, TEAL } from "server/jobs/cross/case";
import { Gang, Man, Orders } from "server/jobs/cross/gang";
import { Lift } from "server/jobs/cross/lift";
import { buildGarage, buildPlatform } from "server/jobs/cross/props";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Actor } from "server/jobs/tuesday/actor";
import { REACH_OUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	BROKER_A,
	BROKER_B,
	CAR_LOAD,
	FELL_IN,
	GARAGE_FACING,
	GARAGE_START,
	GIVE_UP,
	LANDING,
	OFF_THE_GROUND,
	PAD,
	RAMP_FOOT,
	sideOf,
	SPILLS,
	STUCK_POSTS,
	THEIR_LOAD,
	upperFloor,
	VINCE_START,
	WELL,
} from "shared/jobs/crossLayout";
import { BROKER, Pace, paceFor, WATCHED } from "shared/jobs/crossRules";
import { Spot } from "shared/world/districtLayout";

/** A little further than anyone usually reaches, for thumbs. */
const CASE_REACH = 6.5;

export abstract class CrossJob implements Scenario, Orders {
	public readonly start: Spot = GARAGE_START;
	public readonly facing: Spot = GARAGE_FACING;
	public readonly leave = "Drive off";
	public cases: ReadonlyArray<Goods>;
	/** Ours is amber and theirs is teal, whoever has them. */
	protected readonly amber: Goods;
	protected readonly teal: Goods;
	protected level!: Folder;
	protected lift!: Lift;
	protected car!: TheirCar;
	protected readonly pace: Pace;
	protected readonly gang: Gang;
	private readonly brokers = new Array<Actor>();
	private won = false;
	/** What happens later, by server time. */
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(
		protected readonly scene: Scene,
		titles: { readonly amber: string; readonly teal: string },
	) {
		this.amber = new Goods(scene, titles.amber, AMBER);
		this.teal = new Goods(scene, titles.teal, TEAL);
		this.cases = [this.amber, this.teal];
		this.pace = paceFor(scene.easy);
		this.gang = new Gang(scene, this, this.pace);
	}

	/** Whatever this call adds to the garage. */
	protected abstract furnish(level: Folder): void;
	public abstract begin(): void;
	public abstract task(): string;
	public abstract goal(): Goal | undefined;
	/** What has to be in our car. */
	protected abstract isDone(): boolean;
	/** Said once that is so. */
	protected abstract readonly farewell: string;
	protected abstract special(boss: Body, here: Spot, feet: number): Chore | undefined;
	protected abstract tick(now: number): void;
	public abstract lead(man: Man, body: Body, holding: Goods | undefined): boolean;
	public abstract wants(goods: Goods, man: Man): boolean;

	public build(): Instance {
		const { scene } = this;
		this.level = buildGarage(scene.placement);
		this.lift = new Lift(scene, buildPlatform(scene.place(PAD), this.level));
		this.car = new TheirCar(scene, this.level);
		const suit = { hat: Color3.fromRGB(44, 42, 48), pockets: false };
		this.brokers.push(
			new Actor(scene, { name: BROKER, jacket: Color3.fromRGB(186, 138, 60), ...suit }, this.level, BROKER_A, {
				x: 1,
				z: 0,
			}),
			new Actor(
				scene,
				{ name: "The broker's brother", jacket: Color3.fromRGB(52, 132, 126), ...suit },
				this.level,
				BROKER_B,
				{ x: -1, z: 0 },
			),
		);
		this.furnish(this.level);
		return this.level;
	}

	protected later(seconds: number, run: () => void): void {
		this.due.push({ at: this.scene.now() + seconds, run });
	}

	/** One of the brokers waves something over the desk. */
	protected wave(which: 0 | 1): void {
		const broker = this.brokers[which];
		broker.act(REACH_OUT);
		this.later(1.8, () => broker.act(UPRIGHT));
	}

	public step(): void {
		const { scene } = this;
		const now = scene.now();
		const ready = this.due.filter((each) => each.at <= now);
		if (ready.size() > 0) {
			this.due = this.due.filter((each) => each.at > now);
			for (const each of ready) each.run();
		}
		const boss = scene.boss();
		if (boss !== undefined && boss.root.Position.Y < FELL_IN) {
			scene.on.fighters.place(boss.setup.id, scene.world(this.start), 0);
		}
		this.lift.step();
		for (const goods of this.cases) goods.step(this.lift.isRiding());
		if (!this.won) {
			this.gang.step();
			this.car.step(this.gang.isBusy());
			this.tick(now);
		}
		for (const broker of this.brokers) broker.step();
	}

	// ── The button ─────────────────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		if (this.lift.isRiding()) return this.onLift();
		const feet = boss.root.Position.Y - 3;
		const special = this.special(boss, here, feet);
		if (special !== undefined || this.scene.on.fighters.isHolding(boss.setup.id)) return special;
		return this.grabChore(boss, here, feet);
	}

	protected onLift(): Chore | undefined {
		return undefined;
	}

	private grabChore(boss: Body, here: Spot, feet: number): Chore | undefined {
		for (const goods of this.cases) {
			const at = goods.spot();
			if (at === undefined || !goods.isFree() || goods.locked) continue;
			// Not through the floor of the gallery.
			if (goods.isUpstairs() !== (feet > 1.5 && upperFloor(here) > 1.5)) continue;
			if (!this.scene.near(here, at, CASE_REACH)) continue;
			const { pickupSeconds } = boss.stats;
			return {
				key: `grab ${goods.title}`,
				label: `Take ${goods.title}`,
				seconds: pickupSeconds,
				done: () => {
					if (!this.scene.on.fighters.isHolding(boss.setup.id)) goods.give(boss);
				},
			};
		}
		return undefined;
	}

	// ── The other crew ─────────────────────────────────────────────────────

	/** One of us is close enough to it that nobody would dare. */
	protected isWatched(at: Spot): boolean {
		const { scene } = this;
		const boss = scene.boss();
		const near = scene.crew();
		if (boss !== undefined) near.push(boss);
		return near.some((body) => scene.near(scene.spotOf(body), at, WATCHED));
	}

	public idle(man: Man): Spot {
		if (this.car.isStuck()) return STUCK_POSTS[man.index];
		return { x: VINCE_START.x - 2 - man.index * 5, z: VINCE_START.z + 2 };
	}

	/** Ours lies about, and nobody has looked at it for a while. */
	protected isTempting(goods: Goods): boolean {
		const at = goods.spot();
		if (at === undefined || this.scene.now() - goods.freeSince < this.pace.grace) return false;
		return !this.isWatched(at);
	}

	public brings(): Spot {
		return this.car.isParked() ? THEIR_LOAD : SPILLS[0];
	}

	public loaded(goods: Goods, man: Man): void {
		if (!this.car.isParked()) {
			this.car.leaveBehind(goods);
			return;
		}
		this.car.load(goods);
		this.scene.say(man.name, "It's in the boot!");
	}

	/** The way to our car from here, one landmark at a time. */
	protected homeward(): Goal {
		const boss = this.scene.boss();
		if (boss !== undefined) {
			const here = this.scene.spotOf(boss);
			if (boss.root.Position.Y - 3 > OFF_THE_GROUND) return { at: LANDING, label: "Lift" };
			if (sideOf(here) === 2) return { at: RAMP_FOOT, label: "Up the ramp" };
		}
		return { at: CAR_LOAD, label: "Your car" };
	}

	/** On our own deck, where the lift is the way to everything else. */
	private isBelowLift(): boolean {
		const boss = this.scene.boss();
		if (boss === undefined || boss.root.Position.Y - 3 > OFF_THE_GROUND) return false;
		const here = this.scene.spotOf(boss);
		return sideOf(here) === 0 && here.x < WELL.x0;
	}

	/** Where a case is, or the lift when that is the way to it. */
	protected mark(goods: Goods, label: string): Goal | undefined {
		const at = goods.spot();
		if (at === undefined) return undefined;
		const over = goods.where() === "them" || sideOf(at) === 2;
		return over && this.isBelowLift() ? { at: PAD, label: "Lift" } : { at, label };
	}

	/** After their car, which is always on the far side of the wall. */
	protected afterThem(): Goal {
		return this.isBelowLift() ? { at: PAD, label: "Lift" } : { at: this.car.where(), label: "Their car" };
	}

	// ── How it ends ────────────────────────────────────────────────────────

	public delivered(itemId: number): void {
		const goods = this.cases.find((each) => each.is(itemId));
		if (goods === undefined) return;
		goods.load("ours");
		if (this.won || !this.isDone()) return;
		this.won = true;
		this.gang.standDown();
		this.wave(0);
		this.scene.say(BROKER, this.farewell);
	}

	/** Beside the car until the job is done, and then right where the last case went in. */
	public exit(): Spot {
		return this.won ? CAR_LOAD : GIVE_UP;
	}

	public units(): number {
		return this.won ? 1 : 0;
	}

	public close(): void {
		this.lift.stop();
	}
}
