/**
 * Runs the safe scenes of the chapters: scouting, favors and tricks. Each one
 * is saved as soon as it is done, so leaving or losing the connection only
 * ever repeats the scene somebody was in.
 */

import { ChapterScene } from "server/campaign/chapterScene";
import { DrillScene } from "server/campaign/drill";
import { makeChapterScene, SafeStep } from "server/campaign/scenes";
import { showJob, showTask } from "server/jobs/screen";
import { Scene, Services } from "server/jobs/scene";
import { bossId } from "server/services/CrewService";
import { Family } from "server/services/FamilyService";
import { Body } from "server/services/FighterService";
import { note } from "server/services/InsightService";
import { Chore, HandsService } from "server/services/HandsService";
import { Stage } from "server/services/StageService";
import { CHAPTERS, discover, phaseOf, tacticOf, Target } from "shared/campaign/chapters";
import { nextStepIn } from "shared/campaign/next";
import { applyOutcome, Lineup, lineupOf, Report } from "shared/family/operations";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { arenaSite, jobSite } from "shared/world/sites";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");
const LEAVE_SECONDS = 1.2;
/** Time to enjoy it before the report comes up. */
const AFTERWARDS = 2.6;
const SEEDS = 1e6;

interface Visit {
	readonly id: string;
	readonly family: Family;
	/** Neither of these for the rescue drill. */
	readonly area?: Target;
	readonly step?: SafeStep;
	readonly lineup: Lineup;
	readonly scene: Scene;
	readonly play: ChapterScene;
	readonly stage: Stage;
	/** Only to see it again. Nothing is saved or paid. */
	readonly again: boolean;
	readonly since: number;
	doneAt: number | undefined;
}

export class ChapterService {
	private readonly visits = new Map<number, Visit>();
	private readonly rng = new Rng(os.time() + 11);

