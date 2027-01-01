/**
 * What every raid on a rival has in common: what there is to take and where
 * it goes, who is on watch, the help that comes once it is loud, and the
 * tricks that work the same everywhere. A place adds its ways in, its toy and
 * what its own people do.
 */

import { Comeback, Goal, Scenario, Scene } from "server/jobs/scene";
import { Cars } from "server/night/cars";
import { Flares } from "server/night/flares";
import { Flight, FlightPlan } from "server/night/flight";
import { RaidPlan } from "server/night/raids";
import { PatrolPlan } from "server/night/sight";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Guard } from "server/watch/Guard";
import { Watch } from "server/watch/Watch";
import { isUp } from "shared/combat/combatRules";
import { dollars } from "shared/family/familyRules";
import { HelpClock, helpEvery } from "shared/night/help";
import { alarmsOf, guardsOf, RaidSite } from "shared/night/places/site";
import { Prize, RivalInfo, RIVALS } from "shared/night/rivals";
import { TrickId, TRICKS } from "shared/night/tricks";
import { High } from "shared/places/place";
import { Goods } from "shared/raid/raidRules";
import { Gadget, GuardPlan } from "shared/watch/plan";
import { Rect, Spot } from "shared/world/districtLayout";

const WAVES = 2;
/** While it is quiet nobody of yours wanders off for something without being told. */
const QUIET_REACH = 14;
/** Time to read one line before the next. */
const LINE_SECONDS = 3.4;
const ASKS_AGAIN = 3;

export type Helper = Pick<GuardPlan, "name" | "weapon" | "jacket" | "skills">;

export abstract class NightRaid implements Scenario {
	public readonly bounds: Rect;
	public readonly start: Spot;
	public readonly facing: Spot;
	public readonly leave = "Drive off";
	public readonly crewFetches = true;
	protected readonly rival: RivalInfo;
	protected watch!: Watch;
	protected level!: Instance;
	protected readonly help: HelpClock;
	/** What is out there, by what one carries. */
	private readonly there = new Map<number, Prize>();
	/** Whatever has come to light by now, by its id. */
	private readonly laid = new Set<string>();
	private cash = 0;
	private crates = 0;
	private cars!: Cars;
	private flares: Flares | undefined;
	private sight: PatrolPlan | undefined;
	private flight: Flight | undefined;
	private doctorWaits: boolean;
	private waves = 0;
	private readonly helpers = new Array<string>();
	private calledAt = 0;
	private readonly waiting = new Set<thread>();
	private closed = false;

	constructor(
		protected readonly scene: Scene,
		protected readonly site: RaidSite,
		protected readonly plan: RaidPlan,
	) {
		const { place, start, facing } = site;
		this.bounds = place.bounds;
		this.start = start;
		this.facing = facing;
		this.rival = RIVALS[plan.rival];
		this.doctorWaits = this.has("doctor");
		this.help = new HelpClock(helpEvery(this.rival.helpAfter, this.has("cutters")), plan.first ? 1 : WAVES);
	}

	protected has(trick: TrickId): boolean {
		return this.plan.tricks.includes(trick);
	}

	// ── What a place has to say ────────────────────────────────────────────

	/** Put the place together. */
	protected abstract raise(): Instance;
	/** Everybody is on watch, and everything lies where it belongs. */
	protected abstract open(): void;
	/** The alarm has just been raised. */
	protected abstract loud(): void;
	/** They have arrived: bring them in, two at a time. */
	protected abstract bringHelp(wave: number): void;
	/** What can be done here besides what is always possible. */
	protected abstract choresHere(boss: Body, here: Spot): Chore | undefined;
	/** What makes a noise here, or puts out a light. */
	protected gadgets(): ReadonlyArray<Gadget> {
		return this.site.gadgets;
	}
	/** Who says what as you drive off. */
	protected abstract lastWord(): readonly [string, string];

	// ── Setting it up ──────────────────────────────────────────────────────

	public build(): Instance {
		this.level = this.raise();
		const { car, secondCar } = this.site;
		this.cars = new Cars(this.scene, this.level, this.has("second car") ? [car, secondCar] : [car]);
		return this.level;
	}

