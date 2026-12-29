/**
 * Paid contracts. This is what every job shares: who goes, how it ends, what
 * it pays and what happens when the connection drops. The job itself, its
 * place and its steps, is a scenario from server/jobs.
 */

import { hasScenario, makeScenario } from "server/jobs/scenarios";
import { showJob, showTask } from "server/jobs/screen";
import { Scenario, Scene, Services } from "server/jobs/scene";
import { bossId } from "server/services/CrewService";
import { Family } from "server/services/FamilyService";
import { Body } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { Entrance, Stage } from "server/services/StageService";
import { Point } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { fall, findRecruit, rateOf, REVIVE_COST, VETERAN_LEVEL } from "shared/family/familyRules";
import { LeftBehind, RescueAnswer, RescuePrompt } from "shared/family/messages";
import { Rescue } from "shared/family/home/settle";
import { totalRisk } from "shared/family/gear";
import { applyOutcome, Lineup, lineupOf, Outcome } from "shared/family/operations";
import { isJob, JobId, JOBS } from "shared/jobs/catalog";
import { commit, rememberFailure, Setup } from "shared/jobs/rotation";
import { jobLocks } from "shared/jobs/unlocks";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";
import { jobSite } from "shared/world/sites";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");

const LEAVE_SECONDS = 1;
/** Someone whose connection drops may come back to the same job for this long. */
const GRACE_SECONDS = 30;

type Ending = "left" | "left them" | "beaten" | "lost" | "disconnected";

interface Job {
	readonly id: string;
	readonly family: Family;
	readonly kind: JobId;
	readonly setup: Setup;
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
	/** The body playing the wounded in the rescue lesson. */
	lesson: string | undefined;
	/** Waiting for the Boss to go back or leave someone. */
	asking: boolean;
	/** Until when an absent Boss may come back. */
	holdUntil: number | undefined;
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
		task.spawn(() => this.begin(family, kind, setup));
		return undefined;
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

	/** Yields while the place is built and the crew arrives. */
	private begin(family: Family, kind: JobId, setup: Setup): void {
		const { families, stages, carry } = this.on;
		const site = jobSite(family.home);
		const lineup = lineupOf(family.state, "field");
		const first = !family.state.opened;
		const alone = lineup.crew.size() === 0;
		const scene = new Scene(this.on, family, site, setup.seed, alone || first, first && !alone);
		const scenario = makeScenario(kind, setup.version, scene)!;
		const start = scene.world(scenario.start);
		const stage = stages.open(site, family, () => scenario.build(), start);
		scene.stage = stage;
		families.muster(family, start);
		// They may have disconnected while the place loaded.
		if (family.gone) {
			scenario.close?.();
			stages.close(stage, []);
			return;
		}
		const job: Job = {
			id: `job:${HttpService.GenerateGUID(false)}`,
			family,
			kind,
			setup,
			lineup,
			scenario,
			scene,
			stage,
			rescuers: new Set<number>(),
			rescues: [],
			knocked: false,
			exit: scenario.exit(),
			lesson: undefined,
			asking: false,
			holdUntil: undefined,
		};
		this.jobs.set(family.id, job);
		carry.watch(site, {
			delivered: (itemId) => scenario.delivered?.(itemId),
			saved: (id, carrierId) => this.onSaved(job, id, carrierId),
			hasRoom: (person) => scenario.hasRoom?.(person) ?? true,
		});
		[bossId(family.id), ...families.fieldCrew(family)].forEach((id, index) => {
			stages.enter(job.stage, id, this.entrance(job, index));
			if (scenario.peaceful === true) this.on.fighters.draw(id, false);
		});
		stages.setLive(job.stage, true);
		scenario.begin();
		this.stageLesson(job);
		this.publish(job);
	}

	/** The Boss first, then the crew on either side. */
	private entrance({ scene, scenario }: Job, index: number): Entrance {
		const { start, facing } = scenario;
		// The crew a step ahead on either side, or they would stand between the Boss and the camera.
		const [aside, ahead] = [[0, -5, 5][index], index === 0 ? 0 : 3];
		const way = new Vector3(facing.x, 0, facing.z).Unit;
		return {
			at: scene.world({
				x: start.x + way.X * ahead - way.Z * aside,
				z: start.z + way.Z * ahead + way.X * aside,
			}),
			facing: new Vector3(facing.x, 0, facing.z),
			returnTo: scene.world(start),
			rescueAt: scene.world(scenario.exit()),
			returns: false,
		};
	}

