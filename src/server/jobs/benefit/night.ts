/** What every call on benefit night shares: the yard, the cashier, the ropes and one cashbox. */

import { CashBox } from "server/jobs/benefit/box";
import { buildFans, buildYard, Call } from "server/jobs/benefit/props";
import { Runners } from "server/jobs/benefit/runners";
import { Rider } from "server/jobs/fare/ride";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Actor } from "server/jobs/tuesday/actor";
import { HANDS_UP, REACH_OUT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	CASHIER,
	CASHIER_STANDS,
	HALL_FACING,
	HALL_START,
	insideRing,
	Section,
	SLIDE_SECONDS,
	slideFrom,
} from "shared/jobs/benefitLayout";
import { CASHIER_NAME, Holder } from "shared/jobs/benefitRules";
import { clearTrack } from "shared/jobs/moving";
import { Spot } from "shared/world/districtLayout";

const BOX_REACH = 6.5;
const RIVAL_WINS = "Bell Street drove off with the cashbox";
const CHEER_HEIGHT = 1.3;

export abstract class BenefitJob implements Scenario {
	public readonly start: Spot = HALL_START;
	public readonly facing: Spot = HALL_FACING;
	public readonly leave = "Collect your share";
	protected level: Folder | undefined;
	protected readonly box: CashBox;
	protected readonly runners: Runners;
	protected readonly rider: Rider;
	private readonly fans = new Map<Section, Model>();
	private cashier: Actor | undefined;
	private stolen = false;
	/** What happens later, by server time. */
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(protected readonly scene: Scene) {
		this.box = new CashBox(scene);
		this.runners = new Runners(scene, this.box, () => (this.stolen = true));
		this.rider = new Rider(scene);
	}

	protected abstract readonly call: Call;
	/** Whatever this call adds to the yard. */
	protected abstract furnish(level: Folder, origin: Vector3): void;
	public abstract begin(): void;
	public abstract task(): string;

	public build(): Instance {
		const { scene } = this;
		this.level = buildYard(scene.placement, this.call);
		const origin = scene.place({ x: 0, z: 0 });
		const sections: Array<Section> =
			this.call === "purse" ? ["west", "east", "north", "row"] : ["west", "east", "north"];
		for (const section of sections) this.fans.set(section, buildFans(section, origin, this.level));
		this.cashier = new Actor(
			scene,
			{
				name: "Nell",
				jacket: Color3.fromRGB(196, 72, 60),
				hat: Color3.fromRGB(236, 226, 200),
				pockets: false,
			},
			this.level,
			CASHIER_STANDS,
			{ x: -1, z: 0 },
		);
		this.furnish(this.level, origin);
		return this.level;
	}

	protected later(seconds: number, run: () => void): void {
		this.due.push({ at: this.scene.now() + seconds, run });
	}

	/** Everyone jumps up and down, a few times. */
	protected cheer(times: number): void {
		const at = this.scene.placement;
		for (const [, fans] of this.fans) {
			const low = fans.GetPivot().Position.sub(new Vector3(at.originX, 0, at.originZ));
			const floor = new Vector3(low.X, 0, low.Z);
			const route = [floor];
			for (let i = 0; i < times; i++) {
				route.push(floor.add(new Vector3(0, CHEER_HEIGHT, 0)));
				route.push(floor);
			}
			this.scene.send(fans, route, 6, { arrived: () => clearTrack(fans) });
		}
	}

	/** Back down, wherever they were in the middle of a jump. */
	protected sitDown(): void {
		const { originX, originZ } = this.scene.placement;
		for (const [, fans] of this.fans) {
			const { X, Y, Z } = fans.GetPivot().Position;
			const floor = new Vector3(X - originX, 0, Z - originZ);
			const route = [floor.add(new Vector3(0, Y, 0)), floor];
			this.scene.send(fans, route, 6, { arrived: () => clearTrack(fans) });
		}
	}

	public step(): void {
		const { scene, box } = this;
		const now = scene.now();
		const ready = this.due.filter((each) => each.at <= now);
		if (ready.size() > 0) {
			this.due = this.due.filter((each) => each.at > now);
			for (const each of ready) each.run();
		}
		box.step();
		this.runners.step();
		this.cashier?.step();
	}

	// ── The button ─────────────────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		if (this.rider.busy()) return undefined;
		const holding = this.scene.on.fighters.isHolding(boss.setup.id);
		const special = this.special(boss, here, holding);
		if (special !== undefined || holding) return special;
		return this.grabChore(boss, here) ?? this.slideChore(boss, here);
	}

	/** What only this call has. */
	protected abstract special(boss: Body, here: Spot, holding: boolean): Chore | undefined;

	protected canGrab(): boolean {
		return true;
	}

	private grabChore(boss: Body, here: Spot): Chore | undefined {
		const at = this.box.spot();
		if (at === undefined || !this.canGrab() || !this.box.isFree() || !this.scene.near(here, at, BOX_REACH))
			return undefined;
		const { pickupSeconds } = boss.stats;
		return { key: "grab box", label: "Grab the cashbox", seconds: pickupSeconds, done: () => this.box.grab(boss) };
	}

	private slideChore(boss: Body, here: Spot): Chore | undefined {
		const to = this.units() === 0 || insideRing(here) ? slideFrom(here) : undefined;
		if (to === undefined) return undefined;
		const ride = {
			key: "slide",
			label: "Slide under the ropes",
			from: { ...here, y: 0 },
			to: { ...to, y: 0 },
			arc: 0,
			seconds: SLIDE_SECONDS,
		};
		return { key: ride.key, label: ride.label, seconds: 0, done: () => this.rider.start(boss, ride) };
	}

	// ── How it ends ────────────────────────────────────────────────────────

	public delivered(): void {
		this.win("That's the lot. Every cent goes where it should. Here's your share.");
	}

	protected win(line: string): void {
		if (this.box.holder() === "cashier") return;
		this.box.pay();
		this.runners.standDown();
		this.cashier?.act(HANDS_UP);
		this.later(1.6, () => this.cashier?.act(REACH_OUT));
		this.scene.say(CASHIER_NAME, line);
		this.cheer(4);
	}

	public exit(): Spot {
		return CASHIER;
	}

	public units(): number {
		return this.box.holder() === "cashier" ? 1 : 0;
	}

	public lost(): string | undefined {
		return this.stolen && this.units() === 0 ? RIVAL_WINS : undefined;
	}

	protected holder(): Holder {
		return this.box.holder();
	}

	/** The Boss and the box are on the same side of the ropes. */
	protected onSameSide(): boolean {
		const [boss, at] = [this.scene.boss(), this.box.spot()];
		if (boss === undefined || at === undefined) return false;
		return insideRing(this.scene.spotOf(boss)) === insideRing(at);
	}

	public goal(): Goal | undefined {
		const holder = this.holder();
		if (holder === "us" || holder === "cashier" || holder === "flying") return { at: CASHIER, label: "Cashier" };
		const at = this.box.spot();
		if (at === undefined) return undefined;
		return { at, label: holder === "them" ? "The runner" : "Cashbox" };
	}

	public close(): void {
		this.rider.stop();
	}
}