	constructor(
		private readonly on: Services,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	/** Go on with an area's story, or see an earlier scene `again`. Returns why not. */
	public start(family: Family, area: Target, again?: SafeStep): string | undefined {
		if (family.activity !== undefined || family.state.pendingRaid !== undefined) return "You're busy";
		const phase = phaseOf(family.state, area);
		const step = again ?? phase;
		if (phase === "locked") return "That comes later";
		if (step !== "scout" && step !== "favor" && step !== "disrupt") return "Plan the fight first";
		if (again !== undefined && !this.hasSeen(phase, again)) return "Play it for real first";
		family.activity = "chapter";
		family.state.works.extra = undefined;
		this.on.families.publish(family);
		task.spawn(() => this.begin(family, again !== undefined, area, step));
		return undefined;
	}

	/** Carrying somebody out, for practice. */
	public drill(family: Family): string | undefined {
		if (family.activity !== undefined || family.state.pendingRaid !== undefined) return "You're busy";
		family.activity = "chapter";
		this.on.families.publish(family);
		task.spawn(() => this.begin(family, true));
		return undefined;
	}

	private hasSeen(phase: ReturnType<typeof phaseOf>, step: SafeStep): boolean {
		const order: ReadonlyArray<string> = ["scout", "favor", "disrupt", "prepare", "owned"];
		return order.indexOf(phase) > order.indexOf(step);
	}

	/** Yields while the place is built and sent to the Boss's screen. */
	private begin(family: Family, again: boolean, area?: Target, step?: SafeStep): void {
		const { families, stages, fighters } = this.on;
		// Favors have a place of their own. The rest happens on the family's own streets.
		const site = step === "favor" ? jobSite(family.home) : arenaSite(family.home);
		const scene = new Scene(this.on, family, site, this.rng.nextInteger(1, SEEDS), true, false);
		const play =
			area !== undefined && step !== undefined ? makeChapterScene(area, step, scene) : new DrillScene(scene);
		const start = scene.world(play.start);
		const stage = stages.open(site, family, () => play.build(), start);
		scene.stage = stage;
		families.muster(family, start);
		if (family.gone) {
			stages.close(stage, []);
			return;
		}
		const visit: Visit = {
			id: `chapter:${HttpService.GenerateGUID(false)}`,
			family,
			area,
			step,
			lineup: lineupOf(family.state, "field"),
			scene,
			play,
			stage,
			again,
			since: Workspace.GetServerTimeNow(),
			doneAt: undefined,
		};
		this.visits.set(family.id, visit);
		[bossId(family.id), ...families.fieldCrew(family)].forEach((id, index) => {
			const way = new Vector3(play.facing.x, 0, play.facing.z).Unit;
			const [aside, back] = [[0, -4, 4][index], index === 0 ? 0 : -4];
			stages.enter(stage, id, {
				at: scene.world({
					x: play.start.x + way.X * back - way.Z * aside,
					z: play.start.z + way.Z * back + way.X * aside,
				}),
				facing: way,
				returnTo: start,
				rescueAt: start,
				returns: false,
			});
			fighters.draw(id, false);
		});
		this.on.carry.watch(site, {
			delivered: (itemId) => play.delivered?.(itemId),
			saved: (id) => play.rescued?.(id),
			hasRoom: (person) => play.hasRoom?.(person) ?? true,
		});
		stages.setLive(stage, true);
		play.begin();
		showJob(family.player, { title: this.titleOf(visit), site, peaceful: true, exit: start });
		this.describe(visit);
	}

	private titleOf({ area, step }: Visit): string {
		return area !== undefined && step !== undefined ? CHAPTERS[area][step].title : "Rescue drill";
	}

	private choreFor(boss: Body): Chore | undefined {
		const visit = this.visits.get(boss.setup.owner);
		if (visit === undefined || visit.doneAt !== undefined || !visit.stage.live) return undefined;
		const { play, scene } = visit;
		const here = scene.spotOf(boss);
		const chore = play.choreFor?.(boss, here);
		if (chore !== undefined) return chore;
		if (!scene.near(here, play.start)) return undefined;
		return { key: "leave", label: "Leave for now", seconds: LEAVE_SECONDS, done: () => this.close(visit, false) };
	}

	public step(): void {
		for (const [, visit] of this.visits) {
			visit.scene.moveAll();
			visit.play.step?.();
			const now = Workspace.GetServerTimeNow();
			if (visit.doneAt === undefined && visit.play.findings() !== undefined) visit.doneAt = now + AFTERWARDS;
			if (visit.doneAt !== undefined && now >= visit.doneAt) this.close(visit, true);
			else this.describe(visit);
		}
	}

	private describe({ family, play, scene, doneAt }: Visit): void {
		const goal = doneAt === undefined ? play.goal?.() : undefined;
		showTask(family.player, play.task(), goal && { at: scene.world(goal.at), label: goal.label });
	}

	/** The Boss has disconnected. The scene starts over when they return. */
	public bossLeft(family: Family): void {
		const visit = this.visits.get(family.id);
		if (visit !== undefined) this.close(visit, visit.doneAt !== undefined);
	}

	// ── The end ────────────────────────────────────────────────────────────

	private close(visit: Visit, done: boolean): void {
		const { family, stage, play } = visit;
		if (!this.visits.delete(family.id)) return;
		play.close?.();
		this.on.stages.close(stage, [family]);
		family.activity = undefined;
		const { area, step, again, since } = visit;
		if (area !== undefined && step !== undefined && !again) {
			const seconds = math.floor(Workspace.GetServerTimeNow() - since);
			note(family, `${done ? "Finished" : "Left"} ${step}, ${area}`, seconds);
		}
		const report = done && !visit.again ? this.settle(visit) : undefined;
		const { families, remotes } = this.on;
		families.showDistrict(family);
		families.syncCrew(family);
		families.updateStats(family);
		families.publish(family);
		family.save.saveNow();
		if (report !== undefined && !family.gone) remotes.get(RemoteName.Report)!.FireClient(family.player, report);
	}

	private settle(visit: Visit): Report | undefined {
		const { family, area, step, play, lineup, id } = visit;
		const { state } = family;
		if (area === undefined || step === undefined) return undefined;
		const { favor, tactics } = CHAPTERS[area];
		let report: Report | undefined;
		if (step === "favor") {
			report = applyOutcome(
				state,
				{
					id,
					title: favor.title,
					progress: "paid",
					favor: area,
					attempt: true,
					lineup,
					minutes: favor.minutes,
					pay: favor.pay,
					hurt: [],
					rescuers: [],
					now: Workspace.GetServerTimeNow(),
				},
				this.rng,
			);
		} else if (discover(state, area, step, play.findings())) {
			const kept = tacticOf(area, state.chapters[area]?.tactic) ?? tactics[0];
			const line = step === "scout" ? this.titleOf(visit) + ": done" : `Your plan: ${kept.title.lower()}`;
			report = {
				title: this.titleOf(visit),
				success: true,
				pay: { cash: 0, crates: 0 },
				income: 0,
				wallet: 0,
				lines: [{ text: line, good: true }],
			};
		}
		return report && { ...report, next: nextStepIn(state, area) };
	}
}