	/**
	 * Before anyone's life is at stake, the family practises once: a recruit
	 * plays wounded on a Payroll Run and has to be carried to the car.
	 */
	private stageLesson(job: Job): void {
		const { fighters, carry, families } = this.on;
		const { state } = job.family;
		if (job.kind !== "payroll" || state.rescueLesson) return;
		if (state.recruits.every((each) => each.level < VETERAN_LEVEL)) return;
		const pupil = families.fieldCrew(job.family)[0];
		const body = pupil !== undefined ? fighters.get(pupil) : undefined;
		if (body === undefined) return;
		const { x, z } = job.scenario.start;
		fighters.place(pupil, job.scene.world({ x: x + 8, z: z - 4 }));
		body.fighter.health = 0;
		body.fighter.downSince = os.clock();
		job.lesson = pupil;
		fighters.refresh(pupil);
		carry.addPerson(body);
		job.scene.tell(`Rescue lesson: carry ${body.setup.name} to the car. Order it, or do it yourself.`);
	}

	// ── What a Boss and their crew can do ──────────────────────────────────

	private choreFor(boss: Body): Chore | undefined {
		const job = this.jobs.get(boss.setup.owner);
		if (job === undefined || job.asking || !job.stage.live) return undefined;
		const { scene, scenario } = job;
		const here = scene.spotOf(boss);
		const chore = scenario.choreFor?.(boss, here);
		if (chore !== undefined) return chore;
		const reach = math.max(boss.stats.vanReach, scenario.exitReach?.() ?? 0);
		if (!scene.near(here, scenario.exit(), reach)) return undefined;
		const [left] = this.leftInside(job);
		// Bringing people out of danger counts, with or without a case.
		const rescued = JOBS[job.kind].highRisk === true && scene.saved.size() > 0;
		let label = scenario.units() > 0 ? scenario.leave : rescued ? "Bring everyone home" : "Give up";
		if (left !== undefined) label = `Leave without ${this.on.fighters.get(left)!.setup.name}`;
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
		if (JOBS[job.kind].highRisk === true && this.leftInside(job).size() > 0) this.ask(job);
		else this.finish(job, "left");
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { fighters, families } = this.on;
		const now = Workspace.GetServerTimeNow();
		for (const [, job] of this.jobs) {
			if (job.holdUntil !== undefined) {
				if (now >= job.holdUntil) this.giveUp(job);
				continue;
			}
			if (job.asking) continue;
			job.scene.moveAll();
			job.scenario.step?.();
			if (job.scenario.exit() !== job.exit) this.moveExit(job);
			const boss = fighters.get(bossId(job.family.id));
			// Between falling out of the world and coming back there is no body to judge by.
			if (boss === undefined) continue;
			const standing = families
				.fieldCrew(job.family)
				.some((id) => id !== job.lesson && isUp(fighters.get(id)?.fighter ?? boss.fighter));
			job.knocked =
				job.knocked || !isUp(boss.fighter) || this.leftInside(job).size() > 0 || job.scene.saved.size() > 0;
			const lost = job.scenario.lost?.();
			if (!isUp(boss.fighter) && !standing) this.finish(job, "beaten");
			else if (lost !== undefined) {
				job.scene.tell(lost);
				this.finish(job, "lost");
			} else this.describe(job);
		}
	}

	private onSaved(job: Job, fighterId: string, carrierId: string): void {
		const { fighters, carry, crew, families } = this.on;
		const carrier = families.recruitOf(job.family, carrierId);
		job.family.state.rescueLesson = true;
		if (fighterId === job.lesson) {
			job.lesson = undefined;
			fighters.recover(fighterId);
			carry.removePerson(fighterId);
			crew.recall(fighterId);
			job.scene.tell("That's how it's done. You know how to bring people home now");
			return;
		}
		job.scene.saved.add(fighterId);
		if (carrier !== undefined) job.rescuers.add(carrier.id);
		const saved = families.recruitOf(job.family, fighterId);
		if (saved !== undefined) job.rescues.push({ by: carrier?.id ?? 0, who: saved.id });
	}

