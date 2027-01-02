/**
 * Paid contracts. This is what every job shares: who goes, how it ends, what
 * it pays and what happens when the connection drops. The job itself, its
 * place and its steps, is a scenario from server/jobs.
 */

import { hasScenario, makeScenario } from "server/jobs/scenarios";
import { showJob, showTask } from "server/jobs/screen";
import { Comeback, Scenario, Scene, Services } from "server/jobs/scene";
import { Absent, endOf, Part } from "server/jobs/part";
import { bossId } from "server/services/CrewService";
import { Family } from "server/services/FamilyService";
import { Body } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { Entrance, Stage } from "server/services/StageService";
import { Point } from "shared/carry/carryRules";
import { Heavy } from "shared/family/people/history";
import { isUp } from "shared/combat/combatRules";
import { BOSS_ALONE_SECONDS, HELPED_HEALTH } from "shared/config/balance";
import { fall, findRecruit, rateOf, REVIVE_COST } from "shared/family/familyRules";
import { LeftBehind, RescueAnswer, RescuePrompt } from "shared/family/messages";
import { Rescue } from "shared/family/home/settle";
import { totalRisk } from "shared/family/gear";
import { BOSS_KEY } from "shared/night/night";
import { leadsFor } from "shared/campaign/next";
import { applyOutcome, Lineup, lineupOf, Outcome } from "shared/family/operations";
import { isJob, JobId, JOBS } from "shared/jobs/catalog";
import { commit, rememberFailure, Setup } from "shared/jobs/rotation";
import { jobLocks } from "shared/jobs/unlocks";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";
import { jobSite, stakeOut } from "shared/world/sites";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");

const LEAVE_SECONDS = 1;
/** Someone whose connection drops may come back to the same job for this long. */
const GRACE_SECONDS = 30;

/** After whoever sends you has had their say. */
const HINT_SECONDS = 5;
const NOT_TODAY = "Something is wrong with that place tonight. Nothing was lost. Try another one";

type Ending = "left" | "left them" | "beaten" | "lost" | "disconnected";

/** What is going to be done, and for whom. */
interface Work {
	readonly title: string;
	readonly setup: Setup;
	readonly make: (scene: Scene) => Scenario;
	/** Which contract. Missing for a part of something bigger. */
	readonly kind?: JobId;
	readonly part?: Part;
}

/** As far as it got, for when it gets no further. */
interface Made {
	scenario?: Scenario;
	stage?: Stage;
}

interface Job extends Work {
	readonly id: string;
	readonly family: Family;
	/** People can be lost here, and the Boss is asked before anybody is left. */
	readonly highRisk: boolean;
	readonly lineup: Lineup;
	readonly scenario: Scenario;
	readonly scene: Scene;
	readonly stage: Stage;
	readonly rescuers: Set<number>;
	/** Who carried whom, in order. */
	readonly rescues: Array<Rescue>;
	/** Somebody of ours went down, if only for a moment. */
	knocked: boolean;
	/** Where everyone thinks the way out is. */
	exit: Spot;
	/** Waiting for the Boss to go back or leave someone. */
	asking: boolean;
	/** Until when an absent Boss may come back. */
	holdUntil: number | undefined;
	/** Since when the Boss lies there while somebody could still come. By os.clock(). */
	waitsSince?: number;
	/** Something is being shown, and everybody stands still. */
	showing: boolean;
	/** They have been picked up once already. */
	pickedUp: boolean;
	/** A Boss whose connection dropped comes back as they were, where that matters. */
	absent: Absent | undefined;
}

export class JobService {
	private readonly jobs = new Map<number, Job>();
	private readonly rng = new Rng(os.time());

	constructor(
		private readonly on: Services,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
		on.crew.onPointed = (body, point) => this.pointed(body, point);
		const told = on.crew.onTold;
		on.crew.onTold = (body) => {
			told(body);
			this.jobs.get(body.setup.owner)?.scenario.reordered?.(body);
		};
		// Any order ends the quiet start of the first lesson.
		on.crew.onOrdered = (body) => {
			const job = this.jobs.get(body.setup.owner);
			if (job?.scene.tutorial === true) job.scene.wakeUp();
		};
	}

