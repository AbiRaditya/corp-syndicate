/** Crew and guards: their eyes, legs and hands. What to do comes from crewBrain. */

import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { Body, FighterService, Loadout } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { createCrewModel, Dress } from "server/world/CrewModels";
import { distance, LootKind, Point } from "shared/carry/carryRules";
import { canHurt, isUp, roundsLeft } from "shared/combat/combatRules";
import { GunWeapon, isGun, MELEE, usefulRange, WeaponId, WEAPONS } from "shared/combat/weapons";
import {
	AIM_CUE_SECONDS,
	CREW_FLINCH_SECONDS,
	CREW_WARNING_SECONDS,
	LEADER_REACH,
	VAN_REACH,
	WALK_SPEED,
} from "shared/config/balance";
import { CrewDecision, CrewView, decide } from "shared/crew/crewBrain";
import { DuelMind, newMind, think } from "shared/crew/meleeBrain";
import { AllyOption, CrewOrder, describeOrder, LootOption, orderFromPoint } from "shared/crew/orders";
import { CrewStats, NORMAL_STATS } from "shared/family/crewTraits";
import { MIDDLE, orderDelayBeside, rallyOf } from "shared/family/people/attributes";
import { FighterAttribute, MOST_TEXT } from "shared/tags";
import { DRIVE_TOP } from "shared/sim/driving";

const PathfindingService = game.GetService("PathfindingService");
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
const FOLLOW_ASIDE = 5.5;
const FOLLOW_BEHIND = 2;
const CAR_BEHIND = 12;
const CAR_SIDE = 1.2;
/** Helped up, but not healed. */
const HELPED_HEALTH = 50;
/** How far a guard notices dropped loot. */
const LOOSE_SIGHT = 45;
/** A bell is worth looking into for this long, or until someone gets there. */
const ALARM_SECONDS = 14;
/** How often somebody decides what to do, and somebody with no rival near. */
const THINK_SECONDS = 0.15;
const ALONE_SECONDS = 0.4;
const NEARBY = 90;
/** At most this share of everyone in one frame. */
const TURN_SHARE = 0.2;
const ALARM_REACH = 8;