	public begin(): void {
		const { plan, scene, site } = this;
		this.watch = scene.watchOver({
			guards: guardsOf(site, plan.tricks, plan.first),
			alarms: alarmsOf(site, plan.tricks),
			dark: site.dark,
			hiding: site.hiding,
			gadgets: this.gadgets(),
			clothes: this.has("clothes") ? site.clothes : undefined,
			storeys: site.place.slopes.size() > 0,
			onLoud: () => {
				this.help.start(scene.now());
				this.loud();
			},
		});
		for (const prize of this.rival.prizes) {
			const at = site.lies[prize.id] as High | undefined;
			if (at !== undefined) this.lay(prize.id, at);
		}
		if (this.has("plan")) this.sight = new PatrolPlan(this.watch);
		if (this.has("flares")) this.flares = new Flares(scene, this.level, this.watch, site.farEnd);
		this.open();
	}

	public onStage(): void {
		const { plan, rival, scene, site } = this;
		// Somebody who does this for the first time is told. Everybody else has a look, or a plan.
		const knows = plan.first || this.has("plan");
		if (knows) scene.say("What you know", site.brief);
		// Whoever found something on the way hears what it is good for, right where it is.
		plan.tricks.forEach((trick, index) => {
			this.after((index + (knows ? 1.4 : 0.2)) * LINE_SECONDS, () =>
				scene.say(TRICKS[trick].title, `${rival.soft[trick]}.`),
			);
		});
	}

	/** Later, unless it is over by then. */
	protected after(seconds: number, what: () => void): void {
		const wait: thread = task.delay(seconds, () => {
			this.waiting.delete(wait);
			if (!this.closed) what();
		});
		this.waiting.add(wait);
	}

	// ── What there is to take ──────────────────────────────────────────────

	/** Here it lies, for whoever picks it up. Returns what to call it by from now on. */
	protected lay(id: string, at: High): number {
		const { scene, site } = this;
		const prize = this.rival.prizes.find((each) => each.id === id)!;
		const world = { ...scene.world(at), y: at.y };
		const pile = { place: "safe", kind: prize.kind, amount: prize.amount } as const;
		const item = scene.on.carry.put(scene.site, pile, world, scene.world(site.car.trunk), prize.title.lower());
		scene.on.carry.allow(scene.site, scene.family.team);
		this.there.set(item, prize);
		this.laid.add(id);
		return item;
	}

	/** Somebody else has it now. False when it is in your hands, or in the car. */
	protected takeAway(item: number): boolean {
		const lying = this.scene.on.carry.board.get(item);
		if (lying === undefined || lying.carrier !== undefined || lying.state === "delivered") return false;
		this.there.delete(item);
		this.scene.takeBack(item);
		return true;
	}

	/** It is somewhere else now, whoever had it in their hands. */
	protected move(item: number, to: High): boolean {
		const prize = this.there.get(item);
		if (prize === undefined) return false;
		this.there.delete(item);
		this.scene.takeBack(item);
		this.lay(prize.id, to);
		return true;
	}

	/** What it is called by while it lies somewhere, and nobody has it. */
	protected lies(id: string): number | undefined {
		for (const [item, prize] of this.there) if (prize.id === id) return item;
		return undefined;
	}

	/** Somebody of theirs runs off with one of the prizes. */
	protected flee(prize: string, plan: Omit<FlightPlan, "takes" | "drops">): void {
		this.flight = new Flight(this.scene, {
			...plan,
			takes: () => {
				const item = this.lies(prize);
				return item !== undefined && this.takeAway(item);
			},
			drops: (at) => this.lay(prize, at),
		});
	}

	public delivered(itemId: number): void {
		const prize = this.there.get(itemId);
		if (prize === undefined) return;
		this.there.delete(itemId);
		if (prize.kind === "cash") this.cash += prize.amount;
		else this.crates += prize.amount;
	}

	public taken(): Goods {
		return { cash: this.cash, crates: this.crates };
	}

	public units(): number {
		return this.cash + this.crates > 0 ? 1 : 0;
	}

