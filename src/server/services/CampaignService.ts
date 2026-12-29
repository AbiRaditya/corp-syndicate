/**
 * Taking the district one area at a time, on a private copy of it. Every area
 * can be won alone, tried again for free, and once won is never lost.
 */

import { CarryService } from "server/services/CarryService";
import { bossId, crewId, CrewService } from "server/services/CrewService";
import { Family, FamilyService, GUARD_SLOTS } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { Stage, StageService } from "server/services/StageService";
import { arrange, buildBlock, buildDistrict } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import { SHUTTER_SECONDS } from "shared/config/balance";
import { ORIGINAL_PLAN } from "shared/defense/plan";
import { DefenseSheet, sheetOf } from "shared/defense/sheet";
import { openAreas } from "shared/family/familyRules";
import { Rescue } from "shared/family/home/settle";
import { spendRounds } from "shared/family/gear";
import { applyOutcome, Lineup, lineupOf } from "shared/family/operations";
import { RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { PlayerAttribute } from "shared/tags";
import {
	AREA_INFO,
	BOOTH,
	CASE_SPOTS,
	CONVOY_COMPANY,
	CONVOY_FEAR,
	CONVOY_SPEED,
	convoyAt,
	GARAGE_LOCK,
	GATE_LOCK,
	KEYS_SPOT,
	LAST_STAND_SECONDS,
	LEDGER_SPOT,
	SECOND_WAVE_AT,
	SERVICE_GATE,
	Target,
} from "shared/world/campaign";
import { HOME, HOME_RESCUE, Spot, VAN_DROP } from "shared/world/districtLayout";
import { arenaSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");

/** Far longer than any of these should take. */
const PATIENCE = 8 * 60;
const REACH = 6;
const KEYS_SECONDS = 1.5;
const LEAVE_SECONDS = 2;
const JACKET = Color3.fromRGB(92, 74, 58);
const CONVOY_HEIGHT = 4;

interface Takeover {
	readonly id: string;
	readonly family: Family;
	readonly area: Target;
	readonly stage: Stage;
	readonly lineup: Lineup;
	/** This side's crew, by body. */
	readonly crew: ReadonlyArray<string>;
	readonly startedAt: number;
	readonly endsAt: number;
	readonly saved: Set<string>;
	readonly rescuers: Set<number>;
	readonly rescues: Array<Rescue>;
	/** The gate or shutter still in the way. */
	gate: Instance | undefined;
	hasKeys: boolean;
	convoy: Part | undefined;
	travelled: number;
	steppedAt: number;
	delivered: number;
	ledger: number | undefined;
	raiders: Array<string>;
	secondWave: boolean;
}

export class CampaignService {
	private readonly takeovers = new Map<number, Takeover>();
	private readonly rng = new Rng(os.time() + 3);
	/** Told when a family has just won its whole district. */
	public onDistrictWon: (family: Family) => void = () => {};

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly crew: CrewService,
		private readonly families: FamilyService,
		private readonly stages: StageService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	/** Returns why not, or undefined when it has begun. */
	public start(family: Family, area: Target): string | undefined {
		if (family.activity !== undefined) return "You're busy";
		if (!openAreas(family.state).includes(area)) return "You can't take that one yet";
		family.activity = "takeover";
		family.state.works.extra = undefined;
		this.families.publish(family);
		task.spawn(() => this.begin(family, area));
		return undefined;
	}

	/** The Boss has disconnected. */
	public bossLeft(family: Family): void {
		const takeover = this.takeovers.get(family.id);
		if (takeover !== undefined) this.finish(takeover, false);
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	private begin(family: Family, area: Target): void {
		const site = arenaSite(family.home);
		const placement = SITES[site];
		const info = AREA_INFO[area];
		const lastStand = area === "viaduct crossing";
		const sheet = sheetOf(family.id, family.state);
		const plan = lastStand ? sheet.plan : ORIGINAL_PLAN;
		const start = toWorld(placement, info.start);
		let gate: Instance | undefined;
		const stage = this.stages.open(
			site,
			family,
			() => {
				const district = buildDistrict(placement, `Arena${family.home + 1}`, family.home);
				district.nameSign.Text = info.title;
				arrange(district, { built: family.state.built, floors: family.state.seatsBought, plan });
				if (area === "garage row") {
					buildBlock(BOOTH, placement, district.folder);
					gate = district.shutters;
				} else if (area === "market square") gate = buildBlock(SERVICE_GATE, placement, district.folder);
				district.folder.Parent = Workspace;
				return district.folder;
			},
			start,
		);
		if (!lastStand) this.families.muster(family, start);
		const now = Workspace.GetServerTimeNow();
		const guards = lastStand ? sheet.guards.map((_, index) => crewId(family.id, GUARD_SLOTS[index])) : [];
		const takeover: Takeover = {
			id: `takeover:${HttpService.GenerateGUID(false)}`,
			family,
			area,
			stage,
			lineup: lineupOf(family.state, lastStand ? "guard" : "field"),
			crew: lastStand ? guards : this.families.fieldCrew(family),
			startedAt: now,
			endsAt: now + (lastStand ? LAST_STAND_SECONDS : PATIENCE),
			saved: new Set<string>(),
			rescuers: new Set<number>(),
			rescues: [],
			gate,
			hasKeys: false,
			convoy: undefined,
			travelled: 0,
			steppedAt: now,
			delivered: 0,
			ledger: undefined,
			raiders: [],
			secondWave: false,
		};
		// They may have disconnected while the block was being built.
		if (family.gone) {
			this.stages.close(stage, []);
			return;
		}
		this.takeovers.set(family.id, takeover);
		this.carry.watch(site, {
			delivered: () => (takeover.delivered += 1),
			saved: (id, carrier) => this.onSaved(takeover, id, carrier),
			defending: lastStand ? family.team : undefined,
		});
		this.stages.setLive(stage, true);
		const rescueAt = toWorld(placement, lastStand ? HOME_RESCUE : VAN_DROP);
		family.defending = lastStand;
		const brought = lastStand ? [bossId(family.id)] : [bossId(family.id), ...takeover.crew];
		brought.forEach((id, index) => {
			this.stages.enter(stage, id, {
				at: toWorld(placement, { x: info.start.x + [0, -4, 4][index], z: info.start.z }),
				facing: lastStand ? new Vector3(-1, 0, 0) : new Vector3(0, 0, -1),
				returnTo: start,
				rescueAt,
				returns: false,
			});
		});
		if (area === "freight yard") this.layCases(takeover);
		if (area === "market square") takeover.convoy = this.buildConvoy(takeover);
		if (lastStand) this.setTheStand(takeover, sheet);
		else info.sentries.forEach((_, index) => this.hireRival(takeover, index));
		this.publish(takeover);
	}

	private hireRival(takeover: Takeover, index: number): void {
		const { stage, area, family } = takeover;
		const placement = SITES[stage.site];
		const { name, weapon, at, to } = AREA_INFO[area].sentries[index];
		const post = { ...toWorld(placement, at), floor: 0 };
		const id = `area:${family.id}:${index}`;
		takeover.raiders.push(id);
		this.stages.hire(
			stage,
			{
				id,
				name,
				team: "local crew",
				home: family.home,
				owner: 0,
				slot: (index % 2) + 1,
				weapon,
				jacket: JACKET,
				at: post,
				post,
				patrolTo: to !== undefined ? toWorld(placement, to) : undefined,
			},
			{ rescueAt: toWorld(placement, VAN_DROP), defending: area !== "viaduct crossing" },
		);
	}

	private layCases({ stage, family }: Takeover): void {
		const placement = SITES[stage.site];
		const truck = toWorld(placement, VAN_DROP);
		for (const spot of CASE_SPOTS) {
			const pile = { place: "warehouse", kind: "crate", amount: 1 } as const;
			this.carry.put(stage.site, pile, toWorld(placement, spot), truck, "the case");
		}
		this.carry.allow(stage.site, family.team);
	}

	private buildConvoy({ stage }: Takeover): Part {
		const van = new Instance("Part");
		van.Name = "ClinicVan";
		van.Anchored = true;
		// It never stops for anyone, so it must not be able to pin them.
		van.CanCollide = false;
		van.Size = new Vector3(8, CONVOY_HEIGHT * 2, 16);
		van.Color = Color3.fromRGB(228, 232, 226);
		van.Material = Enum.Material.SmoothPlastic;
		const stripe = new Instance("Part");
		stripe.Name = "ClinicVanStripe";
		stripe.Anchored = false;
		stripe.CanCollide = false;
		stripe.Massless = true;
		stripe.Size = new Vector3(8.2, 1.2, 16.2);
		stripe.Color = Color3.fromRGB(70, 170, 160);
		stripe.Material = Enum.Material.Neon;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = van;
		weld.Part1 = stripe;
		weld.Parent = van;
		stripe.Parent = van;
		this.placeConvoy(van, stage.site, 0);
		van.Parent = stage.place;
		return van;
	}

	private placeConvoy(van: Part, site: number, travelled: number): void {
		const { at, ahead } = convoyAt(travelled);
		const spot = toWorld(SITES[site], at);
		const position = new Vector3(spot.x, CONVOY_HEIGHT, spot.z);
		van.CFrame = CFrame.lookAt(position, position.add(new Vector3(ahead.x, 0, ahead.z)));
	}

	/** The Boss and their guards, on the plan they built, against two pairs. */
	private setTheStand(takeover: Takeover, sheet: DefenseSheet): void {
		const { stage, family } = takeover;
		const placement = SITES[stage.site];
		this.families.sendGuardsAway(family, true);
		const about = {
			team: family.team,
			owner: family.id,
			home: family.home,
			rescueAt: toWorld(placement, HOME_RESCUE),
		};
		this.stages.postGuards(stage, sheet, about, (index) => crewId(family.id, GUARD_SLOTS[index]));
		const pile = { place: "safe", kind: "cash", amount: 1 } as const;
		const van = toWorld(placement, VAN_DROP);
		takeover.ledger = this.carry.put(stage.site, pile, toWorld(placement, LEDGER_SPOT), van, "the ledger");
		this.carry.allow(stage.site, "local crew");
		this.hireRival(takeover, 0);
		this.hireRival(takeover, 1);
	}

	// ── What a Boss can do ─────────────────────────────────────────────────

	private choreFor(boss: Body): Chore | undefined {
		const takeover = this.takeovers.get(boss.setup.owner);
		if (takeover === undefined) return undefined;
		const { area, stage } = takeover;
		const here = this.fighters.pointOf(boss);
		const near = (spot: Spot) => distance(here, toWorld(SITES[stage.site], spot)) <= REACH;
		const seconds = SHUTTER_SECONDS;
		if (area === "garage row" && !takeover.hasKeys && near(KEYS_SPOT)) {
			return {
				key: "keys",
				label: "Take the keys",
				seconds: KEYS_SECONDS,
				done: () => (takeover.hasKeys = true),
			};
		}
		if (area === "garage row" && takeover.hasKeys && near(GARAGE_LOCK)) {
			return { key: "garage", label: "Open the garage", seconds, done: () => this.finish(takeover, true) };
		}
		if (area === "market square" && takeover.gate !== undefined && near(GATE_LOCK)) {
			return { key: "gate", label: "Open the gate", seconds, done: () => this.openGate(takeover) };
		}
		if (area !== "viaduct crossing" && near(VAN_DROP)) {
			return {
				key: "leave",
				label: "Pull out",
				seconds: LEAVE_SECONDS,
				done: () => this.finish(takeover, false),
			};
		}
		return undefined;
	}

	private openGate(takeover: Takeover): void {
		takeover.gate?.Destroy();
		takeover.gate = undefined;
	}

	/** A Fixer beside the gate gets to work without being asked. */
	private helpWithGate(takeover: Takeover): void {
		if (takeover.area !== "market square" || takeover.gate === undefined) return;
		const lock = toWorld(SITES[takeover.stage.site], GATE_LOCK);
		for (const id of takeover.crew) {
			const body = this.fighters.get(id);
			if (body === undefined || body.stats.shutterSeconds >= SHUTTER_SECONDS) continue;
			if (body.fighter.downSince !== undefined || distance(this.fighters.pointOf(body), lock) > REACH) continue;
			this.openGate(takeover);
			this.tell(takeover.family, `${body.setup.name} got the gate open`);
			return;
		}
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const now = Workspace.GetServerTimeNow();
		for (const [, takeover] of this.takeovers) {
			const { area, stage, family, endsAt } = takeover;
			const lastStand = area === "viaduct crossing";
			if (this.fighters.get(bossId(family.id)) === undefined) continue;
			if (this.stages.standing(stage, family.team) === 0) this.finish(takeover, false);
			else if (lastStand && takeover.delivered > 0) this.finish(takeover, false);
			else if (area === "freight yard" && takeover.delivered >= CASE_SPOTS.size()) this.finish(takeover, true);
			else if (now >= endsAt) this.finish(takeover, lastStand);
			else {
				if (lastStand) this.directRaiders(takeover, now);
				this.helpWithGate(takeover);
				if (this.driveConvoy(takeover, now)) this.finish(takeover, true);
				else this.describe(takeover);
			}
		}
	}

	/** One goes for the ledger, and whoever is not carrying it stays close to whoever is. */
	private directRaiders(takeover: Takeover, now: number): void {
		if (!takeover.secondWave && now - takeover.startedAt >= SECOND_WAVE_AT) {
			takeover.secondWave = true;
			this.hireRival(takeover, 2);
			this.hireRival(takeover, 3);
			this.tell(takeover.family, "Two more, coming through the service lane!");
		}
		const ledger = takeover.ledger !== undefined ? this.carry.board.get(takeover.ledger) : undefined;
		if (ledger === undefined || ledger.state === "delivered") return;
		for (const id of takeover.raiders) {
			if (ledger.carrier === undefined || ledger.carrier === id) this.crew.fetch(id, ledger.id, ledger.position);
			else {
				const carrier = this.fighters.get(ledger.carrier);
				if (carrier !== undefined) this.crew.goHold(id, this.fighters.pointOf(carrier));
			}
		}
	}

	/** The van rolls while somebody walks with it and nobody threatens it. Returns true when it has arrived. */
	private driveConvoy(takeover: Takeover, now: number): boolean {
		const { convoy, stage, family } = takeover;
		const passed = now - takeover.steppedAt;
		takeover.steppedAt = now;
		if (convoy === undefined || takeover.gate !== undefined) return false;
		const at = { x: convoy.Position.X, z: convoy.Position.Z };
		let company = false;
		let threat = false;
		for (const id of stage.people) {
			const body = this.fighters.get(id);
			if (body === undefined || body.fighter.downSince !== undefined || body.fighter.sittingOut) continue;
			const gap = distance(this.fighters.pointOf(body), at);
			if (body.setup.team === family.team) company = company || gap <= CONVOY_COMPANY;
			else threat = threat || gap <= CONVOY_FEAR;
		}
		if (!company || threat) return false;
		takeover.travelled += CONVOY_SPEED * passed;
		this.placeConvoy(convoy, stage.site, takeover.travelled);
		return convoyAt(takeover.travelled).arrived;
	}

	private onSaved(takeover: Takeover, id: string, carrier: string): void {
		takeover.saved.add(id);
		const recruit = this.families.recruitOf(takeover.family, carrier);
		if (recruit !== undefined) takeover.rescuers.add(recruit.id);
		const saved = this.families.recruitOf(takeover.family, id);
		if (saved !== undefined) takeover.rescues.push({ by: recruit?.id ?? 0, who: saved.id });
	}

	private describe(takeover: Takeover): void {
		const { area, family } = takeover;
		const { steps } = AREA_INFO[area];
		let step = 0;
		if (area === "garage row" && takeover.hasKeys) step = 1;
		else if (area === "market square" && takeover.gate === undefined) step = 1;
		else if (area === "freight yard" && takeover.delivered > 0) step = 1;
		const boss = this.fighters.get(bossId(family.id));
		const text = boss?.fighter.downSince !== undefined ? "You're down. Hold on" : steps[step];
		if (family.player.GetAttribute(PlayerAttribute.Task) !== text) {
			family.player.SetAttribute(PlayerAttribute.Task, text);
			const goal = this.goalOf(takeover);
			family.player.SetAttribute(PlayerAttribute.CarX, goal.x);
			family.player.SetAttribute(PlayerAttribute.CarZ, goal.z);
		}
	}

	/** Where the marker on screen points. */
	private goalOf(takeover: Takeover): Spot {
		const placement = SITES[takeover.stage.site];
		if (takeover.area === "garage row") return toWorld(placement, takeover.hasKeys ? GARAGE_LOCK : KEYS_SPOT);
		if (takeover.area === "viaduct crossing") return toWorld(placement, HOME);
		if (takeover.area === "freight yard") return toWorld(placement, VAN_DROP);
		if (takeover.gate !== undefined) return toWorld(placement, GATE_LOCK);
		return toWorld(placement, convoyAt(math.huge).at);
	}

	private publish(takeover: Takeover): void {
		const { player } = takeover.family;
		player.SetAttribute(PlayerAttribute.RaidRival, AREA_INFO[takeover.area].title);
		player.SetAttribute(PlayerAttribute.RaidSite, takeover.stage.site);
		player.SetAttribute(PlayerAttribute.RaidEndsAt, takeover.endsAt);
		player.SetAttribute(PlayerAttribute.RaidPhase, "raid");
		this.describe(takeover);
		player.SetAttribute(PlayerAttribute.RaidRole, takeover.area === "viaduct crossing" ? "last stand" : "takeover");
	}

	// ── The end ────────────────────────────────────────────────────────────

	private finish(takeover: Takeover, won: boolean): void {
		const { family, area, stage, lineup } = takeover;
		if (!this.takeovers.delete(family.id)) return;
		const hurt = new Array<{ id: number; misses: number }>();
		takeover.crew.forEach((body, index) => {
			const id = lineup.crew[index];
			if (takeover.saved.has(body)) hurt.push({ id, misses: 1 });
			else if (this.fighters.get(body)?.fighter.downSince !== undefined) hurt.push({ id, misses: 2 });
		});
		const lastStand = area === "viaduct crossing";
		const people = [bossId(family.id), ...takeover.crew];
		const fired = this.fighters.firedBy(people);
		// At home, rounds come out of what was set aside there.
		if (lastStand && fired !== undefined) spendRounds(family.state, "home", fired.gun, fired.rounds);
		this.stages.close(stage, [family]);
		if (area === "viaduct crossing") this.families.sendGuardsAway(family, false);
		family.activity = undefined;
		if (won) family.state.areas[area] = true;
		const { title, gain } = AREA_INFO[area];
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
				rescuers: [...takeover.rescuers],
				rescues: takeover.rescues,
				practiced: this.families.practiceOf(family),
				fired: lastStand ? undefined : fired,
				now: Workspace.GetServerTimeNow(),
			},
			this.rng,
		);
		if (won) report?.lines.unshift({ text: `You gain: ${gain}`, good: true });
		this.families.showDistrict(family);
		this.families.syncCrew(family);
		this.families.updateStats(family);
		this.families.publish(family);
		family.save.saveNow();
		if (report !== undefined && !family.gone) {
			this.remotes.get(RemoteName.Report)!.FireClient(family.player, report);
		}
		if (won && area === "viaduct crossing") this.onDistrictWon(family);
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}
}