	/** Crew who are down and have not been brought to the exit. */
	private leftInside(job: Job): Array<string> {
		return this.on.families.fieldCrew(job.family).filter((id) => {
			const fighter = this.on.fighters.get(id)?.fighter;
			return id !== job.lesson && !job.scene.saved.has(id) && fighter?.downSince !== undefined;
		});
	}

	private describe(job: Job): void {
		const { player } = job.family;
		const names = this.leftInside(job).map((id) => this.on.fighters.get(id)!.setup.name);
		let text = job.scenario.task();
		if (this.on.fighters.get(bossId(job.family.id))?.fighter.downSince !== undefined) text = "You're down. Hold on";
		else if (names.size() > 0) text = `${names.join(" and ")} down. Carry them to the exit`;
		const goal = job.scenario.goal?.();
		showTask(player, text, goal && { at: job.scene.world(goal.at), label: goal.label });
	}

	private publish(job: Job): void {
		const { scene, scenario, kind, family } = job;
		showJob(family.player, {
			title: JOBS[kind].title,
			site: scene.site,
			peaceful: scenario.peaceful === true,
			exit: scene.world(scenario.exit()),
		});
		this.describe(job);
	}

	// ── A dropped connection ───────────────────────────────────────────────

	/** The Boss has disconnected. Returns true while the job waits for them, so the family has to stay. */
	public bossLeft(family: Family): boolean {
		const job = this.jobs.get(family.id);
		if (job === undefined) return false;
		if (JOBS[job.kind].highRisk === true) {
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
			const { name, look, level, complexion, wardrobe } = recruit;
			people.push({
				id,
				name,
				look,
				complexion,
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

	private finish(job: Job, how: Ending): void {
		const { families, stages } = this.on;
		const { family, scenario, scene } = job;
		const info = JOBS[job.kind];
		const highRisk = info.highRisk === true;
		const left = this.leftInside(job);
		const unresolved = how === "disconnected" && highRisk && left.size() > 0;
		if (unresolved) this.remember(job);
		else family.state.pendingRescue = undefined;

		const away = how === "left" || how === "left them";
		const units = away ? scenario.units() : 0;
		const everyoneBack = highRisk && away && left.size() === 0 && scene.saved.size() > 0;
		const hurt = new Array<{ id: number; misses: number }>();
		const abandoned = new Array<number>();
		for (const id of families.fieldCrew(family)) {
			const recruit = families.recruitOf(family, id);
			if (recruit === undefined) continue;
			if (scene.saved.has(id)) hurt.push({ id: recruit.id, misses: highRisk ? 2 : 1 });
			else if (left.includes(id)) {
				if (how === "left them") {
					fall(family.state, recruit.id, Workspace.GetServerTimeNow());
					abandoned.push(recruit.id);
				} else hurt.push({ id: recruit.id, misses: 2 });
			}
		}

		this.jobs.delete(family.id);
		scenario.close?.();
		stages.close(job.stage, [family]);
		family.activity = undefined;
		if (unresolved) return;
		if (units === 0) rememberFailure(family.state, job.kind, job.setup);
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
			job: job.kind,
			attempt: true,
			now: Workspace.GetServerTimeNow(),
			lineup: job.lineup,
			// Saving everyone counts as a success, but no case means no business income.
			minutes: units > 0 ? info.minutes : 0,
			pay: { cash: info.pay.cash * units, crates: info.pay.crates * units },
			hurt,
			rescuers: [...job.rescuers],
			rescues: job.rescues,
			clean: !job.knocked,
			abandoned,
			practiced: families.practiceOf(family),
			fired: families.firedBy(family),
		});
	}

	/** Count it all up, save it, and tell them. */
	public settle(family: Family, outcome: Outcome): void {
		const { families, remotes } = this.on;
		const report = applyOutcome(family.state, outcome, this.rng);
		// Something may have been finished while they were out.
		families.showDistrict(family);
		families.syncCrew(family);
		families.updateStats(family);
		families.publish(family);
		family.save.saveNow();
		if (report !== undefined && !family.gone) remotes.get(RemoteName.Report)!.FireClient(family.player, report);
	}
}
