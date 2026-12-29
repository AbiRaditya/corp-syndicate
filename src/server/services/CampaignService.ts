/**
 * The fight that ends each chapter, on a private copy of the district. Every
 * area can be won alone, tried again for free, and once won is never lost.
 * What happens in the fight itself is up to its showdown.
 */

import { Showdown } from "server/campaign/showdown";
import { makeShowdown } from "server/campaign/showdowns";
import { showTask } from "server/jobs/screen";
import { Scene, Services } from "server/jobs/scene";
import { bossId, crewId } from "server/services/CrewService";
import { Family, GUARD_SLOTS } from "server/services/FamilyService";
import { Body } from "server/services/FighterService";
import { note } from "server/services/InsightService";
import { Chore, HandsService } from "server/services/HandsService";
import { Stage } from "server/services/StageService";
import { arrange, buildDistrict } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import { Heavy } from "shared/family/people/history";
import { CHAPTERS, phaseOf, tacticOf, Target } from "shared/campaign/chapters";
import { STAND_SECONDS } from "shared/campaign/lastStand";
import { leadAfter } from "shared/campaign/next";
import { ORIGINAL_PLAN } from "shared/defense/plan";
import { sheetOf } from "shared/defense/sheet";
import { spendRounds } from "shared/family/gear";
import { Rescue } from "shared/family/home/settle";
import { applyOutcome, Lineup, lineupOf } from "shared/family/operations";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { PlayerAttribute } from "shared/tags";
import { AREA_INFO } from "shared/world/campaign";
import { HOME_RESCUE, VAN_DROP } from "shared/world/districtLayout";
import { arenaSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");

/** Far longer than any of these should take. */
const PATIENCE = 8 * 60;
const LEAVE_REACH = 6;
const LEAVE_SECONDS = 2;
const SEEDS = 1e6;

interface Takeover {
	readonly id: string;
	readonly family: Family;
	readonly area: Target;
	readonly scene: Scene;
	readonly stage: Stage;
	readonly fight: Showdown;
	readonly lineup: Lineup;
	/** This side's crew, by body. */
	readonly crew: ReadonlyArray<string>;
	readonly startedAt: number;
	readonly endsAt: number;
	readonly saved: Set<string>;
	readonly rescuers: Set<number>;
	readonly rescues: Array<Rescue>;
	/** Already theirs. Nothing changes, whoever wins. */
	readonly again: boolean;
}

export class CampaignService {
	private readonly takeovers = new Map<number, Takeover>();
	private readonly rng = new Rng(os.time() + 3);
	/** Told when a family has just won its whole district. */
	public onDistrictWon: (family: Family) => void = () => {};

	constructor(
		private readonly on: Services,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	/** Returns why not, or undefined when it has begun. */
	public start(family: Family, area: Target): string | undefined {
		if (family.activity !== undefined) return "You're busy";
		const phase = phaseOf(family.state, area);
		if (phase === "locked") return "You can't take that one yet";
		if (phase !== "prepare" && phase !== "owned") return "Look around there first";
		family.activity = "takeover";
		family.state.works.extra = undefined;
		this.on.families.publish(family);
		task.spawn(() => this.begin(family, area, phase === "owned"));
		return undefined;
	}

	/** The Boss has disconnected. */
	public bossLeft(family: Family): void {
		const takeover = this.takeovers.get(family.id);
		if (takeover !== undefined) this.finish(takeover, false);
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	private begin(family: Family, area: Target, again: boolean): void {
		const { families, stages, carry } = this.on;
		const site = arenaSite(family.home);
		const placement = SITES[site];
		const sheet = sheetOf(family.id, family.state);
		const tactic = tacticOf(area, family.state.chapters[area]?.tactic) ?? CHAPTERS[area].tactics[0];
		const scene = new Scene(this.on, family, site, this.rng.nextInteger(1, SEEDS), false, false);
		const fight = makeShowdown(area, scene, tactic.id, sheet);
		const start = toWorld(placement, fight.start);
		const { atHome } = fight;
		const stage = stages.open(
			site,
			family,
			() => {
				const district = buildDistrict(placement, `Arena${family.home + 1}`, family.home);
				district.nameSign.Text = AREA_INFO[area].title;
				const { built, seatsBought } = family.state;
				arrange(district, { built, floors: seatsBought, plan: atHome ? sheet.plan : ORIGINAL_PLAN });
				fight.furnish(district);
				district.folder.Parent = Workspace;
				return district.folder;
			},
			start,
		);
		scene.stage = stage;
		if (!atHome) families.muster(family, start);
		// They may have disconnected while the block was being built.
		if (family.gone) {
			stages.close(stage, []);
			return;
		}
		const now = Workspace.GetServerTimeNow();
		const guards = atHome ? sheet.guards.map((_, index) => crewId(family.id, GUARD_SLOTS[index])) : [];
		const takeover: Takeover = {
			id: `takeover:${HttpService.GenerateGUID(false)}`,
			family,
			area,
			scene,
			stage,
			fight,
			lineup: lineupOf(family.state, atHome ? "guard" : "field"),
			crew: atHome ? guards : families.fieldCrew(family),
			startedAt: now,
			endsAt: now + (atHome ? STAND_SECONDS : PATIENCE),
			saved: new Set<string>(),
			rescuers: new Set<number>(),
			rescues: [],
			again,
		};
		this.takeovers.set(family.id, takeover);
		carry.watch(site, {
			delivered: (itemId) => fight.delivered?.(itemId),
			saved: (id, carrier) => this.onSaved(takeover, id, carrier),
			defending: atHome ? family.team : undefined,
		});
		stages.setLive(stage, true);
		const rescueAt = toWorld(placement, atHome ? HOME_RESCUE : VAN_DROP);
		family.defending = atHome;
		const brought = atHome ? [bossId(family.id)] : [bossId(family.id), ...takeover.crew];
		brought.forEach((id, index) => {
			stages.enter(stage, id, {
				at: toWorld(placement, { x: fight.start.x + [0, -4, 4][index], z: fight.start.z }),
				facing: atHome ? new Vector3(-1, 0, 0) : new Vector3(0, 0, -1),
				returnTo: start,
				rescueAt,
				returns: false,
			});
		});
		if (atHome) {
			families.sendGuardsAway(family, true);
			const about = {
				team: family.team,
				owner: family.id,
				home: family.home,
				rescueAt: toWorld(placement, HOME_RESCUE),
			};
			stages.postGuards(stage, sheet, about, (index) => crewId(family.id, GUARD_SLOTS[index]));
		}
		fight.begin();
		this.publish(takeover);
	}

	private choreFor(boss: Body): Chore | undefined {
		const takeover = this.takeovers.get(boss.setup.owner);
		if (takeover === undefined) return undefined;
		const { fight, scene } = takeover;
		const here = scene.spotOf(boss);
		const chore = fight.choreFor?.(boss, here);
		if (chore !== undefined) return chore;
		if (fight.atHome || distance(here, VAN_DROP) > LEAVE_REACH) return undefined;
		return { key: "leave", label: "Pull out", seconds: LEAVE_SECONDS, done: () => this.finish(takeover, false) };
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { fighters, stages } = this.on;
		const now = Workspace.GetServerTimeNow();
		for (const [, takeover] of this.takeovers) {
			const { stage, family, endsAt, fight, scene, startedAt } = takeover;
			if (fighters.get(bossId(family.id)) === undefined) continue;
			scene.moveAll();
			// Holding out until the very end counts, even if the ledger gets there in the same moment.
			if (now >= endsAt) this.finish(takeover, fight.atHome);
			else if (stages.standing(stage, family.team) === 0) this.finish(takeover, false);
			else {
				fight.step?.(now - startedAt);
				const lost = fight.lost?.();
				if (lost !== undefined) {
					scene.tell(lost);
					this.finish(takeover, false);
				} else if (fight.isWon()) this.finish(takeover, true);
				else this.describe(takeover);
			}
		}
	}

	private onSaved(takeover: Takeover, id: string, carrier: string): void {
		const { families } = this.on;
		takeover.saved.add(id);
		const recruit = families.recruitOf(takeover.family, carrier);
		if (recruit !== undefined) takeover.rescuers.add(recruit.id);
		const saved = families.recruitOf(takeover.family, id);
		if (saved !== undefined) takeover.rescues.push({ by: recruit?.id ?? 0, who: saved.id });
	}

	private describe({ family, fight, scene }: Takeover): void {
		const down = scene.boss()?.fighter.downSince !== undefined;
		const goal = fight.goal();
		showTask(family.player, down ? "You're down. Hold on" : fight.task(), {
			at: scene.world(goal.at),
			label: goal.label,
		});
	}

	private publish(takeover: Takeover): void {
		const { family, area, stage, endsAt, fight } = takeover;
		const { player } = family;
		player.SetAttribute(PlayerAttribute.RaidRival, AREA_INFO[area].title);
		player.SetAttribute(PlayerAttribute.RaidSite, stage.site);
		player.SetAttribute(PlayerAttribute.RaidEndsAt, endsAt);
		player.SetAttribute(PlayerAttribute.RaidPhase, "raid");
		this.describe(takeover);
		player.SetAttribute(PlayerAttribute.RaidRole, fight.atHome ? "last stand" : "takeover");
	}

	// ── The end ────────────────────────────────────────────────────────────

	private finish(takeover: Takeover, won: boolean): void {
		const { family, area, stage, lineup, fight, again } = takeover;
		const { families, stages, fighters, remotes } = this.on;
		if (!this.takeovers.delete(family.id)) return;
		const hurt = new Array<{ id: number; misses: number }>();
		const heavy = new Array<Heavy>();
		takeover.crew.forEach((body, index) => {
			const id = lineup.crew[index];
			if (takeover.saved.has(body)) hurt.push({ id, misses: 1 });
			else if (fighters.get(body)?.fighter.downSince !== undefined) {
				hurt.push({ id, misses: 2 });
				if (won && !again && !fight.atHome) heavy.push({ id, doing: fighters.get(body)!.doing });
			}
		});
		const proofs = fight.atHome ? [] : families.proofsOf(family);
		const people = [bossId(family.id), ...takeover.crew];
		const fired = fighters.firedBy(people);
		// At home, rounds come out of what was set aside there.
		if (!again && fight.atHome && fired !== undefined) spendRounds(family.state, "home", fired.gun, fired.rounds);
		const practiced = families.practiceOf(family);
		stages.close(stage, [family]);
		if (fight.atHome) families.sendGuardsAway(family, false);
		family.activity = undefined;
		if (again) {
			families.syncCrew(family);
			families.publish(family);
			this.tell(family, won ? "Just like the first time" : "Good thing it was only for fun");
			return;
		}
		note(
			family,
			`${won ? "Won" : "Lost"} showdown, ${area}`,
			math.floor(Workspace.GetServerTimeNow() - takeover.startedAt),
		);
		if (won) family.state.areas[area] = true;
		const { title, gain } = AREA_INFO[area];
		const { reopened } = CHAPTERS[area];
		const report = applyOutcome(
			family.state,
			{
				id: takeover.id,
				title: won ? `${title} is yours` : title,
				progress: won ? "takeover" : "none",
				attempt: true,
				lineup,
				minutes: 0,
				pay: { cash: 0, crates: 0 },
				hurt,
				heavy,
				proofs,
				place: `the fight for ${title}`,
				rescuers: [...takeover.rescuers],
				rescues: takeover.rescues,
				practiced,
				fired: fight.atHome ? undefined : fired,
				now: Workspace.GetServerTimeNow(),
			},
			this.rng,
		);
		if (won) report?.lines.unshift({ text: reopened, good: true }, { text: `You gain: ${gain}`, good: true });
		families.showDistrict(family);
		families.syncCrew(family);
		families.updateStats(family);
		families.publish(family);
		family.save.saveNow();
		if (report !== undefined && !family.gone) {
			const lead = leadAfter(family.state, area);
			remotes.get(RemoteName.Report)!.FireClient(family.player, { ...report, next: lead });
		}
		if (won && area === "viaduct crossing") this.onDistrictWon(family);
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.on.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