	// ── Requests ───────────────────────────────────────────────────────────

	/** `wanted` is a favorite version, "retry", or missing for a surprise. */
	public start(family: Family, kind: unknown, wanted: unknown): string | undefined {
		if (!isJob(kind) || (wanted !== undefined && !typeIs(wanted, "string"))) return undefined;
		if (family.activity !== undefined || family.state.pendingRaid !== undefined) return "You're busy";
		const [locked] = jobLocks(family.state, kind);
		if (locked !== undefined) return locked;
		if (JOBS[kind].coop === true) return "That one takes two Bosses. Invite one from their car on the Strip";
		const setup = commit(family.state, kind, wanted, this.rng);
		if (setup === undefined || !hasScenario(kind, setup.version)) return "That call isn't in yet. Try another";
		family.activity = "job";
		family.state.works.extra = undefined;
		this.on.families.publish(family);
		const make = (scene: Scene) => makeScenario(kind, setup.version, scene)!;
		task.spawn(() => this.tryToBegin(family, { title: JOBS[kind].title, setup, make, kind }));
		return undefined;
	}

	/** One part of something bigger. Whoever asks has made sure that the family is free for it. */
	public play(family: Family, part: Part): void {
		const { make, setup, title } = part;
		task.spawn(() => this.tryToBegin(family, { title, setup, make, part }));
	}

	public answer(family: Family, answer: RescueAnswer): void {
		const job = this.jobs.get(family.id);
		if (job === undefined) {
			this.answerLate(family, answer);
			return;
		}
		if (!job.asking) return;
		job.asking = false;
		this.on.remotes.get(RemoteName.Rescue)!.FireClient(family.player);
		if (answer === "leave") this.finish(job, "left them");
		else this.on.stages.setLive(job.stage, true);
	}

