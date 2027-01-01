/**
 * Raids, from scouting to settlement. Every raid is fought on a private copy of
 * the district made from the owner's saved plan, so it runs the same whether
 * the owner joins in, stays away or is asleep. Raids on the NPC block and
 * practice on one's own plan use the same fight with nothing at stake.
 */

import { GUNS } from "shared/combat/weapons";
import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { bossId, crewId, CrewService } from "server/services/CrewService";
import { Family, FamilyService, FIELD_SLOTS, GUARD_SLOTS, streamTo } from "server/services/FamilyService";
import { FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { note } from "server/services/InsightService";
import {
	enlist,
	listed,
	lockDistrict,
	lockedFor,
	peek,
	readRaid,
	recordRaid,
	sendRaid,
	unlockDistrict,
} from "server/services/SaveService";
import { Stage, StageService } from "server/services/StageService";
import { PropService } from "server/props/PropService";
import { STREET_THINGS, streetClear } from "shared/raid/streetThings";
import { arrange, buildDistrict, lightBay } from "server/world/WorldBuilder";
import { distance, Point } from "shared/carry/carryRules";
import { HabitId } from "shared/crew/tasks";
import { ALARMS, crateSpots, postOf } from "shared/defense/layout";
import { DefensePlan, ORIGINAL_PLAN } from "shared/defense/plan";
import { cardFor, DefenseSheet, PostedGuard, RivalCard, sheetOf, strengthOf } from "shared/defense/sheet";
import { NPC_BAG, RAID_PREPARE_SECONDS, RAID_SECONDS } from "shared/config/balance";
import { FamilyState, PendingRaid } from "shared/family/familyTypes";
import { areasHeld, findRecruit, holdsDistrict, isHealthy } from "shared/family/familyRules";
import { TEST_ROUND } from "shared/family/testRound";
import { applyOutcome, claimReceipt } from "shared/family/operations";
import { Fate, RaidSide, RescueBoard } from "shared/raid/casualties";
import { attackStrength, collectionFor, CrewSize, Quote, quoteFor, valueOf } from "shared/raid/raidEconomy";
import {
	addUp,
	Contender,
	hasRevenge,
	LootPile,
	matchRivals,
	raidBlocked,
	RaidClock,
	rememberRaid,
	startClock,
	tickClock,
} from "shared/raid/raidRules";
import { practiceText } from "shared/raid/raidText";
import { keepsakeFor, LogLine, Participant, RaidOutcome, Recovery, settleRaid } from "shared/raid/settlement";
import { RaidBoard, RemoteName } from "shared/remotes";
import { Rng } from "shared/rng";
import { FighterAttribute, PlayerAttribute } from "shared/tags";
import { wayOut } from "shared/world/campaign";
import { ATTACK_START, HOME, HOME_RESCUE, LANE_START, VAN_DROP } from "shared/world/districtLayout";
import { arenaSite, SITES } from "shared/world/sites";
import { toLocal, toWorld } from "shared/world/worldMap";

const HttpService = game.GetService("HttpService");
const Workspace = game.GetService("Workspace");

/** No player has this id. Studio gives its test players negative ones. */
const NPC_BLOCK = 0;
const NPC_SHEET: DefenseSheet = {
	id: NPC_BLOCK,
	name: "The Harbor block",
	plan: ORIGINAL_PLAN,
	built: { garage: true },
	floors: 0,
	guards: [],
	piles: [
		{ place: "safe", kind: "cash", amount: NPC_BAG },
		{ place: "warehouse", kind: "crate", amount: 1 },
	],
	haul: { cash: NPC_BAG, crates: 1, jewelry: 0 },
	strength: 30,
};
const NPC_JACKET = Color3.fromRGB(38, 92, 92);
/** Room for the last delivery to be counted before an unfinished raid is given up on. */
const SETTLE_GRACE = 60;
const LOCK_SECONDS = RAID_PREPARE_SECONDS + RAID_SECONDS + SETTLE_GRACE;
const ASK_AGAIN_SECONDS = 10;
/** How many absent families to look at for one scouting trip, and how long that stays fresh. */
const LOOK_AT = 8;
const SCOUT_SECONDS = 45;
const ALARM_REST = 12;

type Mode = "real" | "npc" | "practice";

interface Raid {
	/** Names the result, so it is written once and applied once. */
	readonly id: string;
	readonly mode: Mode;
	readonly attacker: Family;
	/** The owner, when they are on this server. */
	readonly defender: Family | undefined;
	readonly offline: boolean;
	readonly revenge: boolean;
	readonly sheet: DefenseSheet;
	readonly quote: Quote;
	/** The recruits who came along, by body and by id. */
	readonly crew: ReadonlyArray<{ readonly body: string; readonly id: number }>;
	readonly guards: ReadonlyArray<{ readonly body: string; readonly posted: PostedGuard | undefined }>;
	readonly stage: Stage;
	readonly clock: RaidClock;
	readonly rescues: RescueBoard;
	readonly delivered: Array<LootPile>;
	readonly recovered: Array<Recovery>;
	readonly rescuers: Set<string>;
	/** Who carried whom, by body. */
	readonly savedBy: Map<string, string>;
	readonly log: Array<LogLine>;
	/** Dock watch has given its one signal. */
	dockSeen: boolean;
	/** Which way each carrier last went. */
	readonly ways: Map<string, string>;
	entry: "street" | "lane";
	/** The owner has come to fight. */
	present: boolean;
	fightFrom: number;
	alarmAt: number;
	leaving: boolean;
}

interface Scouted {
	readonly at: number;
	readonly away: ReadonlyArray<readonly [number, FamilyState]>;
}

export class RaidService {
	private readonly raids = new Map<string, Raid>();
	private readonly rng = new Rng(os.time() + 1);
	/** Families whose result is being written down. */
	private readonly settling = new Set<Family>();
	private readonly scouted = new Map<number, Scouted>();

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly crew: CrewService,
		private readonly families: FamilyService,
		private readonly stages: StageService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
		combat: CombatService,
		private readonly props: PropService,
	) {
		hands.offer((body) => this.driveOff(body.setup.id));
		combat.onDown = (body) => this.onDown(body.setup.id);
	}

	// ── Scouting ───────────────────────────────────────────────────────────

	/** Yields while looking for families who are away. */
	public scout(family: Family): RaidBoard {
		const now = Workspace.GetServerTimeNow();
		const me = this.contender(family);
		const mine = strengthOf(family.state);
		const cards = new Array<RivalCard>();
		const add = (state: FamilyState, them: Contender) => {
			const sheet = sheetOf(them.id, state);
			const blocked = raidBlocked(me, them, now);
			cards.push(
				cardFor(sheet, { npc: false, offline: them.offline, revenge: hasRevenge(me, them, now), blocked }),
			);
		};
		if (holdsDistrict(family.state)) {
			for (const other of this.families.all()) {
				if (other !== family && !other.gone) add(other.state, this.contender(other));
			}
			for (const [id, state] of this.lookAway(family, mine)) {
				if (this.families.get(id) === undefined) add(state, this.awayContender(id, state));
			}
		}
		const open = matchRivals(
			mine,
			cards.filter((card) => card.blocked === undefined),
			TEST_ROUND,
			family.treasury.spendable().cash,
		);
		const rest = cards.filter((card) => card.blocked !== undefined);
		if (open.size() === 0) {
			const blocked = me.areas < 5 || me.busy ? raidBlocked(me, { ...me, id: NPC_BLOCK }, now) : undefined;
			// Its guard is nobody's recruit, so the sheet has none.
			open.push({ ...cardFor(NPC_SHEET, { npc: true, offline: false, revenge: false, blocked }), guards: 1 });
		}
		return { cards: [...open, ...rest] };
	}

	private lookAway(family: Family, strength: number): ReadonlyArray<readonly [number, FamilyState]> {
		const known = this.scouted.get(family.id);
		if (known !== undefined && os.clock() - known.at < SCOUT_SECONDS) return known.away;
		const away = new Array<readonly [number, FamilyState]>();
		const ids = listed(strength).filter((id) => id !== family.id && this.families.get(id) === undefined);
		for (const id of ids.filter((_, index) => index < LOOK_AT)) {
			const state = peek(id);
			if (state !== undefined && state !== "online") away.push([id, state]);
		}
		this.scouted.set(family.id, { at: os.clock(), away });
		return away;
	}

	private contender(family: Family): Contender {
		const settled = this.fighters.get(bossId(family.id)) !== undefined;
		return {
			id: family.id,
			record: family.record,
			areas: areasHeld(family.state),
			busy: !settled || family.gone || family.activity !== undefined,
			offline: false,
			empty: valueOf(sheetOf(family.id, family.state).haul) === 0,
			ties: family.state.social,
		};
	}

	private awayContender(id: number, state: FamilyState): Contender {
		return {
			id,
			record: state.raid,
			areas: areasHeld(state),
			busy: state.pendingRaid !== undefined || state.pendingRescue !== undefined,
			offline: true,
			empty: valueOf(sheetOf(id, state).haul) === 0,
			ties: state.social,
		};
	}

	// ── Starting ───────────────────────────────────────────────────────────

	/** Yields. Returns why not, or undefined when the raid is on. */
	public start(attacker: Family, targetId: number, crew: ReadonlyArray<number>, seal: string): string | undefined {
		if (attacker.activity !== undefined) return "You're busy";
		const lineup = this.chooseCrew(attacker, crew);
		if (lineup === undefined) return "Pick up to two healthy people from your field crew";
		if (targetId === NPC_BLOCK) return this.startNpc(attacker, lineup);

		const defender = this.families.get(targetId);
		const me = this.contender(attacker);
		attacker.activity = "raid";
		const refuse = (why: string): string => {
			attacker.activity = undefined;
			return why;
		};
		const offline = defender === undefined;
		if (offline && !lockDistrict(targetId, LOCK_SECONDS)) return refuse("Someone else got there first");
		const giveUp = (why: string): string => {
			if (offline) unlockDistrict(targetId);
			return refuse(why);
		};
		// Read again now that nobody else can touch them.
		const state = defender?.state ?? peek(targetId);
		if (state === undefined) return giveUp("They can't be found any more");
		if (state === "online") return giveUp("They just came home");
		if (attacker.gone) return giveUp("");
		const them = defender !== undefined ? this.contender(defender) : this.awayContender(targetId, state);
		const now = Workspace.GetServerTimeNow();
		const blocked = raidBlocked(me, them, now);
		if (blocked !== undefined) return giveUp(blocked);

		const sheet = sheetOf(targetId, state);
		const revenge = hasRevenge(me, them, now);
		const card = cardFor(sheet, { npc: false, offline, revenge });
		if (card.seal !== seal) {
			this.scouted.delete(attacker.id);
			return giveUp("Something changed over there. Look again before you commit");
		}
		const quote = quoteFor(sheet.haul, lineup.size() as CrewSize);
		if (!attacker.treasury.spend({ cash: quote.total, crates: 0 })) {
			return giveUp(`You need $${quote.total} to outfit this raid`);
		}
		if (defender !== undefined) {
			defender.activity = "raid";
			defender.treasury.setAside({ cash: sheet.haul.cash, crates: sheet.haul.crates });
		}
		if (revenge) delete attacker.record.revengeOn[tostring(targetId)];
		const id = `raid:${HttpService.GenerateGUID(false)}`;
		const settledBy = now + LOCK_SECONDS;
		attacker.state.pendingRaid = { id, role: "attacker", fee: quote.total, rivalId: targetId, settledBy };
		attacker.save.saveNow();
		if (defender !== undefined) {
			defender.state.pendingRaid = { id, role: "defender", fee: 0, rivalId: attacker.id, settledBy };
			defender.save.saveNow();
		}
		this.begin({ id, mode: "real", attacker, defender, offline, revenge, sheet, quote, lineup });
		return undefined;
	}

	private startNpc(attacker: Family, lineup: ReadonlyArray<number>): string | undefined {
		if (!holdsDistrict(attacker.state))
			return `You hold ${areasHeld(attacker.state)} of 5 areas. Take them all first`;
		attacker.activity = "raid";
		this.begin(this.free("npc", attacker, NPC_SHEET, lineup));
		return undefined;
	}

	/** Attack one's own plan, or a friend's, with copies of everything. */
	public practice(family: Family, plan: DefensePlan, owner: Family = family): string | undefined {
		if (family.activity !== undefined) return "You're busy";
		family.activity = "practice";
		if (owner === family) family.state.practicedHome = true;
		const crew = this.families.fieldRecruits(family).map((each) => each.id);
		const sheet = sheetOf(owner.id, owner.state, plan);
		const piles = sheet.piles.size() > 0 ? sheet.piles : NPC_SHEET.piles;
		this.begin(this.free("practice", family, { ...sheet, piles, haul: addUp(piles) }, crew));
		return undefined;
	}

	private free(mode: Mode, attacker: Family, sheet: DefenseSheet, lineup: ReadonlyArray<number>) {
		return {
			id: `${mode}:${HttpService.GenerateGUID(false)}`,
			mode,
			attacker,
			defender: undefined,
			offline: false,
			revenge: false,
			sheet,
			quote: { maximum: valueOf(sheet.haul), vehicle: 0, slots: [], total: 0, bestGain: valueOf(sheet.haul) },
			lineup,
		};
	}

	/** Up to two different, healthy people who are down for the field. */
	private chooseCrew(family: Family, wanted: ReadonlyArray<number>): ReadonlyArray<number> | undefined {
		if (wanted.size() > 2 || (wanted.size() === 2 && wanted[0] === wanted[1])) return undefined;
		const able = wanted.every((id) => {
			const recruit = findRecruit(family.state, id);
			return recruit !== undefined && isHealthy(recruit) && recruit.assignment === "field";
		});
		return able ? wanted : undefined;
	}

	private begin(
		about: Pick<Raid, "id" | "mode" | "attacker" | "defender" | "offline" | "revenge" | "sheet" | "quote"> & {
			readonly lineup: ReadonlyArray<number>;
		},
	): void {
		const { attacker, defender, sheet, mode } = about;
		const site = arenaSite(attacker.home);
		const arrival = toWorld(SITES[site], ATTACK_START);
		this.families.publish(attacker);
		const stage = this.stages.open(
			site,
			attacker,
			() => {
				const district = buildDistrict(SITES[site], `Arena${attacker.home + 1}`, attacker.home);
				district.nameSign.Text = mode === "npc" ? sheet.name : `${sheet.name}'s block`;
				arrange(district, { built: sheet.built, floors: sheet.floors, plan: sheet.plan });
				lightBay(district, sheet.plan.bay);
				district.folder.Parent = Workspace;
				return district.folder;
			},
			arrival,
		);
		this.families.muster(attacker, arrival);
		const crew = about.lineup.map((id) => ({ id, body: this.families.bodyOf(attacker, id)! }));
		const guards =
			mode === "npc"
				? [{ body: `npc:${about.id}`, posted: undefined }]
				: sheet.guards.map((posted, index) => ({
						// Real guards are the family's own, so an owner who joins can command them.
						body:
							mode === "real" ? crewId(sheet.id, GUARD_SLOTS[index]) : `practice:${attacker.id}:${index}`,
						posted,
					}));
		const raid: Raid = {
			...about,
			crew: crew.filter((each) => each.body !== undefined),
			guards,
			stage,
			clock: startClock(Workspace.GetServerTimeNow()),
			rescues: new RescueBoard(),
			delivered: [],
			recovered: [],
			rescuers: new Set<string>(),
			savedBy: new Map<string, string>(),
			log: [],
			dockSeen: false,
			ways: new Map<string, string>(),
			entry: "street",
			present: false,
			fightFrom: 0,
			alarmAt: 0,
			leaving: false,
		};
		this.raids.set(raid.id, raid);
		this.props.open({
			site,
			placement: SITES[site],
			things: STREET_THINGS,
			level: stage.place!,
			clear: streetClear(sheet.plan),
			isOver: () => stage.closed,
		});
		this.carry.stock(site, sheet.piles, sheet.plan);
		this.carry.watch(site, {
			delivered: (_, pile) => this.onDelivered(raid, pile),
			saved: (id, carrier) => this.onSaved(raid, id, carrier),
			defending: this.guardTeam(raid),
			recovered: (pile, id) => this.onRecovered(raid, pile, id),
			fetches: "source",
		});
		if (defender !== undefined) this.families.sendGuardsAway(defender, true);
		this.deployAttackers(raid);
		this.deployGuards(raid);
		this.publish(raid);
		if (defender === undefined) return;
		this.remotes.get(RemoteName.Effect)!.FireClient(defender.player, "alarm", new Vector3());
		this.families.publish(defender);
	}

	private guardTeam(raid: Raid): string {
		return raid.mode === "real" ? `family:${raid.sheet.id}` : "npc";
	}

	private deployAttackers(raid: Raid): void {
		const placement = SITES[raid.stage.site];
		const lane = raid.entry === "lane";
		const start = lane ? LANE_START : ATTACK_START;
		[bossId(raid.attacker.id), ...raid.crew.map((each) => each.body)].forEach((id, index) => {
			this.stages.enter(raid.stage, id, {
				at: toWorld(placement, { x: start.x + [0, -4, 4][index], z: start.z }),
				facing: new Vector3(0, 0, -1),
				returnTo: toWorld(placement, start),
				rescueAt: toWorld(placement, VAN_DROP),
				returns: true,
			});
		});
	}

	private deployGuards(raid: Raid): void {
		const { stage, sheet, mode, attacker } = raid;
		const placement = SITES[stage.site];
		const rescueAt = toWorld(placement, HOME_RESCUE);
		const team = this.guardTeam(raid);
		if (mode !== "npc") {
			const owner = mode === "real" ? sheet.id : 0;
			const about = { team, owner, home: attacker.home, rescueAt };
			this.stages.postGuards(stage, sheet, about, (index) => raid.guards[index].body);
			return;
		}
		const spot = postOf(sheet.plan, "safe");
		const post = { ...toWorld(placement, spot), floor: spot.y };
		this.stages.hire(
			stage,
			{
				id: raid.guards[0].body,
				name: "Harbor guard",
				team,
				home: attacker.home,
				owner: 0,
				slot: GUARD_SLOTS[0],
				weapon: "pistol",
				arms: { gun: "pistol", rounds: GUNS.pistol.carried, policy: "will" },
				jacket: NPC_JACKET,
				at: post,
				post,
			},
			{ rescueAt, defending: true },
		);
	}

	/** While getting ready, the attackers may still pick the other way in. */
	public switchEntry(family: Family): void {
		const raid = this.raidOf(family);
		if (raid?.attacker !== family || raid.clock.phase !== "prepare") return;
		raid.entry = raid.entry === "street" ? "lane" : "street";
		this.deployAttackers(raid);
		this.publish(raid);
	}

	/** The owner answers the alarm. Joining puts their guards' lives at stake, and they have been told so. */
	public defend(family: Family, joins: boolean): void {
		const raid = this.raidOf(family);
		const boss = this.fighters.get(bossId(family.id));
		if (raid?.defender !== family || raid.present || !joins || boss === undefined) return;
		if (raid.clock.phase !== "prepare") {
			this.tell(family, "Too late to join. Your guards have it");
			return;
		}
		raid.present = true;
		family.defending = true;
		const placement = SITES[raid.stage.site];
		const home = toWorld(placement, HOME);
		task.spawn(() => {
			streamTo(family.player, home);
			if (raid.stage.closed || family.gone) return;
			this.stages.enter(raid.stage, bossId(family.id), {
				at: home,
				facing: new Vector3(-1, 0, 0),
				returnTo: home,
				rescueAt: toWorld(placement, HOME_RESCUE),
				returns: true,
			});
			this.publish(raid);
		});
	}

	// ── What others need to know ───────────────────────────────────────────

	/** Weapons are locked once the fighting starts. */
	public canChangeWeapons(family: Family): boolean {
		const raid = this.raidOf(family);
		return raid === undefined || (raid.attacker === family && raid.clock.phase === "prepare");
	}

	/** The crew behind portraits 1 and 2: guards when defending, otherwise those who came along. */
	public commanded(family: Family, portrait: 1 | 2): string {
		const raid = this.raidOf(family);
		const atHome = (raid?.defender === family && raid.present) || (raid === undefined && family.defending);
		const slots = atHome ? GUARD_SLOTS : FIELD_SLOTS;
		return crewId(family.id, slots[portrait - 1]);
	}

	/** The Boss has disconnected. Returns true when something still has to be finished before the family can go. */
	public bossLeft(family: Family): boolean {
		const raid = this.raidOf(family);
		if (raid?.defender === family) raid.present = false;
		return raid !== undefined || this.settling.has(family);
	}

	// ── The fight ──────────────────────────────────────────────────────────

	public step(): void {
		const now = Workspace.GetServerTimeNow();
		for (const [, raid] of this.raids) {
			const { clock, rescues, delivered, sheet } = raid;
			const workLeft = delivered.size() < sheet.piles.size() || rescues.waiting("attacker").size() > 0;
			const entered = raid.leaving ? this.leaveNow(clock) : tickClock(clock, now, !raid.attacker.gone, workLeft);
			if (entered === "raid") {
				raid.fightFrom = now;
				this.carry.allow(raid.stage.site, raid.attacker.team);
				this.stages.setLive(raid.stage, true);
				this.publish(raid);
			} else if (entered === "over") this.finish(raid, now);
			else if (clock.phase === "raid") {
				this.checkRescues(raid, now);
				this.followCarriers(raid);
				this.checkAlarm(raid, now);
			}
		}
	}

	private leaveNow(clock: RaidClock): "over" {
		clock.phase = "over";
		clock.ending = "drove off";
		return "over";
	}

	/** Beside the van with empty hands, the attacking Boss can end it. */
	private driveOff(id: string): Chore | undefined {
		const body = this.fighters.get(id);
		for (const [, raid] of this.raids) {
			if (body === undefined || bossId(raid.attacker.id) !== id || raid.clock.phase !== "raid") continue;
			if (distance(this.fighters.pointOf(body), body.rescueAt) > body.stats.vanReach) return undefined;
			const [left] = raid.rescues.waiting("attacker");
			const name = left !== undefined ? this.fighters.get(left)?.setup.name : undefined;
			return {
				key: "drive off",
				label: name !== undefined ? `Leave without ${name}` : "Drive off",
				seconds: 2,
				done: () => (raid.leaving = true),
			};
		}
		return undefined;
	}

	private onDown(id: string): void {
		const body = this.fighters.get(id);
		const raid = body !== undefined ? this.raidAt(body.site) : undefined;
		if (body === undefined || raid === undefined || raid.clock.phase !== "raid") return;
		const side: RaidSide = body.setup.team === raid.attacker.team ? "attacker" : "defender";
		const by = raid.rescues.down(id, side, body.setup.slot, Workspace.GetServerTimeNow());
		body.record.SetAttribute(FighterAttribute.RescueBy, by);
		this.note(raid, `${body.setup.name} went down`);
	}

	private checkRescues(raid: Raid, now: number): void {
		// Only a Boss who is standing in the fight can lose a guard for good.
		const deadly = (side: RaidSide) => raid.mode === "real" && (side === "attacker" || raid.present);
		for (const id of raid.rescues.expire(now, deadly)) {
			const body = this.fighters.get(id);
			if (body === undefined) continue;
			this.carry.removePerson(id);
			body.fighter.sittingOut = true;
			body.record.SetAttribute(FighterAttribute.RescueBy, undefined);
			this.fighters.refresh(id);
			this.note(raid, `Nobody got to ${body.setup.name} in time`);
		}
	}

	private onSaved(raid: Raid, id: string, carrier: string): void {
		const body = this.fighters.get(id);
		if (!raid.rescues.rescue(id) || body === undefined) return;
		raid.rescuers.add(carrier);
		raid.savedBy.set(id, carrier);
		body.record.SetAttribute(FighterAttribute.RescueBy, undefined);
		this.note(raid, `${this.fighters.get(carrier)?.setup.name ?? "Someone"} carried ${body.setup.name} to safety`);
	}

	private onDelivered(raid: Raid, pile: LootPile): void {
		raid.delivered.push(pile);
		const what = pile.kind === "cash" ? `$${pile.amount}` : pile.kind === "crate" ? "A crate" : "The jewelry";
		const way = raid.ways.get(pile.place);
		this.note(raid, `${what} from the ${pile.place} got out${way !== undefined ? ` ${way}` : ""}`);
	}

	private onRecovered(raid: Raid, pile: LootPile, id: string): void {
		const name = this.fighters.get(id)?.setup.name ?? "Someone";
		const hero = raid.guards.find((each) => each.body === id)?.posted?.recruit.name;
		raid.recovered.push({ kind: pile.kind, hero });
		this.note(
			raid,
			`${name} put ${pile.kind === "cash" ? "the cash" : pile.kind === "crate" ? "a crate" : "the jewelry"} back`,
		);
	}

	/** Remember which way each stolen thing went, for the report. */
	private followCarriers(raid: Raid): void {
		for (const item of this.carry.board.all()) {
			const carrier = item.district === raid.stage.site ? item.carrier : undefined;
			const body = carrier !== undefined ? this.fighters.get(carrier) : undefined;
			const place = this.carry.placeOf(item.id);
			if (body === undefined || place === undefined) continue;
			const way = wayOut(toLocal(SITES[raid.stage.site], this.fighters.pointOf(body)));
			if (way !== undefined) raid.ways.set(place, way);
			if (place === "warehouse") this.watchDock(raid);
		}
	}

	/** Dock watch points out the bay, once. It never follows whoever has the crate. */
	private watchDock(raid: Raid): void {
		if (raid.dockSeen || raid.mode !== "real" || raid.sheet.dockWatch !== true) return;
		raid.dockSeen = true;
		this.note(raid, "Dock watch saw the first crate go");
		const { defender, present, sheet, stage } = raid;
		if (defender === undefined || !present || defender.gone) return;
		const [bay] = crateSpots(sheet.plan);
		const at = toWorld(SITES[stage.site], bay);
		this.remotes.get(RemoteName.Effect)!.FireClient(defender.player, "dock", new Vector3(at.x, 4, at.z));
	}

	private checkAlarm(raid: Raid, now: number): void {
		const { alarm } = raid.sheet.plan;
		if (raid.mode === "npc" || alarm === undefined || now - raid.alarmAt < ALARM_REST) return;
		const area = ALARMS[alarm];
		for (const id of [bossId(raid.attacker.id), ...raid.crew.map((each) => each.body)]) {
			const body = this.fighters.get(id);
			if (body === undefined || body.fighter.downSince !== undefined) continue;
			const world = this.fighters.pointOf(body);
			const at = toLocal(SITES[raid.stage.site], world);
			if (at.x < area.x0 || at.x > area.x1 || at.z < area.z0 || at.z > area.z1) continue;
			raid.alarmAt = now;
			this.ring(raid, world);
			return;
		}
	}

	private ring(raid: Raid, at: Point): void {
		this.crew.alert(
			raid.guards.map((each) => each.body),
			at,
		);
		this.note(raid, `The bell rang at the ${raid.sheet.plan.alarm}`);
		const effect = this.remotes.get(RemoteName.Effect)!;
		for (const side of [raid.attacker, raid.present ? raid.defender : undefined]) {
			if (side !== undefined && !side.gone) effect.FireClient(side.player, "alarm", new Vector3(at.x, 4, at.z));
		}
	}

	private note(raid: Raid, text: string): void {
		raid.log.push({ at: math.floor(Workspace.GetServerTimeNow() - raid.fightFrom), text });
	}

	// ── The end ────────────────────────────────────────────────────────────

	private finish(raid: Raid, now: number): void {
		this.raids.delete(raid.id);
		const { attacker, defender, mode } = raid;
		const fought = raid.fightFrom > 0;
		const outcome = this.outcomeOf(raid, now);
		this.stages.close(raid.stage, defender !== undefined && raid.present ? [attacker, defender] : [attacker]);
		if (defender !== undefined) {
			this.families.clearPassing(defender);
			this.families.sendGuardsAway(defender, false);
		}
		if (mode !== "real") {
			attacker.activity = undefined;
			if (mode === "npc") this.settleNpc(raid, outcome, now);
			else this.endPractice(raid, outcome);
			this.wrapUp(attacker);
			return;
		}
		for (const side of this.sides(raid)) {
			side.activity = "settling";
			this.settling.add(side);
		}
		// Everyone is home already; the money follows once the result is safely written down.
		task.spawn(() => {
			if (fought) this.settle(raid, outcome);
			else this.callOff(raid, now);
			for (const side of this.sides(raid)) {
				side.activity = undefined;
				this.settling.delete(side);
				this.wrapUp(side);
				if (side.gone) this.families.disband(side);
			}
		});
	}

	/** Nothing changes for anyone. A friend whose plan was tried hears how it did. */
	private endPractice({ attacker, sheet }: Raid, outcome: RaidOutcome): void {
		if (!attacker.gone) {
			this.remotes.get(RemoteName.RaidResult)!.FireClient(attacker.player, { ...outcome, practice: true });
		}
		const owner = sheet.id !== attacker.id ? this.families.get(sheet.id) : undefined;
		if (owner !== undefined) this.tell(owner, `${attacker.name}'s practice is over. ${practiceText(outcome)}`);
	}

	private sides(raid: Raid): Array<Family> {
		return raid.defender !== undefined ? [raid.attacker, raid.defender] : [raid.attacker];
	}

	private wrapUp(family: Family): void {
		this.families.syncCrew(family);
		this.families.updateStats(family);
		this.families.publish(family);
		family.save.saveNow();
	}

	/** The recruit behind a body in this raid, or 0 for a Boss. */
	private numberOf(raid: Raid, body: string | undefined): number | undefined {
		if (body === undefined) return undefined;
		const crew = raid.crew.find((each) => each.body === body);
		if (crew !== undefined) return crew.id;
		return raid.guards.find((each) => each.body === body)?.posted?.recruit.id ?? 0;
	}

	private proofsOf(id: string): Array<{ habit: HabitId; partner?: string }> {
		const out = new Array<{ habit: HabitId; partner?: string }>();
		for (const [habit, partner] of this.fighters.get(id)?.proofs ?? new Map<HabitId, string>())
			out.push({ habit, partner: partner !== "" ? partner : undefined });
		return out;
	}

	private outcomeOf(raid: Raid, now: number): RaidOutcome {
		const { sheet, rescues, attacker, quote } = raid;
		const taken = addUp(raid.delivered);
		const part = (body: string, id: number, name: string): Participant => ({
			id,
			name,
			fate: rescues.fateOf(body) as Fate,
			rescuer: raid.rescuers.has(body),
			savedBy: this.numberOf(raid, raid.savedBy.get(body)),
			practiced: this.fighters.practiceOf(body),
			doing: this.fighters.get(body)?.doing,
			proofs: this.proofsOf(body),
		});
		const attackers = new Array<Participant>();
		const levels = new Array<number>();
		for (const { id, body } of raid.crew) {
			const recruit = findRecruit(attacker.state, id);
			if (recruit === undefined) continue;
			attackers.push(part(body, id, recruit.name));
			levels.push(recruit.level);
		}
		const guards = new Array<Participant>();
		let standing = 0;
		for (const { body, posted } of raid.guards) {
			if (posted === undefined) continue;
			guards.push(part(body, posted.recruit.id, posted.recruit.name));
			if (!rescues.wasDown(body)) standing += 1;
		}
		const strength = attackStrength(levels);
		const stopped = valueOf(taken) === 0;
		return {
			id: raid.id,
			at: now,
			attackerId: attacker.id,
			attackerName: attacker.name,
			defenderId: sheet.id,
			defenderName: sheet.name,
			offline: raid.defender === undefined || raid.defender.gone,
			present: raid.present,
			revenge: raid.revenge,
			quote,
			exposed: sheet.haul,
			taken,
			jewel: taken.jewelry > 0 ? sheet.jewel : undefined,
			attackers,
			guards,
			attackStrength: strength,
			districtStrength: sheet.strength,
			collection: stopped ? collectionFor(valueOf(sheet.haul), strength, sheet.strength, standing) : undefined,
			keepsake: stopped ? keepsakeFor(raid.recovered, sheet.name, now) : undefined,
			fired: {
				attacker: this.fighters.firedBy([bossId(attacker.id), ...raid.crew.map((each) => each.body)]),
				defender: this.fighters.firedBy([bossId(sheet.id), ...raid.guards.map((each) => each.body)]),
			},
			recovered: raid.recovered.size(),
			log: raid.log,
		};
	}

	/** Yields while the result is recorded. */
	private settle(raid: Raid, outcome: RaidOutcome): void {
		const { attacker, defender, quote } = raid;
		if (!recordRaid(outcome)) {
			// Without a record neither side could be sure, so nothing happened.
			this.refund(attacker, quote.total);
			for (const side of this.sides(raid)) {
				side.treasury.release();
				side.state.pendingRaid = undefined;
				this.tell(side, "Roblox couldn't record the raid, so nothing changed");
			}
			if (raid.offline) unlockDistrict(raid.sheet.id);
			return;
		}
		// The absent owner hears first. If that fails, the server is closing: the attacker's save still says a raid is
		// waiting, and both sides are settled from the record next time.
		const told = !raid.offline || sendRaid(outcome);
		if (raid.offline) unlockDistrict(raid.sheet.id);
		if (!told) return;
		this.scouted.delete(attacker.id);
		this.applyTo(attacker, "attacker", outcome);
		note(attacker, `Raid with ${raid.crew.size()} recruits`, valueOf(outcome.taken));
		note(attacker, valueOf(outcome.taken) > 0 ? "Raid won" : "Raid lost", math.floor(outcome.at - raid.fightFrom));
		note(attacker, raid.entry === "lane" ? "Went in by the lane" : "Went in by the road");
		if (defender !== undefined) this.applyTo(defender, "defender", outcome);
	}

	private applyTo(family: Family, role: RaidSide, outcome: RaidOutcome): void {
		family.treasury.release();
		// A save opened elsewhere settles itself from the record.
		if (!family.save.isOpen() || family.state.pendingRaid?.id !== outcome.id) return;
		family.state.pendingRaid = undefined;
		const report = settleRaid(family.state, role, outcome, this.rng);
		// A fifth rival stopped puts up a sign, also for a Boss who is standing right there.
		this.families.showDistrict(family);
		if (report !== undefined && !family.gone) {
			this.remotes.get(RemoteName.RaidResult)!.FireClient(family.player, report);
		}
	}

	/** The attacker left before anyone could fight: they lose the fee, and nobody else notices. */
	private callOff(raid: Raid, now: number): void {
		const { attacker, defender, sheet } = raid;
		rememberRaid(attacker.record, sheet.id, now);
		for (const side of this.sides(raid)) {
			side.treasury.release();
			side.state.pendingRaid = undefined;
		}
		if (defender !== undefined) this.tell(defender, `${attacker.name} turned back before they got in`);
		if (raid.offline) unlockDistrict(sheet.id);
	}

	private refund(family: Family, fee: number): void {
		family.state.cash += fee;
	}

	/** A small, safe reward. No marks, no rivalry, ordinary injuries. */
	private settleNpc(raid: Raid, outcome: RaidOutcome, now: number): void {
		const won = valueOf(outcome.taken) > 0;
		const report = applyOutcome(
			raid.attacker.state,
			{
				id: raid.id,
				title: `the raid on ${raid.sheet.name}`,
				progress: won ? "npc raid" : "none",
				lineup: { crew: raid.crew.map((each) => each.id), managers: [] },
				minutes: 0,
				pay: { cash: outcome.taken.cash, crates: outcome.taken.crates },
				hurt: outcome.attackers
					.filter((each) => each.fate !== "fine")
					.map((each) => ({ id: each.id, misses: each.fate === "rescued" ? 1 : 2 })),
				rescuers: outcome.attackers.filter((each) => each.rescuer).map((each) => each.id),
				fired: outcome.fired?.attacker,
				now,
			},
			this.rng,
		);
		if (report !== undefined && !raid.attacker.gone) {
			this.remotes.get(RemoteName.Report)!.FireClient(raid.attacker.player, report);
		}
	}

	// ── Picking up where something was cut short ───────────────────────────

	/** Yields. Wait for a raid on this family that began while they were away. */
	public waitForPeace(player: Player): void {
		let left = lockedFor(player.UserId);
		while (left > 0 && player.Parent !== undefined) {
			const { floor } = math;
			const clock = "%d:%02d".format(floor(left / 60), floor(left % 60));
			this.remotes
				.get(RemoteName.Notice)!
				.FireClient(player, `Someone is raiding your block. Your guards are on it. At most ${clock} left`);
			task.wait(math.min(left, 5));
			left = lockedFor(player.UserId);
		}
	}

	/** Yields. This family was saved in the middle of a raid: find out how it ended. */
	public resume(family: Family): void {
		const waiting = family.state.pendingRaid;
		if (waiting === undefined) return;
		family.activity = "settling";
		this.families.publish(family);
		while (!family.gone && family.state.pendingRaid === waiting) {
			const result = readRaid(waiting.id);
			const late = Workspace.GetServerTimeNow() > waiting.settledBy;
			if (result === "unknown" || (result === "none" && !late)) {
				task.wait(ASK_AGAIN_SECONDS);
				continue;
			}
			if (result === "none") this.neverHappened(family, waiting);
			else {
				this.applyTo(family, waiting.role, result);
				// The server may have stopped before telling the other side. Hearing it twice does no harm.
				if (waiting.role === "attacker" && result.offline) sendRaid(result);
			}
			family.activity = undefined;
			this.wrapUp(family);
		}
	}

	private neverHappened(family: Family, waiting: PendingRaid): void {
		family.state.pendingRaid = undefined;
		if (!claimReceipt(family.state, `${waiting.id}:refund`) || waiting.fee === 0) return;
		this.refund(family, waiting.fee);
		this.tell(family, `Your last raid was cut short. You got your $${waiting.fee} back`);
	}

	/** Yields. Let other servers find this family from now on. */
	public list(family: Family): void {
		if (holdsDistrict(family.state)) enlist(family.id, strengthOf(family.state));
	}

	// ── Small helpers ──────────────────────────────────────────────────────

	private publish(raid: Raid): void {
		const { attacker, defender, sheet, stage, clock } = raid;
		const show = (family: Family, role: string, rival: string) => {
			if (family.gone) return;
			const { player } = family;
			const van = toWorld(SITES[stage.site], role === "defender" ? HOME_RESCUE : VAN_DROP);
			player.SetAttribute(PlayerAttribute.RaidRival, rival);
			player.SetAttribute(PlayerAttribute.RaidSite, role === "away" ? undefined : stage.site);
			player.SetAttribute(PlayerAttribute.CarX, van.x);
			player.SetAttribute(PlayerAttribute.CarZ, van.z);
			const choosing = role === "attacker" && clock.phase === "prepare";
			player.SetAttribute(PlayerAttribute.Entry, choosing ? raid.entry : undefined);
			player.SetAttribute(PlayerAttribute.RaidEndsAt, clock.endsAt);
			player.SetAttribute(PlayerAttribute.RaidPhase, clock.phase);
			player.SetAttribute(PlayerAttribute.RaidRole, role);
		};
		const target = raid.mode === "practice" && sheet.id === attacker.id ? "your own block" : sheet.name;
		show(attacker, "attacker", target);
		if (defender !== undefined) show(defender, raid.present ? "defender" : "away", attacker.name);
	}

	private tell(family: Family, message: string): void {
		if (!family.gone) this.remotes.get(RemoteName.Notice)!.FireClient(family.player, message);
	}

	private raidAt(site: number): Raid | undefined {
		for (const [, raid] of this.raids) if (raid.stage.site === site) return raid;
		return undefined;
	}

	private raidOf(family: Family): Raid | undefined {
		for (const [, raid] of this.raids) if (raid.attacker === family || raid.defender === family) return raid;
		return undefined;
	}
}
