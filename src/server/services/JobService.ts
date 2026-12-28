/**
 * Paid contracts at the factory. Each family gets its own copy of the level,
 * far from the city, for as long as the job lasts.
 */

import { CarryService } from "server/services/CarryService";
import { bossId, CrewService } from "server/services/CrewService";
import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { buildExitMarker, buildFactory, buildShutter, moveCar } from "server/world/FactoryBuilder";
import { distance, Point } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { WeaponId } from "shared/combat/weapons";
import { fall, findRecruit, rateOf, REVIVE_COST, VETERAN_LEVEL } from "shared/family/familyRules";
import { jobLocks } from "shared/family/familyText";
import { LeftBehind, RescueAnswer, RescuePrompt } from "shared/family/messages";
import { applyOutcome, JobId, JOBS, Lineup, lineupOf, Outcome } from "shared/family/operations";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { MOST_TEXT, PlayerAttribute } from "shared/tags";
import {
	FACTORY_ARRIVAL,
	FACTORY_CAR,
	FACTORY_SECOND_EXIT,
	FACTORY_START,
	PAYROLL_CASE,
	PAYROLL_RIVALS,
	PICKUP_RIVALS,
	SHUTTER,
	VAULT_CASES,
} from "shared/world/factoryLayout";
import { Spot } from "shared/world/districtLayout";
import { jobSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");

/** Far longer than a job should take. After this the crew has to run. */
const PATIENCE = 2.5;
const CAR_SPACES = 2;
const FIX_REACH = 6;
const LEAVE_SECONDS = 1;
/** How close to the marked exit a Driver has to be pointed, and to be. */
const EXIT_SNAP = 8;
const CALL_REACH = 40;
const GREY = Color3.fromRGB(84, 88, 98);
const RIVALS: ReadonlyArray<{ name: string; weapon: WeaponId }> = [
	{ name: "Watchman", weapon: "pistol" },
	{ name: "Foreman", weapon: "bat" },
	{ name: "Driver", weapon: "pistol" },
	{ name: "Boss man", weapon: "shotgun" },
];

interface Job {
	readonly id: string;
	readonly family: Family;
	readonly kind: JobId;
	readonly site: number;
	readonly encounter: number;
	readonly lineup: Lineup;
	readonly rivals: Array<string>;
	readonly endsAt: number;
	/** Cases in the car, as loot ids. */
	readonly inCar: Array<number>;
	/** Bodies carried to the car. */
	readonly saved: Set<string>;
	readonly rescuers: Set<number>;
	level: Folder | undefined;
	shutter: Part | undefined;
	fixingSince: number | undefined;
	/** The body playing the wounded in the rescue lesson. */
	lesson: string | undefined;
	/** Which exit the car waits at, and how often it has been moved. */
	car: Spot;
	carCalls: number;
	/** Waiting for the Boss to go back or leave someone. */
	asking: boolean;
	begun: boolean;
}

export class JobService {
	private readonly jobs = new Map<number, Job>();
	private readonly rng = new Rng(os.time());

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly crew: CrewService,
		private readonly families: FamilyService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
		crew.onPointed = (body, point) => this.callCar(body, point);
	}

	// ── Requests ───────────────────────────────────────────────────────────

	public start(family: Family, kind: JobId): string | undefined {
		const info = JOBS[kind];
		if (info === undefined) return undefined;
		if (family.activity !== undefined || family.state.pendingRaid !== undefined) return "You're busy";
		const [locked] = jobLocks(family.state, kind);
		if (locked !== undefined) return locked;
		family.activity = "job";
		const job: Job = {
			id: `job:${HttpService.GenerateGUID(false)}`,
			family,
			kind,
			site: jobSite(family.home),
			encounter: this.fighters.newEncounter(),
			lineup: lineupOf(family.state, "field"),
			rivals: [],
			endsAt: Workspace.GetServerTimeNow() + info.minutes * 60 * PATIENCE,
			inCar: [],
			saved: new Set<string>(),
			rescuers: new Set<number>(),
			level: undefined,
			shutter: undefined,
			fixingSince: undefined,
			lesson: undefined,
			car: FACTORY_CAR,
			carCalls: 0,
			asking: false,
			begun: false,
		};
		this.jobs.set(family.id, job);
		this.families.publish(family);
		task.spawn(() => this.begin(job));
		return undefined;
	}

	/** What a Boss with empty hands can do on a job: work the shutter, or get in the car. */
	private choreFor(boss: Body): Chore | undefined {
		const job = this.jobs.get(boss.setup.owner);
		if (job === undefined || !job.begun || job.asking) return undefined;
		const here = this.fighters.pointOf(boss);
		const placement = SITES[job.site];
		if (job.shutter !== undefined && distance(here, toWorld(placement, SHUTTER.beside)) <= FIX_REACH) {
			const seconds = boss.stats.shutterSeconds;
			return { key: "shutter", label: "Free the shutter", seconds, done: () => this.openShutter(job, boss) };
		}
		if (distance(here, toWorld(placement, job.car)) > boss.stats.vanReach) return undefined;
		const [left] = this.leftInside(job);
		let label = job.inCar.size() > 0 ? "Drive off" : "Give up";
		if (left !== undefined) label = `Leave without ${this.fighters.get(left)!.setup.name}`;
		return { key: "leave", label, seconds: LEAVE_SECONDS, done: () => this.leave(job) };
	}

	/** Pointing a Driver at the other exit brings the car there. */
	private callCar(driver: Body, point: Point): string | undefined {
		const job = this.jobs.get(driver.setup.owner);
		if (job === undefined || !job.begun || job.level === undefined || driver.stats.carCalls === 0) return undefined;
		const placement = SITES[job.site];
		const other = job.car === FACTORY_CAR ? FACTORY_SECOND_EXIT : FACTORY_CAR;
		const exit = toWorld(placement, other);
		if (distance(point, exit) > EXIT_SNAP) return undefined;
		if (job.carCalls >= driver.stats.carCalls) return "I can't move it again";
		const near = distance(this.fighters.pointOf(driver), exit) <= CALL_REACH;
		if (!near && !driver.stats.longRange) return "Too far. Get me closer, or give me the radio";
		job.carCalls += 1;
		moveCar(job.level, (other.x - job.car.x) * (placement.turned ? -1 : 1));
		job.car = other;
		this.carry.moveVan(job.site, exit);
		for (const id of [bossId(job.family.id), ...this.families.fieldCrew(job.family)]) {
			const body = this.fighters.get(id);
			if (body !== undefined) body.rescueAt = exit;
		}
		this.publish(job);
		return "The car's on its way";
	}

	private leave(job: Job): void {
		if (JOBS[job.kind].highRisk && this.leftInside(job).size() > 0) this.ask(job);
		else this.finish(job, "drove off");
	}

	public answer(family: Family, answer: RescueAnswer): void {
		const job = this.jobs.get(family.id);
		if (job === undefined) {
			this.answerLate(family, answer);
			return;
		}
		if (!job.asking) return;
		job.asking = false;
		this.remotes.get(RemoteName.Rescue)!.FireClient(family.player);
		if (answer === "leave") this.finish(job, "left them");
		else this.pause(job, false);
	}

	/** The Boss has disconnected. */
	public bossLeft(family: Family): void {
		const job = this.jobs.get(family.id);
		if (job !== undefined) this.finish(job, "disconnected");
	}

	/** Somebody was still inside when this family was last saved. */
	public resume(family: Family): void {
		const waiting = family.state.pendingRescue;
		if (waiting === undefined) return;
		family.activity = "rescue";
		this.prompt(family, waiting.left, true);
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	private begin(job: Job): void {
		const { family, site } = job;
		const placement = SITES[site];
		const start = toWorld(placement, FACTORY_START);
		const car = toWorld(placement, FACTORY_CAR);
		job.level = buildFactory(family.home);
		job.shutter = buildShutter(family.home);
		buildExitMarker(family.home, job.level);
		pcall(() => family.player.RequestStreamAroundAsync(new Vector3(start.x, 4, start.z), 5));
		// They may have disconnected while the factory loaded.
		if (this.jobs.get(family.id) !== job) return;

		const spots = job.kind === "payroll" ? [PAYROLL_CASE] : VAULT_CASES;
		for (const spot of spots) {
			this.carry.put(site, { place: "safe", kind: "cash", amount: 1 }, toWorld(placement, spot), car, "the case");
		}
		this.carry.watch(site, {
			delivered: (itemId) => {
				job.inCar.push(itemId);
				this.describe(job);
			},
			saved: (id, carrierId) => this.onSaved(job, id, carrierId),
			hasRoom: (person) => this.hasRoom(job, person),
		});
		this.carry.allow(site, family.team);

		const sign = placement.turned ? -1 : 1;
		const ahead = new Vector3(FACTORY_ARRIVAL.x * sign, 0, FACTORY_ARRIVAL.z * sign);
		[bossId(family.id), ...this.families.fieldCrew(family)].forEach((id, index) => {
			const body = this.fighters.get(id);
			if (body === undefined) return;
			body.site = site;
			body.returnTo = start;
			body.rescueAt = car;
			body.returns = false;
			this.carry.forceDrop(body);
			this.fighters.recover(id);
			const at = toWorld(placement, { x: FACTORY_START.x, z: FACTORY_START.z + [0, -4, 4][index] });
			if (index > 0) this.crew.station(id, at, undefined, false);
			this.fighters.place(id, at, 0, ahead);
			this.fighters.draw(id, true);
			this.fighters.setEncounter(id, job.encounter);
		});
		this.hireRivals(job);
		this.stageLesson(job);
		job.begun = true;
		this.publish(job);
	}

	private hireRivals(job: Job): void {
		const posts = job.kind === "payroll" ? PAYROLL_RIVALS : PICKUP_RIVALS;
		// A Boss on their own, or a brand new family, meets a smaller crew.
		const alone = job.lineup.crew.size() === 0 || job.family.state.raid.paidJobs === 0;
		posts.forEach((spot, index) => {
			if (alone && job.kind === "payroll" && index >= 2) return;
			const id = `job:${job.family.id}:${index}`;
			const post = { ...toWorld(SITES[job.site], spot), floor: spot.y };
			const { name, weapon } = RIVALS[index % RIVALS.size()];
			job.rivals.push(id);
			task.spawn(() => {
				this.crew.hire({
					id,
					name,
					team: `job:${job.family.id}`,
					home: job.family.home,
					owner: 0,
					slot: index + 1,
					weapon,
					jacket: GREY,
					at: post,
					post,
				});
				if (this.jobs.get(job.family.id) !== job) {
					this.crew.dismiss(id);
					return;
				}
				const body = this.fighters.get(id);
				if (body !== undefined) body.site = job.site;
				this.crew.station(id, post, post, true);
				this.fighters.draw(id, true);
				this.fighters.setEncounter(id, job.asking ? 0 : job.encounter);
			});
		});
	}

	/**
	 * Before anyone's life is at stake, the family practises once: a recruit
	 * plays wounded on a Payroll Run and has to be carried to the car.
	 */
	private stageLesson(job: Job): void {
		const { state } = job.family;
		if (job.kind !== "payroll" || state.rescueLesson) return;
		if (state.recruits.every((each) => each.level < VETERAN_LEVEL)) return;
		const pupil = this.families.fieldCrew(job.family)[0];
		const body = pupil !== undefined ? this.fighters.get(pupil) : undefined;
		if (body === undefined) return;
		const at = toWorld(SITES[job.site], { x: FACTORY_START.x + 8, z: FACTORY_START.z - 4 });
		this.fighters.place(pupil, at);
		body.fighter.health = 0;
		body.fighter.downSince = os.clock();
		job.lesson = pupil;
		this.fighters.refresh(pupil);
		this.carry.addPerson(body);
		this.tell(job.family, `Rescue lesson: carry ${body.setup.name} to the car. Order it, or do it yourself.`);
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const now = Workspace.GetServerTimeNow();
		for (const [, job] of this.jobs) {
			if (!job.begun || job.asking) continue;
			this.fixShutter(job);
			const boss = this.fighters.get(bossId(job.family.id));
			// Between falling out of the world and coming back there is no body to judge by.
			if (boss === undefined) continue;
			const standing = this.families
				.fieldCrew(job.family)
				.some((id) => id !== job.lesson && isUp(this.fighters.get(id)?.fighter ?? boss.fighter));
			if (!isUp(boss.fighter) && !standing) this.finish(job, "beaten");
			else if (now >= job.endsAt) this.finish(job, "too slow");
			else this.describe(job);
		}
	}

	private fixShutter(job: Job): void {
		if (job.shutter === undefined) return;
		const beside = toWorld(SITES[job.site], SHUTTER.beside);
		let fixer: Body | undefined;
		for (const id of this.families.fieldCrew(job.family)) {
			const body = this.fighters.get(id);
			if (body === undefined || !isUp(body.fighter)) continue;
			if (distance(this.fighters.pointOf(body), beside) <= FIX_REACH) fixer = body;
		}
		if (fixer === undefined) {
			job.fixingSince = undefined;
			return;
		}
		job.fixingSince ??= os.clock();
		if (os.clock() - job.fixingSince < fixer.stats.shutterSeconds) return;
		this.openShutter(job, fixer);
	}

	private openShutter(job: Job, by: Body): void {
		job.shutter?.Destroy();
		job.shutter = undefined;
		this.tell(job.family, `${by.setup.isPlayer ? "You" : by.setup.name} got the shutter open`);
	}

	/** Two spaces in the car. The wounded always get one, even if a case has to come out. */
	private hasRoom(job: Job, person: boolean): boolean {
		if (job.kind !== "pickup" || job.inCar.size() + job.saved.size() < CAR_SPACES) return true;
		if (!person) {
			this.tell(job.family, "The car is full");
			return false;
		}
		const out = job.inCar.pop();
		if (out === undefined) return true;
		const beside = toWorld(SITES[job.site], { x: job.car.x + 7, z: job.car.z });
		this.carry.unload(out, beside);
		this.tell(job.family, "Took a case out to make room");
		return true;
	}

	private onSaved(job: Job, fighterId: string, carrierId: string): void {
		const carrier = this.families.recruitOf(job.family, carrierId);
		if (fighterId === job.lesson) {
			job.lesson = undefined;
			job.family.state.rescueLesson = true;
			this.fighters.recover(fighterId);
			this.carry.removePerson(fighterId);
			this.crew.recall(fighterId);
			this.tell(job.family, "That's how it's done. Last Pickup is open to you now.");
			return;
		}
		job.saved.add(fighterId);
		job.family.state.rescueLesson = true;
		if (carrier !== undefined) job.rescuers.add(carrier.id);
		this.describe(job);
	}

	/** Crew who are down and have not been brought to the car. */
	private leftInside(job: Job): Array<string> {
		return this.families.fieldCrew(job.family).filter((id) => {
			const fighter = this.fighters.get(id)?.fighter;
			return id !== job.lesson && fighter?.downSince !== undefined;
		});
	}

	private describe(job: Job): void {
		const left = this.leftInside(job).map((id) => this.fighters.get(id)!.setup.name);
		const names = left.join(" and ");
		const wanted = job.kind === "payroll" ? 1 : CAR_SPACES;
		let text: string;
		if (this.fighters.get(bossId(job.family.id))?.fighter.downSince !== undefined) text = "You're down. Hold on";
		else if (left.size() > 0) text = `${names} down. Carry them to the car`.sub(1, MOST_TEXT);
		else if (job.inCar.size() === 0) text = job.kind === "payroll" ? "Get the case to the car" : "Clear the vault";
		else if (job.inCar.size() < wanted && job.saved.size() === 0) text = "One more case, or drive off now";
		else text = "Get to the car and drive off";
		const { player } = job.family;
		if (player.GetAttribute(PlayerAttribute.Task) !== text) player.SetAttribute(PlayerAttribute.Task, text);
	}

	private publish(job: Job): void {
		const { player } = job.family;
		const car = toWorld(SITES[job.site], job.car);
		player.SetAttribute(PlayerAttribute.RaidRival, JOBS[job.kind].title);
		player.SetAttribute(PlayerAttribute.RaidSite, job.site);
		player.SetAttribute(PlayerAttribute.RaidEndsAt, job.endsAt);
		player.SetAttribute(PlayerAttribute.RaidPhase, "raid");
		player.SetAttribute(PlayerAttribute.CarX, car.x);
		player.SetAttribute(PlayerAttribute.CarZ, car.z);
		this.describe(job);
		player.SetAttribute(PlayerAttribute.RaidRole, "job");
	}

	// ── Going back, or not ─────────────────────────────────────────────────

	private ask(job: Job): void {
		job.asking = true;
		this.pause(job, true);
		const left = new Array<number>();
		for (const id of this.leftInside(job)) {
			const recruit = this.families.recruitOf(job.family, id);
			if (recruit !== undefined) left.push(recruit.id);
		}
		this.remember(job);
		job.family.save.saveNow();
		this.prompt(job.family, left, false);
	}

	private pause(job: Job, on: boolean): void {
		for (const id of [bossId(job.family.id), ...this.families.fieldCrew(job.family), ...job.rivals]) {
			this.fighters.root(id, on);
			this.fighters.setEncounter(id, on ? 0 : job.encounter);
		}
	}

	private prompt(family: Family, left: ReadonlyArray<number>, resumed: boolean): void {
		const people = new Array<LeftBehind>();
		for (const id of left) {
			const recruit = findRecruit(family.state, id);
			if (recruit === undefined) continue;
			const { name, look, level } = recruit;
			people.push({ id, name, look, level, rate: rateOf(recruit) });
		}
		const question: RescuePrompt = { people, reviveCost: REVIVE_COST, resumed };
		this.remotes.get(RemoteName.Rescue)!.FireClient(family.player, question);
	}

	/** Write down an unresolved high-risk job, so a lost connection decides nothing. */
	private remember(job: Job): void {
		const ids = (bodies: ReadonlyArray<string>) => {
			const out = new Array<number>();
			for (const body of bodies) {
				const recruit = this.families.recruitOf(job.family, body);
				if (recruit !== undefined) out.push(recruit.id);
			}
			return out;
		};
		job.family.state.pendingRescue = {
			id: job.id,
			crew: [...job.lineup.crew],
			managers: [...job.lineup.managers],
			left: ids(this.leftInside(job)),
			saved: ids([...job.saved]),
			cases: job.inCar.size(),
		};
	}

	private answerLate(family: Family, answer: RescueAnswer): void {
		const waiting = family.state.pendingRescue;
		if (waiting === undefined || (answer !== "leave" && answer !== "forfeit")) return;
		const leaving = answer === "leave";
		if (leaving) {
			for (const id of waiting.left) fall(family.state, id, Workspace.GetServerTimeNow());
		}
		const cases = leaving ? waiting.cases : 0;
		family.state.pendingRescue = undefined;
		family.activity = undefined;
		this.remotes.get(RemoteName.Rescue)!.FireClient(family.player);
		this.settle(family, {
			id: waiting.id,
			title: JOBS.pickup.title,
			progress: cases > 0 ? "paid" : "none",
			job: "pickup",
			now: Workspace.GetServerTimeNow(),
			lineup: { crew: waiting.crew, managers: waiting.managers },
			minutes: cases > 0 ? JOBS.pickup.minutes : 0,
			pay: { cash: JOBS.pickup.pay.cash * cases, crates: JOBS.pickup.pay.crates * cases },
			hurt: [...waiting.left, ...waiting.saved].map((id) => ({ id, misses: 2 })),
			rescuers: [],
		});
	}

	// ── The end ────────────────────────────────────────────────────────────

	private finish(job: Job, how: "drove off" | "left them" | "beaten" | "too slow" | "disconnected"): void {
		const { family } = job;
		const info = JOBS[job.kind];
		const left = this.leftInside(job);
		const unresolved = how === "disconnected" && info.highRisk && left.size() > 0;
		if (unresolved) this.remember(job);
		else family.state.pendingRescue = undefined;

		const away = how === "drove off" || how === "left them";
		const cases = away ? job.inCar.size() : 0;
		const everyoneBack = info.highRisk && away && left.size() === 0 && job.saved.size() > 0;
		const hurt = new Array<{ id: number; misses: number }>();
		for (const id of this.families.fieldCrew(family)) {
			const recruit = this.families.recruitOf(family, id);
			if (recruit === undefined) continue;
			if (job.saved.has(id)) hurt.push({ id: recruit.id, misses: info.highRisk ? 2 : 1 });
			else if (left.includes(id)) {
				if (how === "left them") fall(family.state, recruit.id, Workspace.GetServerTimeNow());
				else hurt.push({ id: recruit.id, misses: 2 });
			}
		}

		this.jobs.delete(family.id);
		this.carry.watch(job.site, undefined);
		for (const id of [bossId(family.id), ...this.families.fieldCrew(family)]) {
			const body = this.fighters.get(id);
			if (body !== undefined) this.carry.forceDrop(body);
		}
		this.carry.clear(job.site);
		for (const id of job.rivals) this.crew.dismiss(id);
		this.families.bringHome(family, true);
		family.activity = undefined;
		job.level?.Destroy();
		job.shutter?.Destroy();
		if (unresolved) return;
		if (!family.state.opened && cases === 0) {
			// The first job can be tried as often as it takes, and nobody pays for learning.
			this.families.publish(family);
			this.tell(family, "Nobody got hurt for real. Try that one again");
			return;
		}
		this.settle(family, {
			id: job.id,
			title: info.title,
			progress: cases > 0 ? "paid" : everyoneBack ? "saved" : "none",
			job: job.kind,
			now: Workspace.GetServerTimeNow(),
			lineup: job.lineup,
			// Saving everyone counts as a success, but no case means no business income.
			minutes: cases > 0 ? info.minutes : 0,
			pay: { cash: info.pay.cash * cases, crates: info.pay.crates * cases },
			hurt,
			rescuers: [...job.rescuers],
		});
	}

	private settle(family: Family, outcome: Outcome): void {
		const report = applyOutcome(family.state, outcome, this.rng);
		this.families.syncCrew(family);
		this.families.updateStats(family);
		this.families.publish(family);
		family.save.saveNow();
		if (report !== undefined && !family.gone) {
			this.remotes.get(RemoteName.Report)!.FireClient(family.player, report);
		}
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
