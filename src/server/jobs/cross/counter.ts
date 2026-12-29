/**
 * The Double Cross, a return call: you have Nico's case and he has yours.
 * Swap them on the marks by the ramp, grab both while he counts, or send his
 * down the chute first and tell him to go and look for it.
 */

import { AMBER, Goods, TEAL } from "server/jobs/cross/case";
import { CrossJob } from "server/jobs/cross/garage";
import { Man } from "server/jobs/cross/gang";
import { buildCaseProp, buildChute, buildMark, CASE_HEIGHT } from "server/jobs/cross/props";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { distance } from "shared/carry/carryRules";
import {
	BELOW_LIFT,
	BETWEEN,
	BETWEEN_REACH,
	CAR_LOAD,
	CHUTE_LANDS,
	CHUTE_ROUTE,
	CHUTE_TOP,
	DEAL_REACH,
	DESK_A,
	DESK_B,
	HIS_MARK,
	MARK_SNAP,
	NICO_DEALS,
	OFF_THE_GROUND,
	OUR_MARK,
	RAMP_FOOT,
} from "shared/jobs/crossLayout";
import { BROKER, counterTask, Deal, LAYS_DOWN, NICO, SETS_OFF_AFTER, VINCE } from "shared/jobs/crossRules";
import { Spot } from "shared/world/districtLayout";

/** Up on the gallery, whoever is this close can let go of a case over the chute. */
const CHUTE_REACH = 6;
const SLIDE_SPEED = 26;
const OFF_THE_MARK = 7;

export class CounterJob extends CrossJob {
	protected readonly farewell = "Your own case, back in your own car. That's all I ever wanted for you.";
	private readonly deal = new Deal();
	private readonly both: Goods;
	private started = false;
	private startsAt = math.huge;
	private beganAt = 0;
	/** Nico is where he wants to meet. */
	private isWaiting = false;
	private greeted = false;
	private sent = false;
	private atChute = false;
	/** He puts yours down when this time comes. */
	private laysAt: number | undefined;
	private warned = false;

	constructor(scene: CrossJob["scene"]) {
		super(scene, { amber: "your own case", teal: "Nico's case" });
		this.both = new Goods(scene, "both cases", AMBER, TEAL);
		this.cases = [this.amber, this.teal, this.both];
	}

	protected furnish(level: Folder): void {
		const { scene } = this;
		buildMark(scene.place(HIS_MARK), "NICO'S CASE", TEAL, 6, level);
		buildMark(scene.place(OUR_MARK), "YOUR CASE", AMBER, 6, level);
		buildMark(scene.place(BETWEEN), "X", Color3.fromRGB(232, 224, 204), 4, level);
		const [top, low] = CHUTE_ROUTE.map((point) => scene.place({ x: point.X, z: point.Z }, point.Y));
		buildChute(top, low, level);
	}

	public begin(): void {
		const { scene } = this;
		this.teal.put(DESK_A);
		this.amber.put(DESK_B);
		this.gang.hire();
		this.beganAt = os.clock();
		this.startsAt = scene.now() + SETS_OFF_AFTER;
		scene.say(BROKER, "My mistake! This one is Nico's, and he has yours. He'll meet you at the foot of the ramp.");
		scene.say(
			BROKER,
			"Swap them nicely. Or don't. The chute on the gallery comes out beside your car, by the way.",
		);
		this.wave(0);
	}

	protected tick(now: number): void {
		const { scene } = this;
		const boss = scene.boss();
		const moved = boss !== undefined && !scene.near(scene.spotOf(boss), this.start, OFF_THE_MARK);
		if (!this.started && (now >= this.startsAt || this.teal.where() !== "free" || moved)) {
			this.started = true;
			this.wave(1);
			scene.say(NICO, "This isn't mine! Where's the one with my name on it?");
		}
		this.holdBack();
		this.watchNico();
		this.watchMark(now);
		this.watchChute(boss);
	}

	/** Recruits keep their hands to themselves while there is a deal. Only the Boss can start something. */
	private holdBack(): void {
		const { scene, deal } = this;
		const encounter = deal.phase === "off" ? scene.stage.encounter : 0;
		if (!scene.stage.live) return;
		for (const { fighter, setup } of scene.crew()) {
			if (fighter.encounter !== encounter) scene.on.fighters.setEncounter(setup.id, encounter);
		}
	}

	/** Anyone who hits him has called it off. */
	private watchNico(): void {
		const body = this.scene.on.fighters.get(this.gang.men[0].id);
		if (body !== undefined && body.struckAt > this.beganAt) this.breakOff("So that's how it is? Vince!");
	}