	public leaves(): string {
		const { cash, crates } = this;
		const boxes = crates === 1 ? "a crate" : `${crates} crates`;
		if (crates === 0) return `Drive off with ${dollars(cash)}`;
		return `Drive off with ${cash > 0 ? `${dollars(cash)} and ` : ""}${boxes}`;
	}

	// ── While it runs ──────────────────────────────────────────────────────

	protected isLoud(): boolean {
		return this.watch.isLoud();
	}

	protected guard(name: string): Guard | undefined {
		return this.watch.guards.find((each) => each.plan.name === name);
	}

	public exit(): Spot {
		const boss = this.scene.boss();
		return boss !== undefined ? this.cars.trunk(this.scene.spotOf(boss)) : this.site.car.trunk;
	}

	public fetchesWithin(): number | undefined {
		return this.isLoud() ? undefined : QUIET_REACH;
	}

	/** Lying somewhere that nobody of yours has looked into. */
	private isHiding(): boolean {
		return this.laid.size() < this.rival.prizes.size();
	}

	public task(): string {
		const left = this.there.size();
		const done = this.isHiding() ? "There should be more. Look into things" : "That was all of it. Drive off";
		const seconds = this.help.secondsLeft(this.scene.now());
		if (!this.isLoud()) return left > 0 ? "Nobody knows yet. Take what you can" : done;
		if (seconds !== undefined) return `They called for help: ${seconds} s`;
		return left > 0 ? "Take what you can, and get out" : done;
	}

	public goal(): Goal | undefined {
		return this.there.size() > 0 || this.isHiding() ? undefined : { at: this.exit(), label: "Car" };
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const chore = this.choresHere(boss, here);
		if (chore !== undefined || this.scene.near(here, this.exit(), boss.stats.vanReach)) return chore;
		return this.flares?.chore();
	}

	public step(): void {
		this.cars.step();
		this.sight?.step();
		const now = this.scene.now();
		this.flight?.step(now);
		if (this.help.arrives(now)) {
			this.waves += 1;
			this.bringHelp(this.waves);
		}
		if (this.isLoud() && now > this.calledAt) this.callTogether(now);
	}

	/** People who belong to a family come together when it gets loud. They know roughly where the noise is, and go there. */
	private callTogether(now: number): void {
		this.calledAt = now + ASKS_AGAIN;
		const boss = this.scene.boss();
		if (boss === undefined || !isUp(boss.fighter)) return;
		const at = this.scene.on.fighters.standingAt(boss);
		const awake = this.watch.guards.filter((guard) => guard.isAwake()).map(({ id }) => id);
		this.scene.on.crew.alert([...awake, ...this.helpers], at, at.y);
	}

	/** They get out here, and look about as far as there when nobody tells them where you are. */
	protected hireHelp(people: ReadonlyArray<Helper>, at: ReadonlyArray<High>, walksTo: Spot): void {
		const hired = this.scene.hire(
			people.map(({ jacket, name, skills, weapon }, index) => ({
				name,
				skills,
				walksTo,
				weapon: weapon ?? "bat",
				jacket: jacket !== undefined ? Color3.fromRGB(...jacket) : undefined,
				at: { ...at[index % at.size()], y: at[index % at.size()].y ?? 0 },
			})),
		);
		for (const id of hired) this.helpers.push(id);
		this.calledAt = 0;
	}

	/** One of you, once. */
	public tends(fighterId: string): boolean {
		if (!this.doctorWaits) return false;
		this.doctorWaits = false;
		const name = this.scene.on.fighters.get(fighterId)?.setup.name ?? "You";
		this.scene.say("The doctor", `Hold still, ${name}. Count to three. ...Two was enough. Up you get.`);
		return true;
	}

	public secondChance(): Comeback {
		this.scene.say(this.rival.boss, "Put them out on the street. And leave their hats on, we're not animals.");
		return { at: this.start, facing: this.facing };
	}

	public finale(over: () => void): void {
		const boss = this.scene.boss();
		if (boss === undefined) {
			over();
			return;
		}
		this.cars.leave(boss, this.scene.crew(), this.site.unseen, this.lastWord(), over);
	}

	public close(): void {
		this.closed = true;
		for (const wait of this.waiting) task.cancel(wait);
		this.waiting.clear();
	}
}
