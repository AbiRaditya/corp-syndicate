/**
 * Jobs for two families. Both Bosses and one recruit each share one place and
 * one result: everybody is paid in full, or nobody is.
 */

import { ConvoyJob } from "server/jobs/coop/convoy";
import { GapJob } from "server/jobs/coop/gap";
import { PairScenario, PairScene } from "server/jobs/coop/pair";
import { RelayJob } from "server/jobs/coop/relay";
import { Services } from "server/jobs/scene";
import { showJob, showTask } from "server/jobs/screen";
import { bossId } from "server/services/CrewService";
import { Family, streamTo } from "server/services/FamilyService";
import { Body } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { JobService } from "server/services/JobService";
import { Entrance, Stage } from "server/services/StageService";
import { distance } from "shared/carry/carryRules";
import { notePartner } from "shared/family/community/ties";
import { Lineup, lineupOf } from "shared/family/operations";
import { across, Dock, DOCKS, EXIT, EXIT_REACH } from "shared/jobs/basinLayout";
import { JOBS } from "shared/jobs/catalog";
import { commit } from "shared/jobs/rotation";
import { Rng } from "shared/rng";
import { jobSite } from "shared/world/sites";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");
const JOB = "two cars";
const LEAVE_SECONDS = 1;
const GIVE_UP_REACH = 7;
/** A partner whose connection drops may come back for this long. */
const GRACE_SECONDS = 30;

const MAKERS: Record<string, (scene: PairScene) => PairScenario> = {
	gap: (scene) => new GapJob(scene),
	relay: (scene) => new RelayJob(scene),
	convoy: (scene) => new ConvoyJob(scene),
};

interface Pair {
	readonly id: string;
	readonly families: Record<Dock, Family>;
	readonly lineups: Record<Dock, Lineup>;
	readonly scene: PairScene;
	readonly scenario: PairScenario;
	readonly stage: Stage;
	/** Who is missing, and until when their place is kept. */
	readonly missing: Map<Dock, number>;
}

export class CoopService {
	private readonly pairs = new Set<Pair>();
	private readonly rng = new Rng(os.time() + 11);
	/** Told about every joint job that paid. */
	public onCleared: (families: ReadonlyArray<Family>, id: string) => void = () => {};

