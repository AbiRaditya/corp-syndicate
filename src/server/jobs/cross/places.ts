/**
 * The Double Cross, first run: one case for you and one for Nico on the deck
 * across. Put yours in the car or take it along, hop over the wall with the
 * lift, and be at the toll counter before he has counted his coins.
 */

import { Goods } from "server/jobs/cross/case";
import { CrossJob } from "server/jobs/cross/garage";
import { Man } from "server/jobs/cross/gang";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { distance } from "shared/carry/carryRules";
import { DESK_A, DESK_B, TOLL_CASE, TOLL_STAND } from "shared/jobs/crossLayout";
import {
	BROKER,
	GRAB_SECONDS,
	LOOK_SECONDS,
	NICO,
	placesTask,
	planPlaces,
	SETS_OFF_AFTER,
	VINCE,
} from "shared/jobs/crossRules";

/** Moving this far from the start counts as doing something. */
const OFF_THE_MARK = 7;

export class PlacesJob extends CrossJob {
	protected readonly farewell = "Both? I only ever saw one. Drive on, I never met you.";
	private readonly plan = planPlaces(this.scene.rng);
	private started = false;
	private startsAt = math.huge;
	/** What Nico still has to do before he drives off. */
	private errand: "walk" | "look" | "toll" | "pay" | "done" = "walk";
	private until = 0;
	private warned = false;

	constructor(scene: CrossJob["scene"]) {
		super(scene, { amber: "your case", teal: "Nico's case" });
	}

	protected furnish(): void {}

	public begin(): void {
		const { scene } = this;
		this.amber.put(DESK_A);
		this.teal.put(DESK_B);
		this.gang.hire();
		this.startsAt = scene.now() + SETS_OFF_AFTER;
		scene.say(BROKER, "One case for you. The other one goes to Nico, on the deck across.");
		scene.say(
			BROKER,
			"Between us: whoever drives off with both, I never saw him. The lift is quicker than his feet.",
		);
		this.wave(0);
	}

	private setOff(): void {
		if (this.started) return;
		this.started = true;
		this.wave(1);
		this.scene.say(NICO, "Pleasure doing business. Vince, start the car!");
	}

	protected tick(now: number): void {
		const { scene } = this;
		const boss = scene.boss();
		const moved = boss !== undefined && !scene.near(scene.spotOf(boss), this.start, OFF_THE_MARK);
		if (now >= this.startsAt || this.amber.where() !== "free" || moved) this.setOff();
	}

	// ── The other crew ─────────────────────────────────────────────────────

	public lead(man: Man, body: Body, holding: Goods | undefined): boolean {
		const { gang, scene } = this;
		if (man.index !== 0) return false;
		const now = scene.now();
		if (!this.started) return true;
		if (this.errand === "pay") return this.pay(man, body);
		if (holding !== this.teal) {
			// The very first thing he does. After that he fetches it like anything else.
			if (this.errand !== "walk" || !this.teal.liesAt(DESK_B)) return false;
			if (distance(scene.spotOf(body), DESK_B) < 6) this.teal.give(body);
			return true;
		}
		if (this.errand === "walk") {
			if (!gang.walk(man, body, this.plan.looksFrom)) return true;
			this.errand = "look";
			this.until = now + LOOK_SECONDS;
			scene.say(NICO, this.plan.wave);
		}
		if (this.errand === "look") {
			if (now < this.until) return true;
			this.errand = "toll";
		}
		if (this.errand !== "toll") return false;
		if (!gang.walk(man, body, TOLL_STAND, 2)) return true;
		this.errand = "pay";
		this.until = now + this.pace.paying;
		this.teal.lay(TOLL_CASE);
		scene.say(NICO, "Exact change only? Hold on. Five, ten, eleven...");
		return true;
	}

	/** Coins in both hands, and the case beside him on the counter. */
	private pay(man: Man, body: Body): boolean {
		const { gang, scene } = this;
		// The car waits for him.
		man.busy = true;
		if (!this.teal.liesAt(TOLL_CASE)) {
			this.errand = "done";
			gang.stun(man);
			scene.say(NICO, "Hey! I was only putting it down!");
			return true;
		}
		if (!gang.walk(man, body, TOLL_STAND, 2) || scene.now() < this.until) return true;
		if (!gang.works(man, body, GRAB_SECONDS) || !this.teal.give(body)) return true;
		this.errand = "done";
		scene.say(NICO, "There. Keep the change. To the car!");
		return true;
	}

	public wants(goods: Goods): boolean {
		// Once their car is stuck they only stand guard over it.
		if (!this.started || !this.car.isParked()) return false;
		// While Nico counts it is spoken for.
		if (goods === this.teal) return this.errand !== "pay" || this.gang.bodyOf(this.gang.men[0]) === undefined;
		if (!this.isTempting(goods)) return false;
		if (!this.warned) {
			this.warned = true;
			this.scene.say(VINCE, "Nobody's looking after that one. Mine, then!");
		}
		return true;
	}

	// ── For the Boss ───────────────────────────────────────────────────────

	protected special(): undefined {
		return undefined;
	}

	protected isDone(): boolean {
		return this.cases.every((each) => each.where() === "ours");
	}

	public task(): string {
		return placesTask({
			first: this.amber.where(),
			second: this.teal.where(),
			atToll: this.teal.liesAt(TOLL_CASE),
			stuck: this.car.isStuck(),
			started: this.started,
		});
	}

	public goal(): Goal | undefined {
		const [first, second] = [this.amber.where(), this.teal.where()];
		if (this.units() > 0 || second === "us") return this.homeward();
		if (!this.started || first === "them") return this.mark(this.amber, "Your case");
		if (second === "trunk" || first === "trunk") return this.afterThem();
		if (second !== "ours") {
			return this.mark(this.teal, this.teal.liesAt(TOLL_CASE) ? "On the counter" : "Nico's case");
		}
		return first === "us" ? this.homeward() : this.mark(this.amber, "Your case");
	}
}
