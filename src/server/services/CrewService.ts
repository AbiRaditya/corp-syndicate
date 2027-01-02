/** Crew and guards: their eyes, legs and hands. What to do comes from crewBrain. */

import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { Body, FighterService, Loadout } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { findWay } from "server/world/Walkways";
import { createCrewModel, Dress } from "server/world/CrewModels";
import { giveProp } from "server/world/HandProps";
import { distance, LootKind, Point } from "shared/carry/carryRules";
import { canHurt, isUp, roundsLeft } from "shared/combat/combatRules";
import { GunWeapon, isGun, MELEE, usefulRange, WeaponId, WEAPONS } from "shared/combat/weapons";
import {
	AIM_CUE_SECONDS,
	CREW_FLINCH_SECONDS,
	CREW_WARNING_SECONDS,
	HELPED_HEALTH,
	LEADER_REACH,
	UNSEEN_WARNING_SECONDS,
	VAN_REACH,
	WALK_SPEED,
} from "shared/config/balance";
import { CrewDecision, CrewView, decide } from "shared/crew/crewBrain";
import { placesRound, Probe, standAt, Stands } from "shared/crew/guardSpots";
import { Kind, kindOf, KINDS } from "shared/crew/kinds";
import { DuelMind, newMind, sizeUp, think } from "shared/crew/meleeBrain";
import { Mate, TeamMind } from "server/services/crew/TeamMind";
import { Voice } from "server/services/crew/Voice";
import {
	canStage,
	CommandRequest,
	needsHands,
	orderFrom,
	PlanState,
	signalFor,
	stagingSpot,
} from "shared/crew/commands";
import { apart, sheltered } from "shared/crew/routes";
import { aroundTarget, keepApart } from "shared/crew/spots";
import { Task, Threat } from "shared/crew/tasks";
import { CHARACTERS } from "shared/crew/traits";
import { Foe, Turns, turnsFor } from "shared/crew/turns";
import { isExposed } from "shared/combat/melee";
import { AllyOption, CrewOrder, describeOrder, LootOption, sameOrder } from "shared/crew/orders";
import { CrewStats, NORMAL_STATS, TRAITS } from "shared/family/crewTraits";
import { MIDDLE, orderDelayBeside, rallyOf } from "shared/family/people/attributes";
import { FighterAttribute, MOST_TEXT } from "shared/tags";
import { DRIVE_TOP } from "shared/sim/driving";

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
const EYES = new Vector3(0, 1.5, 0);
const KNEES = new Vector3(0, -0.6, 0);
const REPATH_SECONDS = 2.5;
const HELP_REACH = 4;
/** A rival this close to somebody carrying is a threat, and this is how far in front a protector stands. */
const THREAT_REACH = 16;
const SHIELD_GAP = 5;
/** How long the very first punch is drawn back for. */
const LESSON_SECONDS = 1.5;
const MOST_LESSONS = 5;
/** A goal this close to their target means they came to fight. */
const FIGHTING_REACH = 9;
/** They close in this long before their next strike. */
const STEP_IN_SECONDS = 0.45;
const CIRCLING_SPEED = 9;
const REFUSED_SECONDS = 2.5;
/** This near to where they wait, they are ready. */
const IN_PLACE = 3;
/** After this long without anybody to fight, the next one is a surprise again. */
const STILL_FIGHTING = 2;
/** Friends this near to a place are in the way there. */
const NEAR_FRIENDS = 9;
/** Shorter ways are not worth a detour, and a detour goes this far aside. */
const CAREFUL_FROM = 14;
const ROUND_BY = 20;
/** Whoever has chosen a way round sticks to it, or they would think twice at every corner. */
const STAYS_ON_WAY_SECONDS = 5;
/** Stuck this many times in a row in a fight, they are put back on their way after all. */
const GIVES_UP_AFTER = 5;
const FOLLOW_ASIDE = 5.5;
const FOLLOW_BEHIND = 2;
/** Keeping quiet, they stay this far behind their Boss, one behind the other. */
const QUIET_BEHIND = 4.5;
const QUIET_APART = 2.6;
/** Farther up or down than this is another floor, where a place has more than one. */
const OTHER_FLOOR = 7;
/** And this near to somebody, a goal is on the floor they stand on. */
const ON_THEIR_FLOOR = 7;
const CAR_BEHIND = 12;
const CAR_SIDE = 1.2;
/** Helped up, but not healed. */
/** How far a guard notices dropped loot. */
const LOOSE_SIGHT = 45;
/** A bell is worth looking into for this long, or until someone gets there. */
const ALARM_SECONDS = 14;
/** With nobody in sight for this long, the next rival is news. */
const FORGETS_SECONDS = 8;
/** A wall this near closes off that side of a place. */
const SHELTER_REACH = 6;
/** Nobody dozes off again this soon after a hit. */
const STIRRED_SECONDS = 6;
const LOOKS_FOR_BOSS_SECONDS = 1.5;
/** The most somebody turns at once on their way round behind a rival. */
const ROUND_AT_ONCE = math.rad(70);
/** How often somebody decides what to do, and somebody with no rival near. */
const THINK_SECONDS = 0.15;
const ALONE_SECONDS = 0.4;
const NEARBY = 90;
/** At most this share of everyone in one frame. */
const TURN_SHARE = 0.2;
const ALARM_REACH = 8;
/** Whose turn it is gets looked at this often. */
const TURNS_SECONDS = 0.1;
/** Whoever has to wait stands about here, and still counts as in the fight this far away. */
const WAITS_AT = 9.5;
const WAITS_WITHIN = 15;
const WAITING_FRIENDS = 14;
/** Hit by the Boss, or hitting them, this short a time ago: that is the Boss's own fight. */
const BOSS_FIGHT_SECONDS = 4;
/** With less of their health left than this, a Boss could do with some help. */
const BOSS_HURT = 0.35;
/** A rival somebody is on already counts as this much farther away. The Boss is always a little closer. */
const TAKEN_STUDS = 7;
const BOSS_STUDS = 3;
/** Within this of straight ahead, somebody is in view: 55 degrees. */
const IN_VIEW = math.cos(math.rad(55));
const TAUNTS_EVERY = 5;
const IN_THE_DARK = 3;
/** This far to either side of straight behind a player is where their camera is. */
const BEHIND = math.rad(70);
/** A crew fighting this near to their Boss takes it somewhere else. */
const MAKES_ROOM = 13;

/** What the server knows about where a player looks. */
interface Onlooker {
	GetCameraState(): { readonly CFrame: CFrame };
}

interface Member extends Mate {
	/** Who they are after, even while they wait for their turn. */
	prey: string | undefined;
	/** Whether it is their turn to attack. */
	hasTurn: boolean;
	/** One of several around the same target. */
	shares: boolean;
	tauntsAt: number;
	readonly tough: boolean;
	readonly side: number;
	/** What they do when nobody has told them anything: follow, or guard a post. */
	standing: CrewOrder;
	/** Height of the floor their post is on. */
	floor: number;
	/** On the defending side of a raid. */
	defending: boolean;
	order: CrewOrder;
	given: CrewOrder | undefined;
	task: Task | undefined;
	seen: ReadonlyArray<Threat>;
	/** When they last had a rival in sight. */
	sawAt: number;
	readonly givenUp: Map<string, number>;
	spot: Point | undefined;
	/** On guard: the places round their post, and the one they have chosen. */
	stand:
		| { readonly post: Point; readonly probes: ReadonlyArray<Probe>; readonly at: Point; readonly again: number }
		| undefined;
	/** What they do at home with nothing to do. */
	rest: Leisure | undefined;
	/** An order that waits for the signal, and how far they are with getting into place. */
	plan: { readonly order: CrewOrder; readonly spot: CrewOrder; state: PlanState } | undefined;
	/** The errand they have already chosen the safest way for. */
	sheltered: CrewOrder | undefined;
	/** Why their last order was not taken, and until when that shows. */
	refused: { readonly why: string; readonly till: number } | undefined;
	/** When they last had somebody to fight. Switching to another does not start them over. */
	foughtAt: number;
	/** Times in a row that they got stuck on their way. */
	stuck: number;
	allyLeftVan: boolean;
	route: Array<Vector3> | undefined;
	routeGoal: Point | undefined;
	routeAt: number;
	routeStep: number;
	thinking: boolean;
	blocked: boolean;
	targetId: string | undefined;
	targetSince: number;
	nextAttackAt: number;
	/** Since when they have been pointing a gun at their target. */
	aimSince: number | undefined;
	readonly mind: DuelMind;
	/** An order they have been given and are about to act on. */
	heard: { readonly order: CrewOrder; readonly at: number; readonly drop: boolean } | undefined;
	/** Times in a row that no way through was found. */
	misses: number;
	/** Which way round they are circling, and until when. */
	circling: number;
	turnsAt: number;
	/** Longer breaks between attacks when above 1. */
	readonly patience: number;
	teaches: boolean;
	/** Slow punches thrown so far, and when the last one began. */
	lessons: number;
	lessonAt: number;
	/** Leaves the post to carry a teammate out. */
	rescues: boolean;
	alarm: Point | undefined;
	alarmFloor: number;
	alarmUntil: number;
	/** Where and when they last made progress, to notice being stuck. */
	movedFrom: Point;
	movedAt: number;
	/** When they next look around and decide. */
	thinkAt: number;
}

export interface CrewSetup {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	/** Their own family's district. */
	readonly home: number;
	readonly owner: number;
	readonly slot: number;
	readonly weapon: WeaponId;
	readonly jacket: Color3;
	/** Somebody in particular. Anyone else gets a face of their own. */
	readonly dress?: Dress;
	/** How they stand and walk at ease. */
	readonly manner?: string;
	readonly at: Point;
	readonly stats?: CrewStats;
	/** Guards hold a post; the others follow their Boss. */
	readonly post?: GuardPost;
	/** The other end of a patrol that starts at the post. */
	readonly patrolTo?: Point;
	readonly rescues?: boolean;
	readonly savable?: boolean;
	/** The gun they were issued before they had a body. */
	readonly arms?: Loadout;
	/** Longer breaks between attacks when above 1. */
	readonly patience?: number;
	/** Draws back very slowly the first time, so a new Boss can learn to guard. */
	readonly teaches?: boolean;
	/** Rivals only. Otherwise it depends on which place they have. */
	readonly kind?: Kind;
	/** Rivals only: they fight the way their own stats say, and not like one of a kind. */
	readonly themselves?: boolean;
	/** More of them may attack at once. */
	readonly tough?: boolean;
}