	private breakOff(line: string): void {
		if (!this.deal.breakOff()) return;
		this.laysAt = undefined;
		for (const goods of this.cases) {
			goods.locked = false;
			goods.hot = true;
		}
		this.scene.say(NICO, line);
	}

	// ── The swap ───────────────────────────────────────────────────────────

	private watchMark(now: number): void {
		const { deal, scene, teal } = this;
		if (
			deal.phase === "open" &&
			this.isWaiting &&
			this.laysAt === undefined &&
			teal.isFree() &&
			!teal.isUpstairs()
		) {
			const at = teal.spot();
			if (at === undefined || distance(at, BETWEEN) > MARK_SNAP) return;
			teal.lay(HIS_MARK);
			teal.locked = true;
			this.laysAt = now + LAYS_DOWN;
			return;
		}
		if (this.laysAt === undefined || now < this.laysAt) return;
		this.laysAt = undefined;
		if (!deal.lay(now)) return;
		this.amber.lay(OUR_MARK);
		this.amber.locked = true;
		scene.say(NICO, "And there's yours. Hands off until I've counted mine.");
	}

	private count(man: Man, body: Body): void {
		const { deal, gang, scene, teal } = this;
		if (!gang.walk(man, body, { x: HIS_MARK.x + 2.6, z: HIS_MARK.z }) || !deal.swap(scene.now())) return;
		for (const goods of [this.amber, teal]) goods.locked = false;
		this.amber.hot = false;
		teal.give(body);
		scene.say(NICO, "All there. Take yours. You're a disappointment to the profession.");
	}

	private grabBoth(boss: Body): void {
		const { deal, both } = this;
		if (deal.phase !== "laid") return;
		this.amber.remove();
		this.teal.remove();
		both.put(BETWEEN);
		both.give(boss);
		this.breakOff("Both? BOTH? Vince! Stop him!");
		this.gang.stun(this.gang.men[0]);
	}

	// ── The chute ──────────────────────────────────────────────────────────

	/** Up here a case can be let go over the chute instead of loaded at the car. */
	private watchChute(boss: Body | undefined): void {
		const { scene } = this;
		const near =
			boss !== undefined &&
			boss.root.Position.Y - 3 > OFF_THE_GROUND &&
			scene.on.fighters.isHolding(boss.setup.id) &&
			scene.near(scene.spotOf(boss), CHUTE_TOP, CHUTE_REACH);
		if (near === this.atChute) return;
		this.atChute = near;
		scene.on.carry.moveVan(scene.site, scene.world(near ? CHUTE_TOP : CAR_LOAD));
	}

	public delivered(itemId: number): void {
		const goods = this.cases.find((each) => each.is(itemId));
		const boss = this.scene.boss();
		const fromAbove = boss !== undefined && boss.root.Position.Y - 3 > OFF_THE_GROUND;
		if (!this.atChute || !fromAbove || goods === undefined) {
			super.delivered(itemId);
			return;
		}
		this.atChute = false;
		this.scene.on.carry.moveVan(this.scene.site, this.scene.world(CAR_LOAD));
		goods.remove();
		if (goods === this.teal) this.sent = true;
		const [top, low] = CHUTE_ROUTE;
		const up = new Vector3(0, 1, 0);
		const from = this.scene.place({ x: top.X, z: top.Z }, top.Y + 1);
		const prop = buildCaseProp(from, goods === this.teal ? TEAL : AMBER, this.level);
		const floor = new Vector3(CHUTE_LANDS.x, CASE_HEIGHT / 2, CHUTE_LANDS.z);
		this.scene.send(prop, [top.add(up), low.add(up), floor], SLIDE_SPEED, {
			arrived: () => {
				prop.Destroy();
				goods.put(CHUTE_LANDS);
			},
		});
		this.scene.say("You hear", "Rattle, rattle, thump. It's down beside your car.");
	}

	private canTell(here: Spot, feet: number): boolean {
		if (this.deal.phase !== "open" || !this.isWaiting || this.laysAt !== undefined || feet > OFF_THE_GROUND)
			return false;
		const his = this.teal.where();
		if (his !== "ours" && his !== "free") return false;
		return this.scene.near(here, NICO_DEALS, DEAL_REACH);
	}

	/** Nobody can run with two cases, so he leaves yours. */
	private tell(): void {
		if (!this.deal.tell()) return;
		this.amber.lay(OUR_MARK);
		this.amber.hot = false;
		this.scene.say(NICO, "By YOUR car? Out in the open? Don't touch anything, I'll be right back!");
	}