	constructor(
		private readonly on: Services,
		private readonly jobs: JobService,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	/** Both have said yes. */
	public start(from: Family, to: Family): void {
		const { families } = this.on;
		// Whoever knows fewer versions decides, so nobody skips the first run.
		const host = from.state.cleared[JOB] === true ? to : from;
		const setup = commit(host.state, JOB, undefined, this.rng);
		if (setup === undefined || MAKERS[setup.version] === undefined) return;
		for (const family of [from, to]) {
			family.activity = "job";
			families.publish(family);
		}
		task.spawn(() => this.begin(from, to, setup.version, setup.seed));
	}

	/** Yields while the place is built and both crews arrive. */
	private begin(west: Family, east: Family, version: string, seed: number): void {
		const { families, stages, carry, fighters } = this.on;
		const pairOf: Record<Dock, Family> = { west, east };
		const site = jobSite(west.home);
		const scene = new PairScene(this.on, pairOf, site, seed);
		const scenario = MAKERS[version](scene);
		const stage = stages.open(site, west, () => scenario.build(), scene.world(scenario.starts.west));
		scene.stage = stage;
		streamTo(east.player, scene.world(scenario.starts.east));
		const lineups = { west: this.lineup(west), east: this.lineup(east) };
		for (const dock of DOCKS) families.muster(pairOf[dock], scene.world(scenario.starts[dock]), 1);
		const pair: Pair = {
			id: `two cars:${HttpService.GenerateGUID(false)}`,
			families: pairOf,
			lineups,
			scene,
			scenario,
			stage,
			missing: new Map<Dock, number>(),
		};
		this.pairs.add(pair);
		// Somebody may have left while everything loaded.
		if (west.gone || east.gone) {
			this.finish(pair, "called off");
			return;
		}
		carry.watch(site, { delivered: (itemId) => scenario.delivered?.(itemId), saved: () => {} });
		for (const dock of DOCKS) {
			const family = pairOf[dock];
			[bossId(family.id), ...families.fieldCrew(family).filter((_, index) => index < 1)].forEach((id, index) => {
				stages.enter(stage, id, this.entrance(pair, dock, index));
				fighters.draw(id, false);
			});
		}
		stages.setLive(stage, true);
		scenario.begin();
		for (const dock of DOCKS) this.publish(pair, dock);
	}

	/** One recruit each. The rest of the crew has the evening off. */
	private lineup(family: Family): Lineup {
		const { crew, managers } = lineupOf(family.state, "field");
		return { crew: crew.filter((_, index) => index < 1), managers };
	}

	private entrance({ scene, scenario }: Pair, dock: Dock, index: number): Entrance {
		const start = scenario.starts[dock];
		const { facing } = scenario;
		return {
			at: scene.world({ x: start.x + index * 5, z: start.z - index * 3 }),
			facing: new Vector3(facing.x, 0, facing.z),
			returnTo: scene.world(start),
			rescueAt: scene.world(EXIT),
			returns: false,
		};
	}

	private pairOf(family: Family): readonly [Pair, Dock] | undefined {
		for (const pair of this.pairs) {
			const dock = DOCKS.find((each) => pair.families[each] === family);
			if (dock !== undefined) return [pair, dock];
		}
		return undefined;
	}

	// ── While it runs ──────────────────────────────────────────────────────

	private choreFor(boss: Body): Chore | undefined {
		const family = this.on.families.get(boss.setup.owner);
		const found = family !== undefined ? this.pairOf(family) : undefined;
		if (found === undefined) return undefined;
		const [pair, dock] = found;
		const { scene, scenario, stage } = pair;
		if (!stage.live) return undefined;
		const here = scene.spotOf(boss);
		const chore = scenario.choreFor(boss, here, dock);
		if (chore !== undefined) return chore;
		if (scene.near(here, EXIT, EXIT_REACH) && scenario.isSecured()) {
			if (!this.bothThere(pair)) return undefined;
			return {
				key: "leave together",
				label: "Leave together",
				seconds: LEAVE_SECONDS,
				done: () => this.finish(pair, "paid"),
			};
		}
		if (!scene.near(here, scenario.giveUps[dock], GIVE_UP_REACH)) return undefined;
		return {
			key: "give up",
			label: "Call it off for both",
			seconds: LEAVE_SECONDS,
			done: () => this.finish(pair, "called off"),
		};
	}

	private bothThere({ scene }: Pair): boolean {
		return DOCKS.every((dock) => {
			const boss = scene.bossOf(dock);
			return boss !== undefined && distance(scene.spotOf(boss), EXIT) <= EXIT_REACH;
		});
	}

	public step(): void {
		const now = Workspace.GetServerTimeNow();
		for (const pair of [...this.pairs]) {
			let late = false;
			for (const [, waitsUntil] of pair.missing) late = late || now >= waitsUntil;
			if (late) {
				this.finish(pair, "no fault");
				continue;
			}
			if (pair.missing.size() > 0) continue;
			pair.scene.moveAll();
			pair.scenario.step?.();
			for (const dock of DOCKS) this.describe(pair, dock);
		}
	}

	private describe({ families, scenario, scene, missing }: Pair, dock: Dock): void {
		const family = families[dock];
		if (family.gone) return;
		const waiting = missing.size() > 0;
		let text = waiting ? "Waiting for your partner to come back" : scenario.task(dock);
		const boss = scene.bossOf(dock);
		if (scenario.isSecured() && boss !== undefined && distance(scene.spotOf(boss), EXIT) <= EXIT_REACH) {
			const partner = scene.bossOf(across(dock));
			const there = partner !== undefined && distance(scene.spotOf(partner), EXIT) <= EXIT_REACH;
			text = there ? "Leave together" : "Wait for your partner";
		}
		const goal = scenario.goal(dock);
		showTask(family.player, text, goal && { at: scene.world(goal.at), label: goal.label });
	}

	private publish(pair: Pair, dock: Dock): void {
		const { scene, families } = pair;
		showJob(families[dock].player, {
			title: JOBS[JOB].title,
			site: scene.site,
			peaceful: true,
			exit: scene.world(EXIT),
		});
		this.describe(pair, dock);
	}

	// ── A dropped connection ───────────────────────────────────────────────

	/** Returns true while their place on the job is kept, so the family has to stay. */
	public bossLeft(family: Family): boolean {
		const found = this.pairOf(family);
		if (found === undefined) return false;
		const [pair, dock] = found;
		// With both of them gone there is nobody left to wait for.
		if (pair.families[across(dock)].gone) {
			this.finish(pair, "no fault");
			return false;
		}
		pair.missing.set(dock, Workspace.GetServerTimeNow() + GRACE_SECONDS);
		this.on.stages.setLive(pair.stage, false);
		pair.scene.tellOne(
			across(dock),
			`${family.name} lost the connection. Their place is kept for ${GRACE_SECONDS} seconds`,
		);
		this.describe(pair, across(dock));
		return true;
	}

	public isWaitingFor(family: Family): boolean {
		const found = this.pairOf(family);
		return found !== undefined && found[0].missing.has(found[1]);
	}

	/** They are back and have a body again. Returns false when there was nothing to come back to. */
	public welcomeBack(family: Family): boolean {
		const found = this.pairOf(family);
		if (found === undefined || !found[0].missing.has(found[1])) return false;
		const [pair, dock] = found;
		pair.missing.delete(dock);
		this.on.stages.enter(pair.stage, bossId(family.id), this.entrance(pair, dock, 0));
		this.on.fighters.draw(bossId(family.id), false);
		if (pair.missing.size() === 0) this.on.stages.setLive(pair.stage, true);
		this.on.families.publish(family);
		this.publish(pair, dock);
		pair.scene.tell(`${family.name} is back`);
		return true;
	}

	// ── The end ────────────────────────────────────────────────────────────

	private finish(pair: Pair, how: "paid" | "called off" | "no fault"): void {
		if (!this.pairs.delete(pair)) return;
		const { families, stages } = this.on;
		const { title, minutes, pay } = JOBS[JOB];
		const paid = how === "paid";
		pair.scenario.close?.();
		stages.close(pair.stage, [pair.families.west, pair.families.east]);
		const now = Workspace.GetServerTimeNow();
		for (const dock of DOCKS) {
			const family = pair.families[dock];
			const partner = pair.families[across(dock)];
			family.activity = undefined;
			if (paid) {
				if (notePartner(family.state, partner.id, now)) {
					pair.scene.tellOne(dock, "Five different Bosses! Your car gets the Good Neighbor plate");
				}
				this.jobs.settle(family, {
					id: pair.id,
					title,
					progress: "paid",
					job: JOB,
					now,
					lineup: pair.lineups[dock],
					minutes,
					pay,
					hurt: [],
					rescuers: [],
					practiced: families.practiceOf(family),
				});
			} else {
				families.syncCrew(family);
				families.publish(family);
				const why =
					how === "no fault"
						? "Your partner didn't make it back. Nobody lost anything"
						: "The job was called off. Nobody lost anything";
				pair.scene.tellOne(dock, why);
			}
			// Their place was only kept for this job.
			if (family.gone) families.disband(family);
		}
		if (paid) this.onCleared([pair.families.west, pair.families.east], pair.id);
	}
}