interface Member {
	readonly body: Body;
	readonly side: number;
	/** What they do when nobody has told them anything: follow, or guard a post. */
	standing: CrewOrder;
	/** Height of the floor their post is on. */
	floor: number;
	/** On the defending side of a raid. */
	defending: boolean;
	order: CrewOrder;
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
	heard: { readonly order: CrewOrder; readonly at: number } | undefined;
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
	/** Lets a place give its own meaning to a spot. Returns what the recruit answers, or nothing. */
	public onPointed: (body: Body, point: Point) => string | undefined = () => undefined;
	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly combat: CombatService,
		private readonly hands: HandsService,
	) {
		this.folder = new Instance("Folder");
		this.folder.Name = "Crew";
		this.folder.Parent = Workspace;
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
		body.stats = setup.stats ?? NORMAL_STATS;
		const standing = usualOrder(setup.at, setup.post, setup.patrolTo);
		this.members.set(setup.id, {
			body,
			side: setup.slot === 1 ? FOLLOW_ASIDE : -FOLLOW_ASIDE,
			standing,
			floor,
			defending: false,
			order: standing,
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
			alarmUntil: 0,
			movedFrom: setup.at,
			movedAt: os.clock(),
			thinkAt: 0,
		});
	}

	public dismiss(id: string): void {
		this.wanted.delete(id);
		this.members.delete(id);
		this.fighters.remove(id);
	}

	/** The Boss points somewhere; work out what that means for this recruit. */
	public order(id: string, point: Point): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		if (!isUp(member.body.fighter)) {
			this.report(member, "", "Can't take orders right now");
			return;
		}
		const special = this.onPointed(member.body, point);
		if (special !== undefined) {
			this.report(member, special, "");
			return;
		}
		const loot = this.lootOptions(member);
		const allies = this.allyOptions(member.body);
		const order = orderFromPoint(member.body.setup.id, point, loot, allies);
		const holdingLoot = this.holding(member) === "loot";
		// They nod at once, and get going a moment later. Sooner beside a good leader.
		const leader = this.leaderNear(member.body, false);
		const delay = orderDelayBeside(leader?.stats.leadership ?? MIDDLE);
		member.heard = { order, at: os.clock() + delay };
		this.markOrder(member, order);
		this.report(member, `On it: ${describeOrder(order, loot, allies, holdingLoot)}`, "");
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
		this.setOrder(member, member.standing);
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

	/** Go to a place and stay there, unless already told to. */
	public goHold(id: string, at: Point): void {
		const member = this.members.get(id);
		if (member === undefined || (member.order.kind === "hold" && distance(member.order.point, at) < 1)) return;
		this.setOrder(member, { kind: "hold", point: at });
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
	public alert(ids: ReadonlyArray<string>, at: Point): void {
		for (const id of ids) {
			const member = this.members.get(id);
			if (member === undefined) continue;
			member.alarm = at;
			member.thinkAt = 0;
			member.alarmUntil = os.clock() + ALARM_SECONDS;
		}
	}

	/** Call it every frame: everyone has a turn of their own, so they never all think at once. */
	public step(): void {
		const now = os.clock();
		const most = this.members.size() * TURN_SHARE + 2;
		let turns = 0;
		for (const [, member] of this.members) {
			if (!isUp(member.body.fighter) || now < member.thinkAt) continue;
			// Whoever falls in step with too many others waits a frame or two, and keeps that turn from then on.
			turns += 1;
			if (turns > most) break;
			member.thinkAt = now + (this.isAlone(member) ? ALONE_SECONDS : THINK_SECONDS);
			const { heard } = member;
			if (heard !== undefined && now >= heard.at) this.setOrder(member, heard.order);
			if (this.helpBoss(member, now)) continue;
			this.chooseWeapon(member);
			const view = this.look(member);
			const decision = decide(view);
			this.useHands(member, decision);
			if (decision.turn === true) this.turnRound(member);

			this.fight(member, decision.attackId, now);
			const saving = decision.goal !== view.self && this.isGoingToSave(member, decision);
			const leader = saving ? this.leaderNear(member.body, true) : undefined;
			this.walk(member, this.footwork(member, decision, now), now, leader);
			const status = leader !== undefined ? this.rallyLine(leader, member.body) : decision.status;
			if (member.body.setup.owner !== 0) this.report(member, status, decision.problem ?? "");
			// A rival is done when it is loaded, not when he starts. A recruit finishes loading by himself.
			const loading = decision.hands === "deliver" && member.body.setup.owner === 0;
			if (decision.finished === true && !loading) this.setOrder(member, member.standing);
		}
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
	private chooseWeapon({ body, targetId }: Member): void {
		const { fighter, policy, setup } = body;
		if (fighter.gun === undefined || fighter.encounter === 0) return;
		const allowed = policy === "will" || (policy === "return" && this.combat.wasFiredUpon(body));
		const wanted = allowed && roundsLeft(fighter) > 0 && !this.fighters.isHolding(setup.id);
		const out = isGun(fighter.weapon);
		// A gun that is out stays out until the fight or the rounds are over.
		if (wanted && !out && (targetId !== undefined || policy === "will")) this.combat.draw(setup.id, true);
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

	/** On a job, the nearest teammate still standing drops everything to help the Boss up. */
	private helpBoss(member: Member, now: number): boolean {
		const { body } = member;
		const boss = body.setup.owner !== 0 ? this.fighters.get(bossId(body.setup.owner)) : undefined;
		const needed =
			boss !== undefined &&
			boss.fighter.downSince !== undefined &&
			!boss.returns &&
			boss.fighter.encounter === body.fighter.encounter;
		if (!needed) return false;
		const at = this.fighters.pointOf(boss);
		const gap = distance(this.fighters.pointOf(body), at);
		for (const other of this.fighters.alongside(body)) {
			if (other === body || other === boss || !isUp(other.fighter)) continue;
			if (distance(this.fighters.pointOf(other), at) < gap) return false;
		}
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
			done: () => this.fighters.recover(boss.setup.id, HELPED_HEALTH),
		});
		return true;
	}

	private setOrder(member: Member, order: CrewOrder): void {
		member.heard = undefined;
		member.thinkAt = 0;
		member.order = order;
		member.misses = 0;
		member.allyLeftVan = false;
		member.route = undefined;
		member.blocked = false;
		this.markOrder(member, order);
	}

	/** Where they are headed, for the marker on screen. */
	private markOrder(member: Member, order: CrewOrder): void {
		const following = order === member.standing;
		member.body.record.SetAttribute(FighterAttribute.OrderX, following ? undefined : order.point.x);
		member.body.record.SetAttribute(FighterAttribute.OrderZ, following ? undefined : order.point.z);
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
			out.push({ id: item.id, kind: item.kind as LootKind, position: item.position, state: item.state });
		}
		return out;
	}

	private allyOptions(body: Body): Array<AllyOption> {
		return this.fighters.alongside(body).map((other) => ({
			id: other.setup.id,
			name: other.setup.name,
			position: this.fighters.pointOf(other),
			down: other.fighter.downSince !== undefined && other.setup.savable === true,
			sittingOut: other.fighter.sittingOut,
		}));
	}

	private look(member: Member): CrewView {
		const { body, order } = member;
		const here = this.fighters.pointOf(body);
		const eyes = body.root.Position.add(EYES);
		const rivals = this.fighters
			.inFightWith(body)
			.filter((other) => canHurt(body.fighter, other.fighter))
			.map((other) => ({ id: other.setup.id, position: this.fighters.pointOf(other), other }))
			.filter((seen) => distance(here, seen.position) <= body.stats.sight)
			.filter((seen) => this.combat.clearLine(eyes, seen.other.root.Position.add(EYES)));
		rivals.sort((a, b) => distance(here, a.position) < distance(here, b.position));

		if (body.stats.markSeconds > 0) {
			const markedUntil = Workspace.GetServerTimeNow() + body.stats.markSeconds;
			for (const { other } of rivals) {
				other.record.SetAttribute(FighterAttribute.MarkOwner, body.setup.owner);
				other.record.SetAttribute(FighterAttribute.MarkUntil, markedUntil);
				other.record.SetAttribute(FighterAttribute.MarkAt, other.root.Position);
			}
		}

		const weapon = WEAPONS[body.fighter.weapon];
		const van = body.rescueAt;
		const loose = member.defending ? this.carry.droppedNear(body.site, here, LOOSE_SIGHT) : undefined;
		const item = order.lootId !== undefined ? this.carry.board.get(order.lootId) : undefined;
		const allyBody = order.allyId !== undefined ? this.fighters.get(order.allyId) : undefined;
		const person = order.allyId !== undefined ? this.carry.personItem(order.allyId) : undefined;
		const ally = allyBody && {
			name: allyBody.setup.name,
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
			loot: item && { position: item.position, state: item.state, mine: item.carrier === body.setup.id },
			ally,
			allyLeftVan: member.allyLeftVan,
			routeBlocked: member.blocked,
			shield: body.stats.protects ? this.shieldFor(body, rivals) : undefined,
			guarding: member.defending && member.floor === 0 && order === member.standing,
			thieves: rivals.filter((seen) => this.fighters.isHolding(seen.id)).map((seen) => seen.position),
			loose: loose?.position,
			alarm: this.alarmFor(member, here),
			wounded: member.defending && member.rescues ? this.woundedNear(body) : undefined,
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
		if (os.clock() > member.alarmUntil || distance(here, member.alarm) < ALARM_REACH) member.alarm = undefined;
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
			best = { id: other.setup.id, name: other.setup.name, position };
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
		const [side, behind] = drives ? [member.side * CAR_SIDE, CAR_BEHIND] : [member.side, FOLLOW_BEHIND];
		const spot = boss.root.CFrame.mul(new CFrame(side, 0, behind)).Position;
		const target = this.combat.clearLine(boss.root.Position, spot) ? spot : boss.root.Position;
		return { x: target.X, z: target.Z };
	}

	private fight(member: Member, targetId: string | undefined, now: number): void {
		if (targetId !== member.targetId) {
			member.targetId = targetId;
			member.targetSince = now;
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
		if (member.aimSince === undefined) {
			member.aimSince = now;
			this.combat.takeAim(body, target.root.Position, AIM_CUE_SECONDS);
			return;
		}
		if (now - member.aimSince < AIM_CUE_SECONDS) return;
		member.aimSince = undefined;
		const flinching = now - body.struckAt < CREW_FLINCH_SECONDS;
		const cone = body.stats.aimDegrees + (flinching ? body.stats.flinchDegrees : 0);
		this.combat.shoot(body.setup.id, target.root.Position, cone);
		member.nextAttackAt = now + (WEAPONS[body.fighter.weapon] as GunWeapon).interval;
	}

	/**
	 * Up close, people keep their distance, circle, and step in to strike,
	 * instead of walking into each other.
	 */
	private footwork(member: Member, { goal }: CrewDecision, now: number): Point {
		const { body, mind } = member;
		const { fighter } = body;
		const { humanoid } = body;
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
		const range = resting && !isGun(theirs) ? MELEE[theirs].reach + 0.8 : reach * 0.7;
		const gap = math.max(0.5, distance(here, there));
		if (gap > range + 4) return goal;
		if (now >= member.turnsAt) {
			member.circling = math.random() < 0.5 ? 1 : -1;
			member.turnsAt = now + 1.2 + math.random() * 1.6;
		}
		const angle = math.atan2(here.z - there.z, here.x - there.x) + member.circling * (resting ? 0.35 : 0.1);
		return { x: there.x + math.cos(angle) * range, z: there.z + math.sin(angle) * range };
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
			roll: () => math.random(),
		});
		if (move.guard !== fighter.stance.guarding) this.combat.guard(setup.id, move.guard);
		if (move.step === true) {
			// To one side, and a little back.
			const side = away.Unit.Cross(Vector3.yAxis).mul(math.random() < 0.5 ? 1 : -1);
			this.combat.sidestep(setup.id, side.add(away.Unit.mul(0.5)));
		} else if (move.strike !== undefined) {
			// Only a punch that arrives has taught anything. After a miss the next one is just as slow.
			if (member.lessons > 0 && (body.metAt > member.lessonAt || member.lessons >= MOST_LESSONS))
				member.teaches = false;
			const teaches = member.teaches && target.setup.isPlayer;
			const warning = teaches ? LESSON_SECONDS : CREW_WARNING_SECONDS;
			const verdict = this.combat.strike(
				setup.id,
				teaches ? "light" : move.strike,
				warning,
				teaches || undefined,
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
		const wrongFloor = math.abs(root.Position.Y - 3 - height) > 5;
		if (gap < 1.5 && !wrongFloor) {
			humanoid.MoveTo(root.Position);
			member.route = undefined;
			member.blocked = false;
			member.movedAt = now;
			return;
		}
		if (distance(here, member.movedFrom) > 1 || humanoid.WalkSpeed === 0) {
			member.movedFrom = here;
			member.movedAt = now;
		}
		const stuck = now - member.movedAt > body.stats.rerouteSeconds;
		const boost = leader !== undefined ? rallyOf(leader.stats.leadership) : 0;
		const running = gap > 14 || leader !== undefined;
		const pace = !humanoid.AutoRotate ? CIRCLING_SPEED : running ? body.stats.sprint : WALK_SPEED + 2;
		if (pace !== body.pace || boost !== body.boost) {
			body.pace = pace;
			body.boost = boost;
			this.fighters.refresh(body.setup.id);
		}
		const target = new Vector3(goal.x, root.Position.Y, goal.z);
		if (!stuck && !wrongFloor && this.laneClear(root.Position, target)) {
			member.route = undefined;
			member.blocked = false;
			humanoid.MoveTo(target);
			return;
		}
		const stale =
			(member.misses === 1 && now - member.routeAt > body.stats.rerouteSeconds) ||
			member.routeGoal === undefined ||
			distance(member.routeGoal, goal) > 4 ||
			now - member.routeAt > REPATH_SECONDS;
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

	/** Wedged against something: step onto the route, a few studs along. */
	private unstick(member: Member, route: ReadonlyArray<Vector3>, now: number): void {
		const { root, model } = member.body;
		const free = route.find((step) => step.sub(root.Position).mul(new Vector3(1, 0, 1)).Magnitude > 4);
		if (free !== undefined) model.PivotTo(new CFrame(free.X, free.Y + 3.2, free.Z).mul(root.CFrame.Rotation));
		member.movedAt = now;
	}

	/** Wide enough for shoulders, at knee height so low cover counts. */
	private laneClear(from: Vector3, to: Vector3): boolean {
		const along = to.sub(from);
		const side = along.Unit.Cross(Vector3.yAxis).mul(1.6);
		const params = this.combat.sceneryOnly();
		for (const offset of [side, side.mul(-1)]) {
			if (Workspace.Raycast(from.add(KNEES).add(offset), along, params) !== undefined) return false;
		}
		return true;
	}

	/** Only a guard's own post can be upstairs. */
	private floorAt(member: Member, goal: Point): number {
		return distance(goal, member.standing.point) < 0.1 ? member.floor : 0;
	}

	private plan(member: Member, goal: Point, height: number, now: number): void {
		member.thinking = true;
		member.routeGoal = goal;
		member.routeAt = now;
		const from = member.body.root.Position;
		const order = member.order;
		task.spawn(() => {
			const path = PathfindingService.CreatePath({ AgentRadius: 2, AgentHeight: 5, AgentCanJump: false });
			const [ok] = pcall(() => path.ComputeAsync(from, new Vector3(goal.x, height + 1, goal.z)));
			member.thinking = false;
			// A newer order makes this answer meaningless.
			if (member.order !== order) return;
			if (ok && path.Status === Enum.PathStatus.Success) {
				member.misses = 0;
				member.route = path.GetWaypoints().map((waypoint) => waypoint.Position);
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
}