	protected special(boss: Body, here: Spot, feet: number): Chore | undefined {
		if (this.scene.on.fighters.isHolding(boss.setup.id)) return undefined;
		if (this.deal.phase === "laid" && this.scene.near(here, BETWEEN, BETWEEN_REACH) && feet < OFF_THE_GROUND) {
			const { pickupSeconds } = boss.stats;
			return { key: "both", label: "Grab both cases", seconds: pickupSeconds, done: () => this.grabBoth(boss) };
		}
		if (!this.canTell(here, feet)) return undefined;
		return { key: "tell", label: "Tell him where his case is", seconds: 0.4, done: () => this.tell() };
	}

	// ── The other crew ─────────────────────────────────────────────────────

	public lead(man: Man, body: Body, holding: Goods | undefined): boolean {
		if (man.index !== 0) return false;
		if (!this.started) return true;
		const { deal, gang, scene } = this;
		if (deal.phase === "laid") {
			this.count(man, body);
			return true;
		}
		if (deal.phase === "told") return this.looksForIt(man, body, holding);
		if (deal.phase !== "open") return false;
		if (holding !== this.amber) {
			// The very first thing he does. He never lets go of it again before there is a deal.
			if (this.amber.liesAt(DESK_B) && distance(scene.spotOf(body), DESK_B) < 6) this.amber.give(body);
			else if (this.laysAt === undefined) gang.fetch(man, body, this.amber);
			return true;
		}
		this.isWaiting = gang.walk(man, body, NICO_DEALS) || this.isWaiting;
		if (this.isWaiting && !this.greeted) {
			this.greeted = true;
			scene.say(NICO, "Mine on the teal mark, yours on the amber one. Nice and slow.");
		}
		return true;
	}

	private looksForIt(man: Man, body: Body, holding: Goods | undefined): boolean {
		if (holding !== undefined || this.teal.where() !== "ours") return false;
		if (this.gang.walk(man, body, BELOW_LIFT, 6)) this.breakOff("There's nothing here! You loaded it! Vince!");
		return true;
	}

	public wants(goods: Goods, man: Man): boolean {
		const { phase } = this.deal;
		if (!this.started || !this.car.isParked() || phase === "laid" || phase === "swapped") return false;
		if (phase === "told") return goods === this.teal && man.index === 0;
		if (phase === "off") return true;
		// Before there is a deal, Vince keeps an eye out for what is his.
		if (goods !== this.teal || man.index !== 1 || this.laysAt !== undefined || !this.isTempting(goods))
			return false;
		if (!this.warned) {
			this.warned = true;
			this.scene.say(VINCE, "Boss! Our case is just lying there! I'll get it.");
		}
		return true;
	}

	public loaded(goods: Goods, man: Man): void {
		const { phase } = this.deal;
		if (goods !== this.teal || phase === "off") {
			super.loaded(goods, man);
			return;
		}
		if (phase === "open") {
			super.loaded(goods, man);
			this.breakOff("Got mine back, and I've still got yours. No deal!");
			return;
		}
		// He has what he came for, and stays out of it.
		goods.load("trunk");
		this.scene.say(NICO, "Home sweet home. See you around.");
	}

	// ── For the Boss ───────────────────────────────────────────────────────

	protected isDone(): boolean {
		return this.amber.where() === "ours" || this.both.where() === "ours";
	}

	private atMark(): boolean {
		const boss = this.scene.boss();
		return boss !== undefined && this.isWaiting && this.scene.near(this.scene.spotOf(boss), HIS_MARK, 12);
	}

	public task(): string {
		const both = this.both.where();
		return counterTask({
			phase: this.laysAt !== undefined ? "laid" : this.deal.phase,
			mine: this.amber.where(),
			his: this.teal.where(),
			both: both === "away" ? undefined : both,
			sent: this.sent || this.teal.where() === "ours",
			atMark: this.atMark(),
			stuck: this.car.isStuck(),
		});
	}

	public goal(): Goal | undefined {
		const both = this.both.where();
		const prize = both === "away" ? this.amber : this.both;
		const at = prize.where();
		if (this.units() > 0 || at === "us") return this.homeward();
		if (at === "trunk") return this.afterThem();
		const { phase } = this.deal;
		if (phase === "laid") return { at: BETWEEN, label: "Between them" };
		const his = this.teal.where();
		const open = phase === "open";
		if (open && his === "free" && !this.sent) return this.mark(this.teal, "Nico's case");
		// Standing below the lift, that is the first thing to look for.
		const way = this.mark(prize, open ? "Nico" : "Your case");
		if (!open || his !== "us" || way?.label === "Lift") return way;
		return this.atMark() ? { at: HIS_MARK, label: "Put it here" } : { at: RAMP_FOOT, label: "The swap" };
	}
}