/** Somewhere to be, and how to be there. */
export interface Leisure {
	readonly at: Point;
	/** Degrees, as for a place in the pool hall. Missing to look wherever they like. */
	readonly facing?: number;
	/** A gesture, as it is written on a body. */
	readonly mood?: string;
	readonly sneaks: boolean;
	/** Studs a second on the way there. */
	readonly pace: number;
	/** How high the floor is there. */
	readonly floor?: number;
	/** What their portrait says meanwhile. */
	readonly status?: string;
}

/** A guard's post in world coordinates. */
export interface GuardPost extends Point {
	readonly floor: number;
}

export function bossId(userId: number): string {
	return `boss:${userId}`;
}

export function crewId(userId: number, slot: number): string {
	return `crew:${userId}:${slot}`;
}

function usualOrder(at: Point, post: GuardPost | undefined, patrolTo: Point | undefined): CrewOrder {
	if (post === undefined) return { kind: "regroup", point: at };
	return patrolTo !== undefined ? { kind: "patrol", point: patrolTo, to: post } : { kind: "hold", point: post };
}

export class CrewService {
	private readonly members = new Map<string, Member>();
	/** The latest request for each id, so a slow load cannot replace a newer one. */
	private readonly wanted = new Map<string, CrewSetup>();
	private readonly folder: Folder;
	private readonly mind: TeamMind;
	private readonly voice: Voice;
	/** By whoever is being attacked. */
	private readonly turns = new Map<string, Turns>();
	private turnsAt = 0;
	/** Crews who keep quiet because their Boss does, by who they work for, and how they carry themselves. */
	private readonly quiet = new Map<number, string | undefined>();
	/** Places with more than one floor. */
	private readonly storeys = new Set<number>();
	/** Lets a place give its own meaning to a spot. Returns what the recruit answers, or nothing. */
	public onPointed: (body: Body, point: Point) => string | undefined = () => undefined;
	/** The same, but before anything else, and with the height: for what a whole kind of place has in common. */
	public onErrand: (body: Body, at: Vector3) => string | undefined = () => undefined;
	/** The Boss has told somebody something. */
	public onOrdered: (body: Body) => void = () => {};
	/** They were told something, whatever it is. An errand they were on ends here. */
	public onTold: (body: Body) => void = () => {};
	/** In a fight: something in the room they would rather have in their hands, and where to go for it. */
	public onBrawl: (body: Body, foe: Body, may: { turn: boolean; roam: boolean }) => Point | undefined = () =>
		undefined;
	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly combat: CombatService,
		private readonly hands: HandsService,
	) {
		this.folder = new Instance("Folder");
		this.folder.Name = "Crew";
		this.folder.Parent = Workspace;
		this.mind = new TeamMind(fighters, carry, hands, (mate, task) => this.take(mate as Member, task));
		this.voice = new Voice(fighters);
		combat.onFelled = (by) => {
			if (!by.setup.isPlayer) this.voice.react(by, "wins");
		};
	}

	/** Yields while the body loads. */
	public hire(setup: CrewSetup): void {
		this.wanted.set(setup.id, setup);
		const [ok, result] = pcall(() =>
			createCrewModel(setup.name, setup.dress === undefined ? setup.jacket : undefined, setup.dress),
		);
		if (!ok) {
			warn(`[Crew] could not create ${setup.name}: ${result}`);
			return;
		}
		const model = result as Model;
		// Rivals are nobody's recruits, so what they are like comes from what kind they are.
		const kind =
			setup.owner === 0 && setup.themselves !== true
				? KINDS[setup.kind ?? (setup.teaches === true ? "brawler" : kindOf(setup.slot))]
				: undefined;
		if (kind !== undefined && kind.size !== 1) model.ScaleTo(kind.size);
		// Their Boss may have left while the body was loading.
		if (this.wanted.get(setup.id) !== setup) {
			model.Destroy();
			return;
		}
		const floor = setup.post?.floor ?? 0;
		model.PivotTo(new CFrame(setup.at.x, floor + 3.2, setup.at.z));
		model.Parent = this.folder;
		const body = this.fighters.add({ ...setup, isPlayer: false }, model);
		if (body === undefined) return;
		body.stats = { ...(setup.stats ?? NORMAL_STATS) };
		if (kind !== undefined) {
			const { balance, blocks, manner, sturdy } = kind;
			body.stats = { ...body.stats, balance, blocks: blocks ?? body.stats.blocks, manner, sturdy };
		}
		body.record.SetAttribute(FighterAttribute.Manner, setup.manner);
		const standing = usualOrder(setup.at, setup.post, setup.patrolTo);
		this.members.set(setup.id, {
			body,
			side: setup.slot === 1 ? FOLLOW_ASIDE : -FOLLOW_ASIDE,
			standing,
			floor,
			defending: false,
			order: standing,
			given: undefined,
			task: undefined,
			seen: [],
			sawAt: -math.huge,
			givenUp: new Map<string, number>(),
			spot: undefined,
			stand: undefined,
			rest: undefined,
			plan: undefined,
			sheltered: undefined,
			refused: undefined,
			foughtAt: -math.huge,
			stuck: 0,
			allyLeftVan: false,
			route: undefined,
			routeGoal: undefined,
			routeAt: 0,
			routeStep: 0,
			thinking: false,
			blocked: false,
			targetId: undefined,
			targetSince: 0,
			nextAttackAt: 0,
			aimSince: undefined,
			mind: newMind(),
			prey: undefined,
			hasTurn: true,
			shares: false,
			tauntsAt: 0,
			tough: setup.tough ?? false,
			heard: undefined,
			misses: 0,
			circling: 1,
			turnsAt: 0,
			patience: setup.patience ?? 1,
			teaches: setup.teaches ?? false,
			lessons: 0,
			lessonAt: 0,
			rescues: setup.rescues ?? false,
			alarm: undefined,
			alarmFloor: 0,
			alarmUntil: 0,
			movedFrom: setup.at,
			movedAt: os.clock(),
			thinkAt: 0,
		});
	}

	public dismiss(id: string): void {
		this.wanted.delete(id);
		const member = this.members.get(id);
		if (member !== undefined) this.mind.drop(member.body);
		this.voice.forget(id);
		this.members.delete(id);
		this.fighters.remove(id);
	}

	/** The Boss used the wheel. Everything is looked up and checked again here. */
	public command(id: string, request: CommandRequest): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		if (!isUp(member.body.fighter)) {
			this.refuse(member, "Can't take orders right now");
			return;
		}
		if (request.kind === "regroup") {
			this.recall(id);
			return;
		}
		this.onTold(member.body);
		if (request.kind === "hold" && request.at !== undefined) {
			const special =
				this.onErrand(member.body, request.at) ??
				this.onPointed(member.body, { x: request.at.X, z: request.at.Z });
			if (special !== undefined) {
				this.report(member, special, "");
				return;
			}
		}
		const choices = {
			recruitId: id,
			hands: this.holding(member),
			loot: this.lootOptions(member),
			allies: this.allyOptions(member.body),
		};
		const order = orderFrom(this.grounded(member.body, request), choices);
		if (typeIs(order, "string")) {
			// Whatever they were doing goes on.
			this.refuse(member, order);
			return;
		}
		const busy = this.takenBy(member, order);
		if (busy !== undefined) {
			this.refuse(member, `${busy} is on it`);
			return;
		}
		// The same thing twice changes nothing: no fresh start, no second trip.
		if (request.signal !== true && member.plan === undefined && sameOrder(member.given, order)) return;
		this.onOrdered(member.body);
		member.refused = undefined;
		if (needsHands(request.kind, choices.hands)) this.carry.forceDrop(member.body);
		const leader = this.leaderNear(member.body, false);
		const at = os.clock() + orderDelayBeside(leader?.stats.leadership ?? MIDDLE);
		const text = describeOrder(order, choices.loot, choices.allies, false);
		if (request.signal === true && canStage(request.kind)) {
			const from = this.fighters.pointOf(member.body);
			const spot: CrewOrder = { kind: "hold", point: stagingSpot(from, order.point, member.seen) };
			member.heard = { order: spot, at, drop: request.drop === true };
			member.plan = { order, spot, state: "staging" };
			this.markOrder(member, order);
			this.report(member, `Getting ready: ${text}`, "");
		} else {
			member.plan = undefined;
			member.heard = { order, at, drop: request.drop === true };
			this.markOrder(member, order);
			this.report(member, `On it: ${text}`, "");
		}
		this.showPlan(member);
	}

	/** What the Boss points at may be a wall or a hat. What counts is the floor under it. */
	private grounded({ site }: Body, request: CommandRequest): CommandRequest {
		const { at } = request;
		if (at === undefined || !this.storeys.has(site)) return request;
		const under = Workspace.Raycast(at.add(Vector3.yAxis), new Vector3(0, -60, 0), this.combat.sceneryOnly());
		return { ...request, at: new Vector3(at.X, under?.Position.Y ?? 0, at.Z) };
	}

	/**
	 * Go. Everyone who is ready starts in the same moment. If somebody is not, nobody
	 * moves, unless the Boss says that the others may go alone.
	 */
	public signal(ids: ReadonlyArray<string>, alone: boolean, expected = ids.size()): void {
		const planned = new Array<Member>();
		for (const id of ids) {
			const member = this.members.get(id);
			if (member?.plan !== undefined && isUp(member.body.fighter)) planned.push(member);
		}
		// Somebody fell, or changed their mind, after the Boss saw who was ready.
		if (planned.size() < expected && !alone) return;
		for (const member of planned) this.checkPlan(member);
		const who = signalFor(planned.map((member) => member.plan!.state));
		if (who === "none" || (who === "some" && !alone)) return;
		for (const member of planned) {
			const plan = member.plan!;
			if (plan.state !== "ready") continue;
			member.plan = undefined;
			this.setOrder(member, plan.order);
			this.showPlan(member);
		}
	}

	/** Ready, still on the way, or something has changed. */
	private checkPlan(member: Member): void {
		const { plan, body } = member;
		if (plan === undefined) return;
		const { lootId, allyId } = plan.order;
		const item = lootId !== undefined ? this.carry.board.get(lootId) : undefined;
		const gone =
			lootId !== undefined && (item === undefined || (item.state !== "home" && item.state !== "dropped"));
		const ally = allyId !== undefined ? this.fighters.get(allyId) : undefined;
		const lost = allyId !== undefined && (ally === undefined || !isUp(ally.fighter));
		const there = distance(this.fighters.pointOf(body), plan.spot.point) <= IN_PLACE;
		const state = gone || lost || member.blocked ? "blocked" : there ? "ready" : "staging";
		if (state === plan.state) return;
		plan.state = state;
		this.showPlan(member);
	}

	private showPlan({ plan, body }: Member): void {
		body.record.SetAttribute(FighterAttribute.Plan, plan?.order.kind);
		body.record.SetAttribute(FighterAttribute.PlanState, plan?.state);
	}

	/** The best leader among the family's recruits who are standing nearby. */
	private leaderNear(body: Body, orThemselves: boolean): Body | undefined {
		let best = orThemselves ? body : undefined;
		const here = this.fighters.pointOf(body);
		for (const other of this.fighters.alongside(body)) {
			if (other === body || other.setup.isPlayer || !isUp(other.fighter)) continue;
			if (distance(here, this.fighters.pointOf(other)) > LEADER_REACH) continue;
			if (best === undefined || other.stats.leadership > best.stats.leadership) best = other;
		}
		return best;
	}

	/** Back to following, or back to their post. */
	public recall(id: string): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		this.onTold(member.body);
		member.plan = undefined;
		this.showPlan(member);
		// First back to the Boss, whatever else there is to do.
		const back: CrewOrder = { kind: "regroup", point: this.fighters.pointOf(member.body) };
		this.setOrder(member, this.isMate(member) ? back : member.standing);
		this.report(member, "Coming back", "");
	}

	/** Give someone a new usual place and put them there. Without a post they follow their Boss. */
	public station(id: string, at: Point, post: GuardPost | undefined, defending: boolean, patrolTo?: Point): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		member.standing = usualOrder(at, post, patrolTo);
		member.floor = post?.floor ?? 0;
		member.defending = defending;
		member.movedAt = os.clock();
		this.setOrder(member, member.standing);
		this.fighters.place(id, at, member.floor);
		this.report(member, "", "");
	}

	/** Send someone after one thing, unless they already are. Used for rivals without a Boss. */
	public fetch(id: string, lootId: number, at: Point): void {
		const member = this.members.get(id);
		if (member === undefined || member.order.lootId === lootId) return;
		this.setOrder(member, { kind: "collect", point: at, lootId });
	}

	// ── Off duty ───────────────────────────────────────────────────────────

	/** At home, and nobody has told them to do anything. */
	public isFree(id: string): boolean {
		const member = this.members.get(id);
		if (member === undefined || member.given !== undefined || member.heard !== undefined) return false;
		return member.standing.kind === "regroup" && member.body.fighter.encounter === 0 && isUp(member.body.fighter);
	}

	/** Stroll over somewhere and be themselves, until there is work to do. */
	public relax(id: string, rest: Leisure): void {
		const member = this.members.get(id);
		if (member === undefined || !this.isFree(id)) return;
		this.begin(member, { kind: "hold", point: rest.at });
		member.rest = rest;
	}

	public isRelaxing(id: string): boolean {
		return this.members.get(id)?.rest !== undefined;
	}

	/** They are where they were going. */
	public hasSettled(id: string): boolean {
		const member = this.members.get(id);
		if (member?.rest === undefined) return false;
		return distance(this.fighters.pointOf(member.body), member.rest.at) < IN_PLACE;
	}

	/** Back beside the Boss. */
	public wake(id: string): void {
		const member = this.members.get(id);
		if (member?.rest !== undefined) this.setOrder(member, member.standing);
	}

	/** Do something where they are, until the next thing. */
	public perform(id: string, mood: string | undefined, line?: string): void {
		const member = this.members.get(id);
		if (member?.rest === undefined) return;
		member.rest = { ...member.rest, mood };
		this.voice.settle(member.body, mood);
		if (line !== undefined) this.voice.say(member.body, line);
	}

	/** Turn their face to a place, and their feet too with `body`. */
	public lookAt(id: string, at: Point | undefined, body: boolean): void {
		const member = this.members.get(id);
		if (member?.rest === undefined) return;
		const { root, record } = member.body;
		const eyes = at !== undefined ? new Vector3(at.x, root.Position.Y, at.z) : undefined;
		record.SetAttribute(FighterAttribute.Eyes, eyes);
		if (at === undefined || !body) return;
		const here = this.fighters.pointOf(member.body);
		this.combat.face(member.body, new Vector3(at.x - here.x, 0, at.z - here.z));
		member.rest = { ...member.rest, facing: undefined };
	}

	/** Go to a place and stay there, unless already told to. */
	public goHold(id: string, at: Point, floor?: number): void {
		const member = this.members.get(id);
		if (member === undefined || (member.order.kind === "hold" && distance(member.order.point, at) < 1)) return;
		this.setOrder(member, { kind: "hold", point: at, floor });
	}

	// ── Keeping quiet ──────────────────────────────────────────────────────

	/**
	 * Somebody else thinks for them from now on: they walk there like this, and
	 * leave everything else alone, even in a fight. Nothing lets them go again.
	 */
	public guide(id: string, rest: Leisure | undefined): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		if (rest === undefined) {
			if (member.rest !== undefined) this.setOrder(member, member.standing);
			return;
		}
		const same = member.rest !== undefined && distance(member.order.point, rest.at) < 0.5;
		if (!same || member.rest?.floor !== rest.floor) this.begin(member, { kind: "hold", point: rest.at });
		member.rest = rest;
	}

	/** A whole crew goes quietly, and a mood for how. They walk while their Boss walks, and stay behind. */
	public setQuiet(owner: number, on: boolean, mood?: string): void {
		if (on) this.quiet.set(owner, mood);
		else this.quiet.delete(owner);
	}

	/** Out on their own because they were told to, so they can be seen on their own as well. */
	public isSent(id: string): boolean {
		const given = this.members.get(id)?.given;
		return given !== undefined && given.kind !== "regroup";
	}

	/** People here find their way up and down. */
	public setStoreys(site: number, on: boolean): void {
		if (on) this.storeys.add(site);
		else this.storeys.delete(site);
	}

	/** Following quietly they creep, and told to wait they make themselves small. */
	private quietMood({ body, given, order }: Member): string | undefined {
		if (!this.quiet.has(body.setup.owner)) return undefined;
		if (given === undefined || given.kind === "regroup") return this.quiet.get(body.setup.owner);
		const there = distance(this.fighters.pointOf(body), order.point) <= IN_PLACE;
		return given.kind === "hold" && there ? "hide" : "sneaking";
	}

	/** Another post from now on. They walk there, and still go for anyone they see. */
	public repost(id: string, post: GuardPost, patrolTo?: Point): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		const { point, to } = member.standing;
		const same = distance(to ?? point, post) < 1 || distance(point, post) < 1;
		if (same && (to === undefined) === (patrolTo === undefined)) return;
		member.standing = usualOrder(post, post, patrolTo);
		member.floor = post.floor;
		this.setOrder(member, member.standing);
	}

	/** A bell rang here. Guards on patrol go and look. */
	public alert(ids: ReadonlyArray<string>, at: Point, floor = 0): void {
		for (const id of ids) {
			const member = this.members.get(id);
			if (member === undefined) continue;
			member.alarm = at;
			member.alarmFloor = floor;
			member.thinkAt = 0;
			member.alarmUntil = os.clock() + ALARM_SECONDS;
		}
	}

	/** Call it every frame: everyone has a turn of their own, so they never all think at once. */
	public step(): void {
		const now = os.clock();
		this.shareWork(now);
		this.giveTurns(now);
		const most = this.members.size() * TURN_SHARE + 2;
		let turns = 0;
		for (const [, member] of this.members) {
			if (!isUp(member.body.fighter)) {
				// Nothing they were about to do survives a fall.
				if (member.plan !== undefined || member.given !== undefined) this.setOrder(member, member.standing);
				if (member.task !== undefined) {
					member.task = undefined;
					this.mind.drop(member.body);
				}
				continue;
			}
			if (now < member.thinkAt) continue;
			// Whoever falls in step with too many others waits a frame or two, and keeps that turn from then on.
			turns += 1;
			if (turns > most) break;
			member.thinkAt = now + (this.isAlone(member) ? ALONE_SECONDS : THINK_SECONDS);
			const { heard } = member;
			if (heard !== undefined && now >= heard.at) this.obey(member, heard.order, heard.drop);
			this.checkPlan(member);
			if (this.helpBoss(member, now)) continue;
			this.chooseWeapon(member);
			const view = this.look(member);
			const decision = decide(view);
			this.useHands(member, decision);
			if (decision.turn === true) this.turnRound(member);
			const { rest } = member;
			const settled = rest !== undefined && this.hasSettled(member.body.setup.id);
			const mood = decision.mood ?? this.quietMood(member);
			this.voice.settle(member.body, settled || rest?.sneaks === true ? rest?.mood : mood);

			const foe = rest === undefined ? this.opponentFor(member, view, decision) : undefined;
			const thing = this.goesFor(member, foe);
			this.fight(member, thing === undefined ? foe : undefined, now);
			const saving = decision.goal !== view.self && this.isGoingToSave(member, decision);
			const leader = saving ? this.leaderNear(member.body, true) : undefined;
			this.walk(member, thing ?? this.footwork(member, decision, now), now, leader);
			const own = member.given !== undefined && member.given === member.order && member.given.kind !== "regroup";
			const plain = own ? `${decision.status} · your order` : decision.status;
			const waits = member.plan !== undefined ? this.planLine(member.plan) : this.explain(member, plain);
			const busy = rest === undefined ? waits : (rest.status ?? `Off duty · ${this.traitOf(member)}`);
			const status = leader !== undefined ? this.rallyLine(leader, member.body) : busy;
			const refused = member.refused !== undefined && now < member.refused.till ? member.refused.why : undefined;
			if (member.body.setup.owner !== 0) this.report(member, status, refused ?? decision.problem ?? "");
			if (decision.finished === true) {
				this.setOrder(member, member.standing);
				this.mind.hurry(member.body.setup.owner);
			} else if (member.blocked && member.given === undefined && member.task?.claim !== undefined) {
				// They tried, and tried another way. Somebody else may have more luck.
				this.mind.giveUp(member, now);
				member.blocked = false;
				member.misses = 0;
			}
		}
	}

	/** Something to hit them with, if there is anything and they feel like it. */
	private goesFor(member: Member, foeId: string | undefined): Point | undefined {
		const { body, given, hasTurn, order } = member;
		const foe = foeId !== undefined ? this.fighters.get(foeId) : undefined;
		if (foe === undefined || this.fighters.isHolding(body.setup.id) || !canHurt(body.fighter, foe.fighter))
			return undefined;
		const roam = given === undefined || given !== order;
		const goal = this.onBrawl(body, foe, { turn: hasTurn, roam });
		if (goal !== undefined) body.humanoid.AutoRotate = true;
		return goal;
	}

	// ── Whose turn it is ───────────────────────────────────────────────────

	/** Everybody after the same target takes turns. */
	private giveTurns(now: number): void {
		if (now < this.turnsAt) return;
		this.turnsAt = now + TURNS_SECONDS;
		const groups = new Map<string, Array<Member>>();
		for (const [, member] of this.members) {
			const { body, prey } = member;
			const after = prey !== undefined && isUp(body.fighter) ? this.fighters.get(prey) : undefined;
			if (after === undefined || !canHurt(body.fighter, after.fighter)) {
				member.hasTurn = true;
				member.shares = false;
				continue;
			}
			const group = groups.get(prey!);
			if (group === undefined) groups.set(prey!, [member]);
			else group.push(member);
		}
		for (const [id] of this.turns) if (!groups.has(id)) this.turns.delete(id);
		for (const [id, group] of groups) {
			const target = this.fighters.get(id)!;
			const turns = this.turns.get(id) ?? new Turns();
			this.turns.set(id, turns);
			const foes = group.map((member) => this.foeFrom(member, target, now));
			const most = turnsFor(
				foes.size(),
				group.some(({ tough }) => tough),
			);
			turns.update(now, foes, most, now - target.struckAt);
			for (const member of group) {
				member.hasTurn = turns.has(member.body.setup.id);
				member.shares = group.size() > 1;
			}
		}
	}

	private foeFrom({ body, mind, aimSince }: Member, target: Body, now: number): Foe {
		const { stance, weapon } = body.fighter;
		const swings = stance.phase === "light" || stance.phase === "heavy";
		return {
			id: body.setup.id,
			gap: distance(this.fighters.pointOf(body), this.fighters.pointOf(target)),
			able: !isExposed(stance) && now - body.struckAt > 0.5,
			attacks: swings || aimSince !== undefined || (!isGun(weapon) && mind.chainLeft > 0),
			heavy: stance.phase === "heavy",
			seen: this.isInView(body, target),
		};
	}

	/** Where a player looks from. Nothing for anybody else. */
	private cameraOf({ setup }: Body): CFrame | undefined {
		if (!setup.isPlayer) return undefined;
		const player = Players.GetPlayerByUserId(setup.owner) as unknown as Onlooker | undefined;
		if (player === undefined) return undefined;
		const [ok, camera] = pcall(() => player.GetCameraState().CFrame);
		return ok ? (camera as CFrame) : undefined;
	}

	/** Whether a player has this one on their screen. Anybody else is taken to see everything. */
	private isInView(body: Body, target: Body): boolean {
		const camera = this.cameraOf(target);
		if (camera === undefined) return true;
		const way = body.root.Position.sub(camera.Position).mul(FLAT);
		const look = camera.LookVector.mul(FLAT);
		return way.Magnitude < 1 || look.Magnitude < 0.1 || look.Unit.Dot(way.Unit) >= IN_VIEW;
	}

	/** Who they fight, or keep an eye on while somebody else has their turn. */
	private opponentFor(member: Member, view: CrewView, { attackId, goal, hands }: CrewDecision): string | undefined {
		const comes = view.rivals.find(
			(rival) => distance(rival.position, goal) < 3 && distance(rival.position, view.self) <= WAITS_WITHIN,
		);
		const waits = !member.hasTurn && member.prey !== undefined && view.rivals.find(({ id }) => id === member.prey);
		const still = waits && distance(waits.position, view.self) <= WAITS_WITHIN ? waits.id : undefined;
		const busy = view.holding !== "nothing" || hands !== undefined;
		const prey = busy ? undefined : (attackId ?? still ?? comes?.id);
		if (prey !== member.prey) {
			// A turn with one of them is no turn with another. The next look decides, unless nobody else is there.
			member.prey = prey;
			member.hasTurn = prey === undefined || !this.turns.has(prey);
		}
		return attackId ?? (member.hasTurn ? undefined : prey);
	}

	/** Whoever the Boss is fighting right now, or whoever is coming for them. */
	private foeOf(boss: Body, now: number): string | undefined {
		const { opponent } = boss;
		const last = opponent !== undefined && now - opponent.at < BOSS_FIGHT_SECONDS ? opponent.id : undefined;
		const still = last !== undefined ? this.fighters.get(last) : undefined;
		if (still !== undefined && isUp(still.fighter)) return last;
		return this.turns.get(boss.setup.id)?.first();
	}

	/**
	 * Which rival comes first for them. A crew pairs off: the one their Boss is on
	 * is left alone as long as there is another, and rivals spread out as well.
	 */
	private inOrder<T extends { readonly id: string; readonly position: Point }>(
		member: Member,
		rivals: Array<T>,
		now: number,
	): Array<T> {
		if (rivals.size() < 2 && this.members.size() < 2) return rivals;
		const { body, order } = member;
		const here = this.fighters.pointOf(body);
		let left = rivals;
		if (this.isMate(member)) {
			const boss = this.fighters.get(bossId(body.setup.owner));
			const foe = boss !== undefined && isUp(boss.fighter) ? this.foeOf(boss, now) : undefined;
			const fine = boss !== undefined && boss.fighter.health > boss.fighter.maxHealth * BOSS_HURT;
			if (foe !== undefined && fine && order.targetId !== foe && rivals.size() > 1)
				left = rivals.filter(({ id }) => id !== foe);
		}
		const farther = new Map<string, number>();
		for (const { id, position } of left) {
			let studs = distance(here, position);
			for (const [, other] of this.members)
				if (other !== member && other.prey === id && other.body.setup.team === body.setup.team)
					studs += TAKEN_STUDS;
			if (this.fighters.get(id)?.setup.isPlayer === true) studs -= BOSS_STUDS;
			if (id === member.targetId) studs -= BOSS_STUDS;
			farther.set(id, studs);
		}
		left.sort((a, b) => farther.get(a.id)! < farther.get(b.id)!);
		return left;
	}

	private traitOf({ body }: Member): string {
		return TRAITS[body.stats.nature?.trait ?? "steady"].title;
	}

	/** What they are doing, and that it is just like them, when it is. */
	private explain({ given, task }: Member, status: string): string {
		if (given !== undefined || task?.trait === undefined) return status;
		return `${task.line ?? status} · ${TRAITS[task.trait].title}`;
	}

	private planLine({ order, state }: NonNullable<Member["plan"]>): string {
		const what = order.kind === "hold" ? "Hold" : order.kind === "cover" ? "Cover" : "Collect";
		if (state === "blocked") return `Blocked · ${what}`;
		return state === "ready" ? `Ready · ${what}` : `Getting ready · ${what}`;
	}

	/** Came along with a Boss, and is in a fight or on a job with them. */
	private isMate({ body, standing }: Member): boolean {
		const { owner } = body.setup;
		if (owner === 0 || standing.kind !== "regroup" || body.fighter.encounter === 0) return false;
		return this.fighters.get(bossId(owner))?.fighter.encounter === body.fighter.encounter;
	}

	/** Everybody who came along decides together who does what. */
	private shareWork(now: number): void {
		const crews = new Map<number, Array<Member>>();
		for (const [, member] of this.members) {
			if (!isUp(member.body.fighter) || !this.isMate(member)) continue;
			const { owner } = member.body.setup;
			const crew = crews.get(owner);
			if (crew === undefined) crews.set(owner, [member]);
			else crew.push(member);
		}
		for (const [owner, crew] of crews) {
			const boss = this.fighters.get(bossId(owner));
			// Nobody has ideas of their own while it has to be quiet.
			if (this.quiet.has(owner) && boss !== undefined && isUp(boss.fighter)) continue;
			if (boss !== undefined) this.mind.step(now, owner, boss, crew);
		}
	}

	/** What they do from now on, by their own choice or because they were told. */
	private take(member: Member, task: Task): void {
		member.task = task;
		if (task.order === member.order) return;
		if (task.order.kind === "collect") this.voice.react(member.body, "fetches");
		this.begin(member, task.order);
	}

	/** A watchman who stands there with nobody anywhere near has little to think about. */
	private isAlone({ alarm, body, order, standing }: Member): boolean {
		// Only while there is nothing to do: work with the hands has to be kept up, or it starts over.
		if (body.setup.owner !== 0 || alarm !== undefined || order !== standing) return false;
		if (this.fighters.isHolding(body.setup.id)) return false;
		// On the move, a late turn shows at every corner.
		if (body.root.AssemblyLinearVelocity.Magnitude > 1) return false;
		const here = this.fighters.pointOf(body);
		return !this.fighters
			.inFightWith(body)
			.some(
				(other) =>
					other.setup.team !== body.setup.team && distance(here, this.fighters.pointOf(other)) < NEARBY,
			);
	}

	/** On the way to someone who is down, with empty hands. */
	private isGoingToSave(member: Member, { hands }: CrewDecision): boolean {
		if (hands !== undefined || this.fighters.isHolding(member.body.setup.id)) return false;
		return member.order.kind === "rescue" || (member.rescues && this.woundedNear(member.body) !== undefined);
	}

	private rallyLine(leader: Body, body: Body): string {
		const speed = body.stats.sprint + rallyOf(leader.stats.leadership);
		return "Rally · %s, %.1f studs a second".format(leader.setup.name, speed);
	}

	/** Out comes the gun when their orders allow it and there is somebody to point it at. */
	private chooseWeapon({ body, targetId, seen }: Member): void {
		const { fighter, policy, setup } = body;
		if (fighter.gun === undefined || fighter.encounter === 0 || fighter.spare !== undefined) return;
		// Only somebody who shot first, and only while they can be seen.
		const shotAt = policy === "return" && seen.some((rival) => this.combat.hasFired(rival.id));
		const allowed = policy === "will" || shotAt;
		const wanted = allowed && roundsLeft(fighter) > 0 && !this.fighters.isHolding(setup.id);
		const out = isGun(fighter.weapon);
		// A gun that is out stays out until the fight or the rounds are over.
		if (wanted && !out && (targetId !== undefined || shotAt || policy === "will")) this.combat.draw(setup.id, true);
		else if (!wanted && out && !this.fighters.isHolding(setup.id)) this.combat.draw(setup.id, false);
	}

	private useHands(member: Member, { hands, liftId }: CrewDecision): void {
		const { body, order } = member;
		let chore: Chore | undefined;
		if (hands === "take" && order.lootId !== undefined) chore = this.carry.takeChore(body, order.lootId);
		else if (hands === "lift") {
			const person = this.carry.personItem(liftId ?? order.allyId ?? "");
			if (person !== undefined) chore = this.carry.takeChore(body, person.id);
		} else if (hands === "deliver") chore = this.carry.loadChore(body);
		else if (hands === "recover") chore = this.carry.recoverChore(body);
		else if (hands === "drop") this.carry.forceDrop(body);
		this.hands.work(body, chore);
	}

	private turnRound(member: Member): void {
		const { point, to } = member.order;
		if (to === undefined) return;
		const usual = member.order === member.standing;
		const order: CrewOrder = { kind: "patrol", point: to, to: point };
		if (usual) member.standing = order;
		member.order = order;
		member.route = undefined;
		member.blocked = false;
	}

	/** On a job, whoever took it on gets the Boss back on their feet. */
	private helpBoss(member: Member, now: number): boolean {
		const { body, order } = member;
		if (order.kind !== "rescue" || order.allyId !== bossId(body.setup.owner)) return false;
		const boss = body.setup.owner !== 0 ? this.fighters.get(bossId(body.setup.owner)) : undefined;
		const needed =
			boss !== undefined &&
			boss.fighter.downSince !== undefined &&
			!boss.returns &&
			boss.fighter.encounter === body.fighter.encounter;
		if (!needed) {
			this.setOrder(member, member.standing);
			this.mind.hurry(body.setup.owner);
			return false;
		}
		const at = this.fighters.pointOf(boss);
		const gap = distance(this.fighters.pointOf(body), at);
		this.carry.forceDrop(body);
		if (gap > HELP_REACH) {
			this.hands.work(body, undefined);
			const leader = this.leaderNear(body, true)!;
			this.report(member, this.rallyLine(leader, body), "");
			this.walk(member, at, now, leader);
			return true;
		}
		body.humanoid.MoveTo(body.root.Position);
		this.report(member, "Helping you up", "");
		this.hands.work(body, {
			key: `help:${boss.setup.id}`,
			label: "Help up",
			seconds: body.stats.helpSeconds,
			done: () => {
				this.fighters.recover(boss.setup.id, HELPED_HEALTH);
				body.proofs.set("responder", "the Boss");
			},
		});
		return true;
	}

	/** Their hands may have filled up in the moment it took to hear it. Nothing is dropped without a yes. */
	private obey(member: Member, order: CrewOrder, drop: boolean): void {
		const holds = this.carry.board.carriedBy(member.body.setup.id)?.id;
		const { kind } = order;
		const full = (kind === "cover" || kind === "collect" || kind === "rescue") && holds !== order.lootId;
		if (full && !drop && needsHands(kind, this.holding(member))) {
			member.heard = undefined;
			member.plan = undefined;
			this.showPlan(member);
			this.markOrder(member, member.order);
			this.refuse(member, "Hands full");
			return;
		}
		this.setOrder(member, order);
	}

	/** Somebody else was told to do this very thing, now or on the signal. */
	private takenBy(member: Member, { lootId, allyId, kind }: CrewOrder): string | undefined {
		if (kind !== "collect" && kind !== "rescue") return undefined;
		for (const other of this.fighters.alongside(member.body)) {
			const mate = this.members.get(other.setup.id);
			if (mate === undefined || mate === member) continue;
			const same = (each: CrewOrder | undefined) =>
				each?.kind === kind && each.lootId === lootId && each.allyId === allyId;
			if (same(mate.given) || same(mate.heard?.order) || same(mate.plan?.order)) return other.setup.name;
		}
		return undefined;
	}

	private setOrder(member: Member, order: CrewOrder): void {
		// Whatever they are told counts until it is done. Their usual thing leaves them free.
		member.given = order !== member.standing ? order : undefined;
		member.task = undefined;
		member.heard = undefined;
		this.begin(member, order);
		this.mind.hurry(member.body.setup.owner);
	}

	private begin(member: Member, order: CrewOrder): void {
		if (member.plan !== undefined && order !== member.plan.spot) {
			member.plan = undefined;
			this.showPlan(member);
		}
		member.thinkAt = 0;
		if (member.rest !== undefined) {
			giveProp(member.body.model, "none");
			member.body.record.SetAttribute(FighterAttribute.Eyes, undefined);
			this.voice.settle(member.body, undefined);
		}
		member.rest = undefined;
		member.order = order;
		member.misses = 0;
		member.stuck = 0;
		member.allyLeftVan = false;
		member.route = undefined;
		member.blocked = false;
		this.markOrder(member, order);
	}

	/** Where they are headed, for the marker on screen. */
	private markOrder(member: Member, order: CrewOrder): void {
		const following = order === member.standing || member.given === undefined || order.kind === "regroup";
		member.body.record.SetAttribute(FighterAttribute.OrderX, following ? undefined : order.point.x);
		member.body.record.SetAttribute(FighterAttribute.OrderZ, following ? undefined : order.point.z);
	}

	/** Why an order was not taken, long enough to be read. What they were doing goes on. */
	private refuse(member: Member, why: string): void {
		member.refused = { why, till: os.clock() + REFUSED_SECONDS };
		this.report(member, "", why);
	}

	private report(member: Member, status: string, problem: string): void {
		member.body.record.SetAttribute(FighterAttribute.Status, status.sub(1, MOST_TEXT));
		member.body.record.SetAttribute(FighterAttribute.Problem, problem.sub(1, MOST_TEXT));
	}

	private holding(member: Member): "nothing" | "loot" | "person" {
		const item = this.carry.board.carriedBy(member.body.setup.id);
		if (item === undefined) return "nothing";
		return item.kind === "person" ? "person" : "loot";
	}

	/** Loot this member's side is allowed to take. */
	private lootOptions(member: Member): Array<LootOption> {
		const { site, setup } = member.body;
		const out = new Array<LootOption>();
		for (const item of this.carry.board.all()) {
			if (item.district !== site || item.kind === "person" || item.team !== setup.team) continue;
			// Nobody is sent to stand below something that lies a floor higher.
			const floors = math.abs((item.position.y ?? 0) - (this.fighters.standingAt(member.body).y ?? 0));
			if (item.state !== "carried" && floors > OTHER_FLOOR) continue;
			out.push({ id: item.id, kind: item.kind as LootKind, position: item.position, state: item.state });
		}
		return out;
	}

	private allyOptions(body: Body): Array<AllyOption> {
		return this.fighters.alongside(body).map((other) => ({
			id: other.setup.id,
			name: other.setup.name,
			position: this.fighters.pointOf(other),
			// A Boss on a job can be helped up. In a raid they get up alone.
			down: other.fighter.downSince !== undefined && (other.setup.savable === true || !other.returns),
			sittingOut: other.fighter.sittingOut,
		}));
	}

	private look(member: Member): CrewView {
		const { body, order } = member;
		const now = os.clock();
		const here = this.fighters.pointOf(body);
		const eyes = body.root.Position.add(EYES);
		const inSight = this.onThisFloor(member, this.fighters.inFightWith(body))
			.filter((other) => canHurt(body.fighter, other.fighter))
			.map((other) => ({ id: other.setup.id, position: this.fighters.pointOf(other), other }))
			.filter((seen) => distance(here, seen.position) <= body.stats.sight)
			.filter((seen) => this.combat.clearLine(eyes, seen.other.root.Position.add(EYES)));
		inSight.sort((a, b) => distance(here, a.position) < distance(here, b.position));
		const rivals = this.inOrder(member, [...inSight], now);

		if (body.stats.markSeconds > 0) {
			const markedUntil = Workspace.GetServerTimeNow() + body.stats.markSeconds;
			for (const { other, position } of rivals) {
				if (distance(here, position) > body.stats.markRange) continue;
				other.record.SetAttribute(FighterAttribute.MarkOwner, body.setup.owner);
				other.record.SetAttribute(FighterAttribute.MarkUntil, markedUntil);
				other.record.SetAttribute(FighterAttribute.MarkAt, other.root.Position);
			}
		}

		const surprised = rivals.size() > 0 && now - member.sawAt > FORGETS_SECONDS;
		if (rivals.size() > 0) member.sawAt = now;
		member.seen = inSight.map((rival) => ({ id: rival.id, at: rival.position }));
		const style = body.stats.nature !== undefined ? CHARACTERS[body.stats.nature.trait].guard : undefined;
		const guards = member.defending && order === member.standing;
		if (surprised && body.fighter.encounter !== 0) {
			this.voice.react(body, "sees");
			// Whoever is on patrol comes to look, as they would for a bell.
			if (guards && style?.shouts === true) this.alert(this.otherGuards(member), rivals[0].position);
		}
		const partner = guards ? this.members.get(this.otherGuards(member)[0] ?? "") : undefined;
		const wronged = rivals.filter(({ other }) => other.struck.has(body.setup.team)).map(({ id }) => id);
		const teamwork = this.isMate(member);
		const weapon = WEAPONS[body.fighter.weapon];
		const van = body.rescueAt;
		const loose =
			member.defending && member.rest === undefined
				? this.carry.droppedNear(body.site, here, LOOSE_SIGHT)
				: undefined;
		const item = order.lootId !== undefined ? this.carry.board.get(order.lootId) : undefined;
		const allyBody = order.allyId !== undefined ? this.fighters.get(order.allyId) : undefined;
		const person = order.allyId !== undefined ? this.carry.personItem(order.allyId) : undefined;
		const ally = allyBody && {
			// An account name has no business on their card.
			name: allyBody.setup.isPlayer ? "the Boss" : allyBody.setup.name,
			position: this.fighters.pointOf(allyBody),
			down: allyBody.fighter.downSince !== undefined,
			sittingOut: allyBody.fighter.sittingOut,
			carriedByOther: person?.carrier !== undefined && person.carrier !== body.setup.id,
		};
		if (ally !== undefined && distance(ally.position, van) > VAN_REACH + 10) member.allyLeftVan = true;
		return {
			self: here,
			order,
			holding: this.holding(member),
			formation: this.formation(member),
			rivals,
			weaponRange: usefulRange(weapon),
			melee: weapon.type === "melee",
			van,
			vanReach: body.stats.vanReach,
			vanFull: this.carry.isFull(body),
			loot: item && { position: item.position, state: item.state, mine: item.carrier === body.setup.id },
			ally,
			allyLeftVan: member.allyLeftVan,
			routeBlocked: member.blocked,
			teamwork,
			between: order.kind === "protect" ? this.between(ally?.position, order.targetId, rivals) : undefined,
			focus: order.targetId ?? this.shooterIn(member) ?? member.targetId,
			shield: !teamwork && body.stats.protects ? this.shieldFor(body, rivals) : undefined,
			guarding: guards && member.floor === 0,
			style: guards ? style : undefined,
			stand: guards && style !== undefined ? this.standOf(member, style.stands, partner, now) : undefined,
			friend: partner !== undefined ? this.fighters.pointOf(partner.body) : undefined,
			shared: partner?.targetId,
			wronged: new Set(wronged),
			stirred: now - body.struckAt < STIRRED_SECONDS,
			thieves: rivals.filter((seen) => this.fighters.isHolding(seen.id)).map((seen) => seen.position),
			loose: loose?.position,
			alarm: this.alarmFor(member, here),
			wounded: member.defending && member.rescues ? this.woundedNear(body) : undefined,
		};
	}

	/** Nobody swings at somebody over their head. A guard on patrol takes the stairs instead. */
	private onThisFloor(member: Member, others: Array<Body>): Array<Body> {
		const { body, standing } = member;
		if (!this.storeys.has(body.site)) return others;
		const height = (other: Body) => other.root.Position.Y - body.root.Position.Y;
		const here = others.filter((other) => math.abs(height(other)) < OTHER_FLOOR);
		const there = others.find((other) => !here.includes(other) && canHurt(body.fighter, other.fighter));
		const free = standing.kind === "patrol" && !here.some((other) => canHurt(body.fighter, other.fighter));
		if (there !== undefined && free) {
			member.alarm = this.fighters.pointOf(there);
			member.alarmFloor = this.floorOf(there);
			member.alarmUntil = os.clock() + ALARM_SECONDS;
		}
		return here;
	}

	/** The height of the floor somebody stands on. */
	private floorOf({ root }: Body): number {
		const floor = root.Position.Y - 3;
		return floor < 2 ? 0 : floor;
	}

	/** The other one on this side who has a post and is on their feet. */
	private otherGuards({ body }: Member): Array<string> {
		return this.fighters
			.alongside(body)
			.filter((other) => other !== body && isUp(other.fighter) && this.members.get(other.setup.id)?.defending)
			.map((other) => other.setup.id);
	}

	/** Where they like to stand. Looked up once, except for whoever keeps an eye on the Boss. */
	private standOf(member: Member, stands: Stands, partner: Member | undefined, now: number): Point | undefined {
		const { body, floor, standing } = member;
		// Nobody moves about on a perch, or away from the way they walk.
		if (stands === "post" || floor !== 0 || standing.kind !== "hold") return undefined;
		const { stand } = member;
		if (stand !== undefined && stand.post === standing.point && (stands !== "boss" || now < stand.again))
			return stand.at;
		const post = standing.point;
		const probes = stand?.post === post ? stand.probes : this.probesRound(body, post);
		const boss = this.fighters.get(bossId(body.setup.owner));
		let about: Point | undefined;
		if (stands === "boss" && boss !== undefined && boss.site === body.site && isUp(boss.fighter))
			about = boss.fighter.encounter === body.fighter.encounter ? this.fighters.pointOf(boss) : undefined;
		else if (stands === "away") about = partner?.standing.point;
		else if (stands === "goods") about = this.carry.dearestNear(body.site, post);
		const at = standAt(probes[0], probes, stands, about);
		member.stand = { post, probes, at, again: now + LOOKS_FOR_BOSS_SECONDS };
		return at;
	}

	/** The post itself first, then every place round it that can be reached in a straight line. */
	private probesRound(body: Body, post: Point): ReadonlyArray<Probe> {
		const { Y } = body.root.Position;
		const params = this.combat.sceneryOnly();
		const from = new Vector3(post.x, Y, post.z);
		const probe = (at: Point): Probe => {
			let shelter = 0;
			for (let turn = 0; turn < 8; turn++) {
				const way = CFrame.Angles(0, (turn * math.pi) / 4, 0).LookVector.mul(SHELTER_REACH);
				if (Workspace.Raycast(new Vector3(at.x, Y, at.z), way, params) !== undefined) shelter += 1;
			}
			return { at, shelter };
		};
		const out = [probe(post)];
		for (const at of placesRound(post)) if (this.laneClear(from, new Vector3(at.x, Y, at.z))) out.push(probe(at));
		return out;
	}

	/** Whoever only shoots back looks for the one who shot. */
	private shooterIn({ body, seen }: Member): string | undefined {
		if (body.policy !== "return" || !isGun(body.fighter.weapon)) return undefined;
		return seen.find((rival) => this.combat.hasFired(rival.id))?.id;
	}

	/** In front of them, on the side the danger comes from. */
	private between(
		at: Point | undefined,
		targetId: string | undefined,
		rivals: CrewView["rivals"],
	): Point | undefined {
		const threat = rivals.find((rival) => rival.id === targetId);
		if (at === undefined || threat === undefined) return at;
		const gap = math.max(1, distance(threat.position, at));
		const share = math.min(0.6, SHIELD_GAP / gap);
		return {
			x: at.x + (threat.position.x - at.x) * share,
			z: at.z + (threat.position.z - at.z) * share,
		};
	}

	/** Between a teammate with full hands and the nearest rival who could reach them. */
	private shieldFor(body: Body, rivals: CrewView["rivals"]): Point | undefined {
		for (const other of this.fighters.alongside(body)) {
			if (other === body || !isUp(other.fighter) || !this.fighters.isHolding(other.setup.id)) continue;
			const at = this.fighters.pointOf(other);
			const threat = rivals.find((rival) => distance(rival.position, at) <= THREAT_REACH);
			if (threat === undefined) continue;
			const gap = math.max(1, distance(threat.position, at));
			const share = math.min(0.6, SHIELD_GAP / gap);
			return {
				x: at.x + (threat.position.x - at.x) * share,
				z: at.z + (threat.position.z - at.z) * share,
			};
		}
		return undefined;
	}

	private alarmFor(member: Member, here: Point): Point | undefined {
		if (member.alarm === undefined) return undefined;
		const there = math.abs(this.floorOf(member.body) - member.alarmFloor) < OTHER_FLOOR;
		if (os.clock() > member.alarmUntil || (there && distance(here, member.alarm) < ALARM_REACH))
			member.alarm = undefined;
		return member.alarm;
	}

	/** The nearest teammate who is down and in nobody's arms. */
	private woundedNear(body: Body): CrewView["wounded"] {
		const here = this.fighters.pointOf(body);
		let best: CrewView["wounded"];
		for (const other of this.fighters.alongside(body)) {
			if (other.fighter.downSince === undefined || other.setup.savable !== true) continue;
			const item = this.carry.personItem(other.setup.id);
			if (item === undefined || item.carrier !== undefined) continue;
			const position = this.fighters.pointOf(other);
			if (best !== undefined && distance(here, position) >= distance(here, best.position)) continue;
			best = { id: other.setup.id, name: other.setup.isPlayer ? "the Boss" : other.setup.name, position };
		}
		return best;
	}

	/** Beside the Boss, out of the way of the camera behind them, unless a wall is there. */
	private formation(member: Member): Point {
		const { body } = member;
		const boss = body.setup.owner !== 0 ? this.fighters.get(bossId(body.setup.owner)) : undefined;
		if (boss === undefined) return this.fighters.pointOf(body);
		// Behind a car, and never in it.
		const drives = boss.root.GetAttribute(DRIVE_TOP) !== undefined;
		if (!drives && this.quiet.has(body.setup.owner)) return this.behindBoss(member, boss);
		if (!drives && member.spot !== undefined && this.isMate(member)) return this.besideBoss(member, boss);
		const [side, behind] = drives ? [member.side * CAR_SIDE, CAR_BEHIND] : [member.side, FOLLOW_BEHIND];
		const spot = boss.root.CFrame.mul(new CFrame(side, 0, behind)).Position;
		const target = this.combat.clearLine(boss.root.Position, spot) ? spot : boss.root.Position;
		return { x: target.X, z: target.Z };
	}

	/** As if on a short rope: they come along once it is tight, and never get in front. */
	private behindBoss({ body }: Member, boss: Body): Point {
		const length = QUIET_BEHIND + (body.setup.slot - 1) * QUIET_APART;
		const [from, at] = [this.fighters.pointOf(body), this.fighters.pointOf(boss)];
		const gap = distance(from, at);
		if (gap <= length) return from;
		const share = length / gap;
		return { x: at.x + (from.x - at.x) * share, z: at.z + (from.z - at.z) * share };
	}

	/** Their own place near the Boss. Where there is no room beside, they go in single file. */
	private besideBoss(member: Member, boss: Body): Point {
		const { body, spot } = member;
		const { Position } = boss.root;
		const open = this.combat.clearLine(Position, new Vector3(spot!.x, Position.Y, spot!.z));
		const { LookVector } = boss.root.CFrame;
		const behind = 3.5 + body.setup.slot * 1.8;
		const place = open ? spot! : { x: Position.X - LookVector.X * behind, z: Position.Z - LookVector.Z * behind };
		return keepApart(place, this.fighters.pointOf(body), this.friendsNear(member, place));
	}

	/** Where the others on this side stand, near a certain place. */
	private friendsNear({ body }: Member, near: Point, reach = NEAR_FRIENDS): Array<Point> {
		const out = new Array<Point>();
		for (const other of this.fighters.alongside(body)) {
			if (other === body || !isUp(other.fighter)) continue;
			const at = this.fighters.pointOf(other);
			if (distance(at, near) < reach) out.push(at);
		}
		return out;
	}

	private fight(member: Member, targetId: string | undefined, now: number): void {
		// Somebody already in the thick of it does not need to look twice at the next one.
		const engaged = now - member.foughtAt < STILL_FIGHTING;
		if (targetId !== undefined) member.foughtAt = now;
		if (targetId !== member.targetId) {
			member.targetId = targetId;
			if (!engaged) {
				member.targetSince = now;
				if (targetId !== undefined) sizeUp(member.mind, now, member.body.stats.manner);
			}
			member.aimSince = undefined;
		}
		const { body } = member;
		const target = targetId !== undefined ? this.fighters.get(targetId) : undefined;
		if (target === undefined || this.fighters.isHolding(body.setup.id)) {
			member.mind.guardUntil = 0;
			if (body.fighter.stance.guarding) this.combat.guard(body.setup.id, false);
			return;
		}
		if (now - member.targetSince < body.stats.reaction) return;
		if (isGun(body.fighter.weapon)) this.shootAt(member, target, now);
		else this.duel(member, target, now);
	}

	/** Everyone sees the gun come up before it goes off, and a hit in that time spoils the shot. */
	private shootAt(member: Member, target: Body, now: number): void {
		const { body } = member;
		if (now < member.nextAttackAt || body.fighter.reloadEndsAt !== undefined) return;
		if (member.aimSince !== undefined && body.struckAt > member.aimSince) {
			member.aimSince = undefined;
			member.nextAttackAt = now + 0.4;
			return;
		}
		// Two guns going off together leave nobody a chance.
		if (member.aimSince === undefined && !member.hasTurn && body.setup.owner === 0) return;
		if (member.aimSince === undefined) {
			member.aimSince = now;
			this.combat.takeAim(body, target.root.Position, AIM_CUE_SECONDS);
			return;
		}
		if (now - member.aimSince < AIM_CUE_SECONDS) return;
		if (body.policy === "return" && !this.combat.hasFired(target.setup.id)) return;
		member.aimSince = undefined;
		const flinching = now - body.struckAt < CREW_FLINCH_SECONDS;
		// With the lamps out everybody shoots at a voice.
		const blind = this.combat.isDark(target.root.Position) ? IN_THE_DARK : 1;
		const cone = (body.stats.aimDegrees + (flinching ? body.stats.flinchDegrees : 0)) * blind;
		this.combat.shoot(body.setup.id, target.root.Position, cone);
		member.nextAttackAt = now + (WEAPONS[body.fighter.weapon] as GunWeapon).interval;
	}

	/**
	 * Up close, people keep their distance, circle, and step in to strike,
	 * instead of walking into each other.
	 */
	private footwork(member: Member, { goal, hands }: CrewDecision, now: number): Point {
		const { body, mind } = member;
		const { fighter } = body;
		const { humanoid } = body;
		// Told to stay, they fight from where they are.
		if (member.given?.kind === "hold" && member.given === member.order) return goal;
		// Nor does anybody dance away from what they are lifting. Their partner is there for that.
		if (hands === "take") return goal;
		const target = member.targetId !== undefined ? this.fighters.get(member.targetId) : undefined;
		const here = this.fighters.pointOf(body);
		const there = target !== undefined ? this.fighters.pointOf(target) : undefined;
		// Only when they came here to fight, not when they are on their way somewhere.
		const fighting =
			there !== undefined && !isGun(fighter.weapon) && isUp(fighter) && distance(goal, there) < FIGHTING_REACH;
		if (humanoid.AutoRotate === fighting) humanoid.AutoRotate = !fighting;
		if (!fighting || target === undefined || there === undefined) return goal;
		const theirs = target.fighter.weapon;
		const reach = MELEE[fighter.melee].reach;
		const resting = now < mind.nextAt - STEP_IN_SECONDS;
		// Whoever has to wait keeps their distance, and keeps moving.
		const waits = member.shares && !member.hasTurn;
		const close = resting && !isGun(theirs) ? MELEE[theirs].reach + 0.8 : reach * 0.7;
		const range = waits ? WAITS_AT : close;
		const gap = math.max(0.5, distance(here, there));
		if (gap > range + 4) return goal;
		if (now >= member.turnsAt) {
			member.circling = math.random() < 0.5 ? 1 : -1;
			member.turnsAt = now + 1.2 + math.random() * 1.6;
		}
		const angle =
			math.atan2(here.z - there.z, here.x - there.x) + member.circling * (resting || waits ? 0.35 : 0.1);
		// Everyone comes from a side of their own, and nobody ends up inside a friend.
		const friends = this.friendsNear(member, there, waits ? WAITING_FRIENDS : NEAR_FRIENDS);
		const { nature } = body.stats;
		if (nature !== undefined && CHARACTERS[nature.trait].flanks === true) {
			// Round to where they are not looking, step by step.
			const { LookVector } = target.root.CFrame;
			const mine = math.atan2(here.z - there.z, here.x - there.x);
			const back = math.atan2(-LookVector.Z, -LookVector.X) - mine;
			const short = math.atan2(math.sin(back), math.cos(back));
			const round = math.clamp(short, -ROUND_AT_ONCE, ROUND_AT_ONCE);
			return keepApart(aroundTarget(there, here, range, friends, round), here, friends);
		}
		const aside = waits ? this.outOfTheWay(target, here, there) : this.awayFromBoss(member, there);
		if (aside !== undefined) {
			// Round to the far side and a step back, so that their fight moves away from the Boss's.
			const mine = math.atan2(here.z - there.z, here.x - there.x);
			const short = math.atan2(math.sin(aside - mine), math.cos(aside - mine));
			const round = math.clamp(short, -ROUND_AT_ONCE, ROUND_AT_ONCE);
			return keepApart(aroundTarget(there, here, resting ? range + 2 : range, friends, round), here, friends);
		}
		const turn = angle - math.atan2(here.z - there.z, here.x - there.x);
		return keepApart(aroundTarget(there, here, range, friends, turn), here, friends);
	}

	/** Whoever waits does not do it between a player and their camera. They go round to where they can be seen. */
	private outOfTheWay(target: Body, here: Point, there: Point): number | undefined {
		const look = this.cameraOf(target)?.LookVector;
		if (look === undefined || math.abs(look.X) + math.abs(look.Z) < 0.1) return undefined;
		const back = math.atan2(-look.Z, -look.X);
		const off = math.atan2(here.z - there.z, here.x - there.x) - back;
		const gap = math.atan2(math.sin(off), math.cos(off));
		return math.abs(gap) < BEHIND ? back + (gap >= 0 ? BEHIND : -BEHIND) * 1.3 : undefined;
	}

	/** For a crew fighting close to their Boss: which way is away from them. */
	private awayFromBoss(member: Member, there: Point): number | undefined {
		if (!this.isMate(member)) return undefined;
		const boss = this.fighters.get(bossId(member.body.setup.owner));
		if (boss === undefined || !isUp(boss.fighter) || this.foeOf(boss, os.clock()) === member.targetId)
			return undefined;
		const at = this.fighters.pointOf(boss);
		return distance(at, there) <= MAKES_ROOM ? math.atan2(there.z - at.z, there.x - at.x) : undefined;
	}

	private duel(member: Member, target: Body, now: number): void {
		const { body, mind } = member;
		const { fighter, setup, stats } = body;
		const away = body.root.Position.sub(target.root.Position).mul(FLAT);
		this.combat.face(body, away.mul(-1), 0.995);
		const theirs = target.fighter;
		const move = think(mind, {
			now,
			gap: away.Magnitude,
			reach: MELEE[fighter.melee].reach - 0.4,
			theirReach: isGun(theirs.weapon) ? 0 : MELEE[theirs.melee].reach,
			me: fighter.stance,
			them: isGun(theirs.weapon) || this.fighters.isHolding(target.setup.id) ? undefined : theirs.stance,
			facingMe: away.Magnitude < 0.1 || target.root.CFrame.LookVector.Dot(away.Unit) > 0.5,
			reaction: stats.reaction,
			struckAgo: now - body.struckAt,
			patience: member.patience,
			manner: stats.manner,
			turn: member.hasTurn,
			shielded: fighter.weapon === "lid",
			roll: () => math.random(),
		});
		if (move.guard !== fighter.stance.guarding) this.combat.guard(setup.id, move.guard);
		if (member.shares && !member.hasTurn && !move.guard && now >= member.tauntsAt) {
			// Nobody just stands there and waits.
			if (member.tauntsAt > 0) this.voice.show(body, "posing", 1.1);
			member.tauntsAt = now + TAUNTS_EVERY * (0.7 + math.random());
		}
		if (move.step === true) {
			// To one side, and a little back.
			const side = away.Unit.Cross(Vector3.yAxis).mul(math.random() < 0.5 ? 1 : -1);
			this.combat.sidestep(setup.id, side.add(away.Unit.mul(0.5)));
		} else if (move.strike !== undefined) {
			// Only a punch that arrives has taught anything. After a miss the next one is just as slow.
			if (member.lessons > 0 && (body.metAt > member.lessonAt || member.lessons >= MOST_LESSONS))
				member.teaches = false;
			const teaches = member.teaches && target.setup.isPlayer;
			const usual = CREW_WARNING_SECONDS + (this.isInView(body, target) ? 0 : UNSEEN_WARNING_SECONDS);
			const warning = teaches ? LESSON_SECONDS : usual;
			const verdict = this.combat.strike(
				setup.id,
				teaches ? "light" : move.strike,
				warning,
				teaches || undefined,
				target.setup.id,
			);
			if (teaches && verdict === "ok") {
				member.lessons += 1;
				member.lessonAt = now;
			}
		}
	}

	private walk(member: Member, goal: Point, now: number, leader?: Body): void {
		const { body } = member;
		const { root, humanoid } = body;
		const here = this.fighters.pointOf(body);
		const gap = distance(here, goal);
		const height = this.floorAt(member, goal);
		const wrongFloor = math.abs(root.Position.Y - 3 - height) > (this.storeys.has(body.site) ? 2 : 5);
		if (gap < 1.5 && !wrongFloor) {
			humanoid.MoveTo(root.Position);
			member.route = undefined;
			member.blocked = false;
			member.movedAt = now;
			member.stuck = 0;
			body.hurrying = false;
			this.lookAround(member, now);
			return;
		}
		if (distance(here, member.movedFrom) > 1 || humanoid.WalkSpeed === 0) {
			member.movedFrom = here;
			member.movedAt = now;
		}
		const stuck = now - member.movedAt > body.stats.rerouteSeconds;
		const { rest } = member;
		const quiet = this.quiet.has(body.setup.owner);
		// Nobody is rallied on tiptoe: every rival would hear it.
		const rallied = quiet ? undefined : leader;
		const boost = rallied !== undefined ? rallyOf(rallied.stats.leadership) : 0;
		const hurries = quiet ? this.bossRuns(body) : gap > 14;
		const running = rest === undefined && (hurries || rallied !== undefined);
		body.hurrying = running && humanoid.AutoRotate;
		const usual = running ? body.stats.sprint : quiet ? WALK_SPEED : WALK_SPEED + 2;
		const strolls = rest !== undefined ? rest.pace : usual;
		const pace = !humanoid.AutoRotate ? CIRCLING_SPEED : strolls;
		if (pace !== body.pace || boost !== body.boost) {
			body.pace = pace;
			body.boost = boost;
			this.fighters.refresh(body.setup.id);
		}
		const target = new Vector3(goal.x, root.Position.Y, goal.z);
		// A careful one looks for shelter first, even when the straight way is open.
		const undecided = member.sheltered !== member.order;
		const careful = gap > CAREFUL_FROM && this.isCareful(member) && (undecided || member.route !== undefined);
		if (!stuck && !wrongFloor && !careful && this.laneClear(root.Position, target)) {
			member.route = undefined;
			member.blocked = false;
			humanoid.MoveTo(target);
			return;
		}
		const stale =
			(member.misses === 1 && now - member.routeAt > body.stats.rerouteSeconds) ||
			member.routeGoal === undefined ||
			distance(member.routeGoal, goal) > 4 ||
			now - member.routeAt > (careful ? STAYS_ON_WAY_SECONDS : REPATH_SECONDS);
		if (stale && !member.thinking) this.plan(member, goal, height, now);
		const route = member.route;
		if (route === undefined) return;
		if (stuck) this.unstick(member, route, now);
		while (member.routeStep < route.size() - 1) {
			const step = route[member.routeStep];
			if (distance(here, { x: step.X, z: step.Z }) > 2.5) break;
			member.routeStep++;
		}
		humanoid.MoveTo(route[member.routeStep]);
	}

	private bossRuns({ setup }: Body): boolean {
		const boss = this.fighters.get(bossId(setup.owner));
		return boss !== undefined && boss.root.AssemblyLinearVelocity.mul(FLAT).Magnitude > WALK_SPEED + 2;
	}

	/** With nothing to do, they keep an eye on the side the Boss is not looking at. */
	private lookAround(member: Member, now: number): void {
		const { body, order, rest } = member;
		if (rest?.facing !== undefined) {
			const angle = math.rad(rest.facing);
			this.combat.face(body, new Vector3(math.sin(angle), 0, -math.cos(angle)));
			return;
		}
		if (order.kind !== "regroup" || member.spot === undefined || now - member.foughtAt < 2) return;
		const boss = this.fighters.get(bossId(body.setup.owner));
		if (boss === undefined || boss.root.AssemblyLinearVelocity.Magnitude > 1) return;
		const out = body.root.Position.sub(boss.root.Position).mul(FLAT);
		if (out.Magnitude > 1) this.combat.face(body, out, 0.5);
	}

	/** Whether they care which way they take, more than how long it is. */
	private isCareful(member: Member): boolean {
		const { body, order, seen } = member;
		const way = body.stats.nature !== undefined ? CHARACTERS[body.stats.nature.trait].way : undefined;
		if (way === "apart") return order.kind === "collect" && this.partnerOf(member) !== undefined;
		if (way !== "sheltered" || seen.size() === 0) return false;
		return order.kind === "collect" || order.kind === "rescue";
	}

	/** The other one who came along, or else the Boss. */
	private partnerOf({ body }: Member): Body | undefined {
		const others = this.fighters.alongside(body).filter((other) => other !== body && isUp(other.fighter));
		return others.find((other) => !other.setup.isPlayer) ?? others[0];
	}

	/** Wedged against something: a step aside in a fight, where everybody would see more. Elsewhere onto the route. */
	private unstick(member: Member, route: ReadonlyArray<Vector3>, now: number): void {
		const { root, model, humanoid, fighter } = member.body;
		member.stuck += 1;
		const watched = fighter.encounter !== 0 && member.seen.size() > 0;
		if (watched || (fighter.encounter !== 0 && member.stuck < GIVES_UP_AFTER)) {
			// Never through a wall while a rival looks on. After enough tries the work is somebody else's.
			if (member.stuck >= GIVES_UP_AFTER) member.blocked = true;
			humanoid.Jump = true;
			member.route = undefined;
			member.routeGoal = undefined;
			member.movedAt = now;
			return;
		}
		const free = route.find((step) => step.sub(root.Position).mul(new Vector3(1, 0, 1)).Magnitude > 4);
		if (free !== undefined) model.PivotTo(new CFrame(free.X, free.Y + 3.2, free.Z).mul(root.CFrame.Rotation));
		member.movedAt = now;
	}

	/** Wide enough for shoulders, at knee height so low cover counts. The middle too: a barrel fits between shoulders. */
	private laneClear(from: Vector3, to: Vector3): boolean {
		const along = to.sub(from);
		const side = along.Unit.Cross(Vector3.yAxis).mul(1.6);
		const params = this.combat.sceneryOnly();
		for (const offset of [Vector3.zero, side, side.mul(-1)]) {
			if (Workspace.Raycast(from.add(KNEES).add(offset), along, params) !== undefined) return false;
		}
		return true;
	}

	/** Only a guard's own post can be upstairs, unless the whole place has more than one floor. */
	private floorAt(member: Member, goal: Point): number {
		const { alarm, alarmFloor, body, floor, order, rest, standing } = member;
		if (rest?.floor !== undefined) return rest.floor;
		if (distance(goal, standing.point) < 0.1) return floor;
		if (!this.storeys.has(body.site)) return 0;
		if (alarm !== undefined && distance(goal, alarm) < 1) return alarmFloor;
		if (distance(goal, order.point) < 0.1 && order.floor !== undefined) return order.floor;
		// Otherwise it is about somebody, and they go where those are.
		let nearest: Body | undefined;
		let gap = ON_THEIR_FLOOR;
		for (const other of [...this.fighters.alongside(body), ...this.fighters.inFightWith(body)]) {
			const away = distance(goal, this.fighters.pointOf(other));
			if (other === body || away >= gap) continue;
			nearest = other;
			gap = away;
		}
		return nearest !== undefined ? this.floorOf(nearest) : order === standing ? floor : 0;
	}

	private plan(member: Member, goal: Point, height: number, now: number): void {
		member.thinking = true;
		member.routeGoal = goal;
		member.routeAt = now;
		const from = member.body.root.Position;
		const order = member.order;
		task.spawn(() => {
			const to = new Vector3(goal.x, height + 1, goal.z);
			// Once for each errand. Thinking about it again halfway only sends them back and forth.
			const looks = this.isCareful(member) && member.sheltered !== member.order;
			member.sheltered = member.order;
			const route = looks ? this.roundabout(member, from, to) : findWay(from, to);
			member.thinking = false;
			// A newer order makes this answer meaningless.
			if (member.order !== order) return;
			if (route !== undefined) {
				member.misses = 0;
				member.route = route;
				member.routeStep = math.min(1, member.route.size() - 1);
				member.blocked = false;
			} else {
				// One more try by whatever way is open by then, and only then is the order hopeless.
				member.misses += 1;
				member.route = undefined;
				member.blocked = member.misses >= 2;
			}
		});
	}

	/** Straight there, or round by either side: whichever shows them least, or keeps them to themselves. */
	private roundabout(member: Member, from: Vector3, to: Vector3): Array<Vector3> | undefined {
		const straight = findWay(from, to);
		if (straight === undefined) return undefined;
		const middle = from.add(to).div(2);
		const along = to.sub(from).mul(FLAT);
		if (along.Magnitude < CAREFUL_FROM) return straight;
		const aside = along.Unit.Cross(Vector3.yAxis).mul(math.min(ROUND_BY, along.Magnitude * 0.45));
		const ways = [straight];
		for (const way of [1, -1]) {
			const corner = middle.add(aside.mul(way));
			const first = findWay(from, corner);
			const second = first !== undefined ? findWay(corner, to) : undefined;
			if (first !== undefined && second !== undefined) ways.push([...first, ...second]);
		}
		const flat = ways.map((way) => way.map((step) => ({ x: step.X, z: step.Z })));
		const partner = this.partnerOf(member);
		if (member.body.stats.nature?.trait === "loner" && partner !== undefined)
			return ways[apart(flat, this.fighters.pointOf(partner))];
		const height = from.Y;
		const sees = (threat: Threat, step: Point) =>
			this.combat.clearLine(new Vector3(threat.at.x, height, threat.at.z), new Vector3(step.x, height, step.z));
		return ways[sheltered(flat, member.seen, sees)];
	}
}