	/** Somebody was still inside when this family was last saved. */
	public resume(family: Family): void {
		const waiting = family.state.pendingRescue;
		if (waiting === undefined) return;
		family.activity = "rescue";
		this.prompt(family, waiting.left, true);
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	/** A mistake in one place must never leave a Boss standing nowhere with everything locked. */
	private tryToBegin(family: Family, work: Work): void {
		const made: Made = {};
		const [ok, why] = pcall(() => this.begin(family, work, made));
		if (ok) return;
		warn(`[Job] ${work.title} could not be put together: ${why}`);
		this.jobs.delete(family.id);
		const { scenario, stage } = made;
		if (scenario !== undefined) pcall(() => scenario.close?.());
		stakeOut(jobSite(family.home), undefined);
		if (work.part !== undefined) {
			work.part.failed();
			if (stage !== undefined) this.on.stages.close(stage, []);
			return;
		}
		if (stage !== undefined) this.on.stages.close(stage, [family]);
		family.activity = undefined;
		this.on.families.syncCrew(family);
		this.on.families.publish(family);
		if (!family.gone) this.on.remotes.get(RemoteName.Notice)!.FireClient(family.player, NOT_TODAY);
	}

	/** Yields while the place is built and the crew arrives. */
	private begin(family: Family, work: Work, made: Made): void {
		const { families, stages, carry } = this.on;
		const { kind, part, setup } = work;
		const site = jobSite(family.home);
		const lineup = lineupOf(family.state, "field");
		const first = part?.first ?? !family.state.opened;
		const alone = lineup.crew.every((id) => family.along?.includes(id) === false);
		const { dangers, seed, twist, nerve } = setup;
		const scene = new Scene(this.on, family, site, seed, alone || first, first, twist, dangers, nerve, part?.id);
		const scenario = work.make(scene);
		made.scenario = scenario;
		const start = scene.world(scenario.start);
		const stage = stages.open(site, family, () => scenario.build(), start);
		scene.stage = stage;
		made.stage = stage;
		families.muster(family, start);
		while (part !== undefined && os.clock() < part.arrivesAt && !family.gone) task.wait();
		// They may have disconnected while the place loaded.
		if (family.gone) {
			scenario.close?.();
			stages.close(stage, []);
			return;
		}
		const job: Job = {
			...work,
			id: `job:${HttpService.GenerateGUID(false)}`,
			family,
			highRisk: kind !== undefined && JOBS[kind].highRisk === true,
			lineup,
			scenario,
			scene,
			stage,
			rescuers: new Set<number>(),
			rescues: [],
			knocked: false,
			exit: scenario.exit(),
			asking: false,
			holdUntil: undefined,
			showing: false,
			pickedUp: part?.pickedUp === true,
			absent: undefined,
		};
		this.jobs.set(family.id, job);
		stakeOut(site, scenario.bounds);
		carry.watch(site, {
			delivered: (itemId) => scenario.delivered?.(itemId),
			saved: (id, carrierId) => this.onSaved(job, id, carrierId),
			hasRoom: (person) => scenario.hasRoom?.(person) ?? true,
			fetches: scenario.crewFetches === true ? "item" : undefined,
			fetchesWithin: () => scenario.fetchesWithin?.(),
			instead: (body) => (body.setup.isPlayer && !job.showing ? scenario.whileHolding?.(body) : undefined),
			arriving: () => {
				const spot = scenario.arriving?.();
				return spot !== undefined ? scene.world(spot) : undefined;
			},
			shutters: () => {
				const spot = scenario.stuckShutter?.();
				return spot !== undefined ? [{ id: "shutter", at: scene.world(spot) }] : [];
			},
		});
		[bossId(family.id), ...families.fieldCrew(family)].forEach((id, index) => {
			stages.enter(job.stage, id, this.entrance(job, index));
			if (scenario.peaceful === true) this.on.fighters.draw(id, false);
		});
		part?.arrived();
		const card = part?.card;
		if (scenario.overture === undefined && card === undefined) {
			stages.setLive(job.stage, true);
			scenario.begin();
			this.publish(job);
			return;
		}
		// Everybody is there already, and nobody moves until it has been seen.
		job.showing = true;
		scenario.begin();
		const begins = () => {
			if (this.jobs.get(family.id) !== job) return;
			job.showing = false;
			if (job.holdUntil === undefined) stages.setLive(job.stage, true);
			scenario.onStage?.();
			this.sayOnTheWayIn(job);
			this.publish(job);
		};
		if (card === undefined) {
			scenario.overture?.(begins);
			return;
		}
		const at = scene.place(scenario.start);
		const way = new Vector3(scenario.facing.x, 0, scenario.facing.z);
		this.on.cinematics.play(
			"night arrival",
			family,
			{ places: { start: CFrame.lookAt(at, at.add(way)) }, cast: {}, words: { ...card } },
			begins,
		);
	}

	/** The Boss first, then the crew on either side. */
	private entrance({ absent, family, part, scene, scenario }: Job, index: number, back?: Comeback): Entrance {
		const start = back?.at ?? scenario.start;
		const facing = back?.facing ?? scenario.facing;
		// The crew a step ahead on either side, or they would stand between the Boss and the camera.
		const [aside, ahead] = [[0, -5, 5][index], index === 0 ? 0 : 3];
		const way = new Vector3(facing.x, 0, facing.z).Unit;
		const who = index === 0 ? BOSS_KEY : this.keyOf(family, this.on.families.fieldCrew(family)[index - 1]);
		return {
			at: scene.world({
				x: start.x + way.X * ahead - way.Z * aside,
				z: start.z + way.Z * ahead + way.X * aside,
			}),
			facing: new Vector3(facing.x, 0, facing.z),
			returnTo: scene.world(start),
			rescueAt: scene.world(scenario.exit()),
			returns: false,
			as: index === 0 && absent !== undefined ? absent.shape : part?.conditionsOf(family)[who],
		};
	}

	private keyOf(family: Family, body: string): string {
		return tostring(this.on.families.recruitOf(family, body)?.id);
	}

	/** What the crew has heard, and what one can see from outside. One after the other, or nobody could read it. */
	private sayOnTheWayIn({ part, scene, stage }: Job): void {
		const lines = scene.hints.map((hint): readonly [string, string] => ["From out here", hint]);
		const word = part?.word;
		if (word !== undefined) lines.unshift([scene.crew()[0]?.setup.name ?? "You", word]);
		lines.forEach(([who, line], index) =>
			task.delay(HINT_SECONDS * (index + 1), () => {
				if (!stage.closed) scene.say(who, line);
			}),
		);
	}

	// ── What a Boss and their crew can do ──────────────────────────────────

	private choreFor(boss: Body): Chore | undefined {
		const job = this.jobs.get(boss.setup.owner);
		if (job === undefined || job.asking || job.showing || !job.stage.live) return undefined;
		const { scene, scenario } = job;
		const here = scene.spotOf(boss);
		const chore = scenario.choreFor?.(boss, here);
		if (chore !== undefined) return chore;
		const reach = math.max(boss.stats.vanReach, scenario.exitReach?.() ?? 0);
		if (!scene.near(here, scenario.exit(), reach)) return undefined;
		const left = this.leftInside(job).map((id) => this.on.fighters.get(id)!.setup.name);
		// Bringing people out of danger counts, with or without a case.
		const rescued = job.highRisk && scene.saved.size() > 0;
		let label =
			scenario.units() > 0
				? (scenario.leaves?.() ?? scenario.leave)
				: rescued
					? "Bring everyone home"
					: "Give up";
		if (left.size() > 0) label = `Leave without ${left.join(" and ")}`;
		return { key: "leave", label, seconds: LEAVE_SECONDS, done: () => this.leave(job) };
	}

	private pointed(recruit: Body, point: Point): string | undefined {
		const job = this.jobs.get(recruit.setup.owner);
		if (job === undefined) return undefined;
		const { originX, originZ } = job.scene.placement;
		// Any order ends the quiet start of the first lesson.
		if (job.scene.tutorial) job.scene.wakeUp();
		return job.scenario.pointed?.(recruit, { x: point.x - originX, z: point.z - originZ });
	}

	/** The way out has moved, such as a car that was called to another gate. */
	private moveExit(job: Job): void {
		job.exit = job.scenario.exit();
		const { fighters, families } = this.on;
		for (const id of [bossId(job.family.id), ...families.fieldCrew(job.family)]) {
			const body = fighters.get(id);
			if (body !== undefined) body.rescueAt = job.scene.world(job.scenario.exit());
		}
		this.publish(job);
	}

	private leave(job: Job): void {
		if (job.highRisk && this.leftInside(job).size() > 0) {
			this.ask(job);
			return;
		}
		if (job.scenario.finale === undefined || job.scenario.units() === 0) {
			this.finish(job, "left");
			return;
		}
		job.showing = true;
		this.on.stages.setLive(job.stage, false);
		job.scenario.finale(() => {
			if (this.jobs.get(job.family.id) !== job) return;
			const { holdUntil } = job;
			this.finish(job, "left");
			// Gone during the last scene: nobody is going to come back to this job.
			if (holdUntil !== undefined && job.family.gone) this.on.families.disband(job.family);
		});
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { fighters, families } = this.on;
		const now = Workspace.GetServerTimeNow();
		for (const [, job] of this.jobs) {
			if (job.holdUntil !== undefined) {
				// Whoever is back and only waits for a body is not given up.
				if (now >= job.holdUntil && job.family.gone) this.giveUp(job);
				continue;
			}
			if (job.asking) continue;
			job.scene.moveAll();
			if (job.showing) continue;
			job.scene.stepDangers();
			job.scenario.step?.();
			if (job.scenario.exit() !== job.exit) this.moveExit(job);
			const boss = fighters.get(bossId(job.family.id));
			// Between falling out of the world and coming back there is no body to judge by.
			if (boss === undefined) continue;
			const standing = families
				.fieldCrew(job.family)
				.some((id) => isUp(fighters.get(id)?.fighter ?? boss.fighter));
			job.knocked =
				job.knocked || !isUp(boss.fighter) || this.leftInside(job).size() > 0 || job.scene.saved.size() > 0;
			this.comeRound(job, boss, standing);
			const lost = job.scenario.lost?.();
			if (!isUp(boss.fighter) && !standing) {
				if (!this.pickUp(job)) this.finish(job, "beaten");
			} else if (lost !== undefined) {
				job.scene.tell(lost);
				this.finish(job, "lost");
			} else this.describe(job);
		}
	}

	/** Whoever was to help them up may be stuck behind a door or on another floor. Nobody lies there for ever. */
	private comeRound(job: Job, boss: Body, standing: boolean): void {
		if (isUp(boss.fighter) || !standing) {
			job.waitsSince = undefined;
			return;
		}
		const now = os.clock();
		job.waitsSince ??= now;
		if (now - job.waitsSince < BOSS_ALONE_SECONDS) return;
		job.waitsSince = undefined;
		this.on.fighters.recover(boss.setup.id, HELPED_HEALTH);
		job.scene.tell("Nobody could get to you. You're back on your feet");
	}

	/** Once in every job, everybody going down is only the end of a stage. Returns whether they are on their feet again. */
	private pickUp(job: Job): boolean {
		if (job.pickedUp || job.highRisk) return false;
		const back = job.scenario.secondChance?.();
		if (back === undefined) return false;
		job.pickedUp = true;
		const { fighters, families, carry } = this.on;
		[bossId(job.family.id), ...families.fieldCrew(job.family)].forEach((id, index) => {
			const body = fighters.get(id);
			if (body === undefined) return;
			carry.forceDrop(body);
			// Nobody lies here any more, and nobody is out of it.
			carry.removePerson(id);
			job.scene.saved.delete(id);
			fighters.recover(id);
			const { at, facing } = this.entrance(job, index, back);
			fighters.place(id, at, back.at.y ?? 0, facing);
		});
		return true;
	}

	private onSaved(job: Job, fighterId: string, carrierId: string): void {
		const { families } = this.on;
		const carrier = families.recruitOf(job.family, carrierId);
		job.family.state.rescueLesson = true;
		if (job.scenario.tends?.(fighterId) === true) {
			this.on.carry.removePerson(fighterId);
			this.on.fighters.recover(fighterId);
		} else job.scene.saved.add(fighterId);
		if (carrier !== undefined) job.rescuers.add(carrier.id);
		const saved = families.recruitOf(job.family, fighterId);
		if (saved !== undefined) job.rescues.push({ by: carrier?.id ?? 0, who: saved.id });
	}

	/** Crew who are down and have not been brought to the exit. */
	private leftInside(job: Job): Array<string> {
		return this.on.families.fieldCrew(job.family).filter((id) => {
			const fighter = this.on.fighters.get(id)?.fighter;
			return !job.scene.saved.has(id) && fighter?.downSince !== undefined;
		});
	}

	private describe(job: Job): void {
		const { player } = job.family;
		const names = this.leftInside(job).map((id) => this.on.fighters.get(id)!.setup.name);
		let text = job.scenario.task();
		if (this.on.fighters.get(bossId(job.family.id))?.fighter.downSince !== undefined) text = "You're down. Hold on";
		else if (names.size() > 0) text = `${names.join(" and ")} down. Carry them to safety`;
		const goal = job.scenario.goal?.();
		showTask(player, text, goal && { at: job.scene.world(goal.at), label: goal.label, height: goal.height });
	}

	private publish(job: Job): void {
		const { scene, scenario, title, family } = job;
		showJob(family.player, {
			title,
			site: scene.site,
			peaceful: scenario.peaceful === true,
			exit: scene.world(scenario.exit()),
		});
		this.describe(job);
	}

	// ── A dropped connection ───────────────────────────────────────────────

	/** The Boss is going, and still has a body. */
	public noteBoss(family: Family): void {
		const job = this.jobs.get(family.id);
		const shape = this.on.fighters.shapeOf(bossId(family.id));
		if (job?.part === undefined || shape === undefined) return;
		job.absent = { shape, fired: this.on.families.firedBy(family) };
	}

	/** The Boss has disconnected. Returns true while the job waits for them, so the family has to stay. */
	public bossLeft(family: Family): boolean {
		const job = this.jobs.get(family.id);
		if (job === undefined) return false;
		// A family that is open on another server by now has nothing to come back to here.
		if (job.highRisk || !family.save.isOpen()) {
			this.finish(job, "disconnected");
			return false;
		}
		job.holdUntil = Workspace.GetServerTimeNow() + GRACE_SECONDS;
		this.on.stages.setLive(job.stage, false);
		return true;
	}

	public isWaitingFor(family: Family): boolean {
		return this.jobs.get(family.id)?.holdUntil !== undefined;
	}

	/** The Boss is back and has a body again. Returns false when there was no job to come back to. */
	public welcomeBack(family: Family): boolean {
		const job = this.jobs.get(family.id);
		if (job?.holdUntil === undefined) return false;
		job.holdUntil = undefined;
		this.on.stages.enter(job.stage, bossId(family.id), this.entrance(job, 0));
		job.absent = undefined;
		if (job.scenario.peaceful === true) this.on.fighters.draw(bossId(family.id), false);
		this.on.stages.setLive(job.stage, true);
		this.on.families.publish(family);
		this.publish(job);
		job.scene.tell("You're back. Pick up where you left off");
		return true;
	}

	/** Nobody came back in time: that counts as a retreat. */
	private giveUp(job: Job): void {
		this.finish(job, "disconnected");
		this.on.families.disband(job.family);
	}

	// ── Going back, or not ─────────────────────────────────────────────────

	private ask(job: Job): void {
		job.asking = true;
		this.on.stages.setLive(job.stage, false);
		const left = new Array<number>();
		for (const id of this.leftInside(job)) {
			const recruit = this.on.families.recruitOf(job.family, id);
			if (recruit !== undefined) left.push(recruit.id);
		}
		this.remember(job);
		job.family.save.saveNow();
		this.prompt(job.family, left, false);
	}

	private prompt(family: Family, left: ReadonlyArray<number>, resumed: boolean): void {
		const people = new Array<LeftBehind>();
		for (const id of left) {
			const recruit = findRecruit(family.state, id);
			if (recruit === undefined) continue;
			const { name, look, level, complexion, face, wardrobe } = recruit;
			people.push({
				id,
				name,
				look,
				complexion,
				face,
				outfit: wardrobe.field,
				level,
				rate: rateOf(recruit),
				invested: totalRisk(recruit),
			});
		}
		const question: RescuePrompt = { people, reviveCost: REVIVE_COST, resumed };
		this.on.remotes.get(RemoteName.Rescue)!.FireClient(family.player, question);
	}

	/** Write down an unresolved high-risk job, so a lost connection decides nothing. */
	private remember(job: Job): void {
		const ids = (bodies: ReadonlyArray<string>) => {
			const out = new Array<number>();
			for (const body of bodies) {
				const recruit = this.on.families.recruitOf(job.family, body);
				if (recruit !== undefined) out.push(recruit.id);
			}
			return out;
		};
		job.family.state.pendingRescue = {
			id: job.id,
			crew: [...job.lineup.crew],
			managers: [...job.lineup.managers],
			left: ids(this.leftInside(job)),
			saved: ids([...job.scene.saved]),
			cases: job.scenario.units(),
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
		const { title, minutes, pay } = JOBS.pickup;
		family.state.pendingRescue = undefined;
		family.activity = undefined;
		this.on.remotes.get(RemoteName.Rescue)!.FireClient(family.player);
		this.settle(family, {
			id: waiting.id,
			title,
			progress: cases > 0 ? "paid" : "none",
			job: "pickup",
			attempt: true,
			now: Workspace.GetServerTimeNow(),
			lineup: { crew: waiting.crew, managers: waiting.managers },
			minutes: cases > 0 ? minutes : 0,
			pay: { cash: pay.cash * cases, crates: pay.crates * cases },
			hurt: [...waiting.left, ...waiting.saved].map((id) => ({ id, misses: 2 })),
			rescuers: [],
			abandoned: leaving ? [...waiting.left] : [],
		});
	}

	// ── The end ────────────────────────────────────────────────────────────

	/** The end of a part. Nobody is paid, and everybody stays until whoever asked for it knows where they go. */
	private endPart(job: Job, part: Part, how: Ending): void {
		const { stages } = this.on;
		const { absent, family, pickedUp, rescuers, rescues, scenario, scene, stage } = job;
		const units = how === "left" ? scenario.units() : 0;
		const ending = endOf(this.on, family, {
			units,
			saved: scene.saved,
			left: this.leftInside(job),
			pickedUp,
			caught: how === "beaten",
			rescuers,
			rescues,
			absent,
			aftermath: units > 0 ? scenario.aftermath?.() : undefined,
		});
		this.jobs.delete(family.id);
		scenario.close?.();
		scene.watch?.end();
		stages.empty(stage);
		stakeOut(scene.site, undefined);
		task.spawn(() => {
			part.over(
				how === "disconnected" ? "dropped" : how === "beaten" ? "beaten" : "left",
				new Map([[family, ending]]),
			);
			stages.close(stage, []);
		});
	}

	private finish(job: Job, how: Ending): void {
		const { kind, part } = job;
		if (part !== undefined) this.endPart(job, part, how);
		else if (kind !== undefined) this.endContract(job, kind, how);
	}

	private endContract(job: Job, kind: JobId, how: Ending): void {
		const { families, stages } = this.on;
		const { family, highRisk, scenario, scene } = job;
		const info = JOBS[kind];
		const left = this.leftInside(job);
		const unresolved = how === "disconnected" && highRisk && left.size() > 0;
		if (unresolved) this.remember(job);
		else family.state.pendingRescue = undefined;

		const away = how === "left" || how === "left them";
		const units = away ? scenario.units() : 0;
		const everyoneBack = highRisk && away && left.size() === 0 && scene.saved.size() > 0;
		const hurt = new Array<{ id: number; misses: number }>();
		const abandoned = new Array<number>();
		// An ordinary contract that was paid, and not the very first one.
		const lasting = units > 0 && how === "left" && !highRisk && family.state.opened && !scene.tutorial;
		const heavy = new Array<Heavy>();
		for (const id of families.fieldCrew(family)) {
			const recruit = families.recruitOf(family, id);
			if (recruit === undefined) continue;
			if (scene.saved.has(id)) hurt.push({ id: recruit.id, misses: highRisk ? 2 : 1 });
			else if (left.includes(id)) {
				if (how === "left them") {
					fall(family.state, recruit.id, Workspace.GetServerTimeNow());
					abandoned.push(recruit.id);
				} else {
					hurt.push({ id: recruit.id, misses: 2 });
					if (lasting) heavy.push({ id: recruit.id, doing: this.on.fighters.get(id)?.doing ?? "other" });
				}
			}
		}

		const proofs = families.proofsOf(family);
		const aftermath = units > 0 ? scenario.aftermath?.() : undefined;
		this.jobs.delete(family.id);
		scenario.close?.();
		// Before anybody gets dressed for home.
		scene.watch?.end();
		stages.close(job.stage, [family]);
		stakeOut(scene.site, undefined);
		family.activity = undefined;
		if (unresolved) return;
		if (units === 0) rememberFailure(family.state, kind, job.setup);
		if (!family.state.opened && units === 0) {
			// The first job can be tried as often as it takes, and nobody pays for learning.
			families.publish(family);
			scene.tell("Nobody got hurt for real. Try that one again");
			return;
		}
		this.settle(family, {
			id: job.id,
			title: info.title,
			progress: units > 0 ? "paid" : everyoneBack ? "saved" : "none",
			job: kind,
			attempt: true,
			now: Workspace.GetServerTimeNow(),
			lineup: job.lineup,
			// Saving everyone counts as a success, but no case means no business income.
			minutes: units > 0 ? info.minutes : 0,
			pay: { cash: info.pay.cash * units, crates: info.pay.crates * units },
			hurt,
			heavy,
			proofs,
			rescuers: [...job.rescuers],
			rescues: job.rescues,
			clean: !job.knocked,
			abandoned,
			practiced: families.practiceOf(family),
			fired: families.firedBy(family),
			aftermath,
		});
	}

	/** Count it all up, save it, and tell them. */
	public settle(family: Family, outcome: Outcome): void {
		const { families, remotes } = this.on;
		// Open on another server by now: nothing that happens here is written down any more, so nothing is paid either.
		if (!family.save.isOpen()) return;
		const report = applyOutcome(family.state, outcome, this.rng);
		families.settled(family);
		if (report === undefined || family.gone) return;
		remotes.get(RemoteName.Report)!.FireClient(family.player, {
			...report,
			next: leadsFor(family.state).main,
			clipping: outcome.aftermath?.clipping,
		});
	}
}
