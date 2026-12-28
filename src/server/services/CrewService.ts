/** Crew and guards: their eyes, legs and hands. What to do comes from crewBrain. */

import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { createCrewModel } from "server/world/CrewModels";
import { distance, LootKind, Point } from "shared/carry/carryRules";
import { canHurt, isUp } from "shared/combat/combatRules";
import { GunWeapon, isGun, MELEE, usefulRange, WeaponId, WEAPONS } from "shared/combat/weapons";
import {
	AIM_CUE_SECONDS,
	CREW_FLINCH_SECONDS,
	CREW_WARNING_SECONDS,
	SPRINT_SPEED,
	VAN_REACH,
	WALK_SPEED,
} from "shared/config/balance";
import { CrewDecision, CrewView, decide } from "shared/crew/crewBrain";
import { DuelMind, newMind, think } from "shared/crew/meleeBrain";
import { AllyOption, CrewOrder, describeOrder, LootOption, orderFromPoint } from "shared/crew/orders";
import { CrewStats, NORMAL_STATS } from "shared/family/crewTraits";
import { FighterAttribute, MOST_TEXT } from "shared/tags";

const PathfindingService = game.GetService("PathfindingService");
const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
const EYES = new Vector3(0, 1.5, 0);
const KNEES = new Vector3(0, -0.6, 0);
const REPATH_SECONDS = 2.5;
const STUCK_SECONDS = 2.5;
const HELP_REACH = 4;
/** A rival this close to somebody carrying is a threat, and this is how far in front a protector stands. */
const THREAT_REACH = 16;
const SHIELD_GAP = 5;
/** A goal this close to their target means they came to fight. */
const FIGHTING_REACH = 9;
/** They close in this long before their next strike. */
const STEP_IN_SECONDS = 0.45;
const CIRCLING_SPEED = 9;
const FOLLOW_ASIDE = 5.5;
const FOLLOW_BEHIND = 2;
/** Helped up, but not healed. */
const HELPED_HEALTH = 50;
/** How far a guard notices dropped loot. */
const LOOSE_SIGHT = 45;
/** A bell is worth looking into for this long, or until someone gets there. */
const ALARM_SECONDS = 14;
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
	/** Which way round they are circling, and until when. */
	circling: number;
	turnsAt: number;
	/** Longer breaks between attacks when above 1. */
	readonly patience: number;
	/** Leaves the post to carry a teammate out. */
	rescues: boolean;
	alarm: Point | undefined;
	alarmUntil: number;
	/** Where and when they last made progress, to notice being stuck. */
	movedFrom: Point;
	movedAt: number;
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
	readonly at: Point;
	readonly stats?: CrewStats;
	/** Guards hold a post; the others follow their Boss. */
	readonly post?: GuardPost;
	/** The other end of a patrol that starts at the post. */
	readonly patrolTo?: Point;
	readonly rescues?: boolean;
	readonly savable?: boolean;
	/** Longer breaks between attacks when above 1. */
	readonly patience?: number;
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
		const [ok, result] = pcall(() => createCrewModel(setup.name, setup.jacket));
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
			circling: 1,
			turnsAt: 0,
			patience: setup.patience ?? 1,
			rescues: setup.rescues ?? false,
			alarm: undefined,
			alarmUntil: 0,
			movedFrom: setup.at,
			movedAt: os.clock(),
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
		this.setOrder(member, order);
		this.report(member, `On it: ${describeOrder(order, loot, allies, holdingLoot)}`, "");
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

	/** A bell rang here. Guards on patrol go and look. */
	public alert(ids: ReadonlyArray<string>, at: Point): void {
		for (const id of ids) {
			const member = this.members.get(id);
			if (member === undefined) continue;
			member.alarm = at;
			member.alarmUntil = os.clock() + ALARM_SECONDS;
		}
	}

	public step(): void {
		const now = os.clock();
		for (const [, member] of this.members) {
			if (!isUp(member.body.fighter)) continue;
			if (this.helpBoss(member, now)) continue;
			const view = this.look(member);
			const decision = decide(view);
			this.useHands(member, decision);
			if (decision.turn === true) this.turnRound(member);

			this.fight(member, decision.attackId, now);
			this.walk(member, this.footwork(member, decision, now), now);
			if (member.body.setup.owner !== 0) this.report(member, decision.status, decision.problem ?? "");
			if (decision.finished === true) this.setOrder(member, member.standing);
		}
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
			this.report(member, "Coming to help you", "");
			this.walk(member, at, now);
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
		member.order = order;
		member.allyLeftVan = false;
		member.route = undefined;
		member.blocked = false;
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
		const spot = boss.root.CFrame.mul(new CFrame(member.side, 0, FOLLOW_BEHIND)).Position;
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
		} else if (move.strike !== undefined) this.combat.strike(setup.id, move.strike, CREW_WARNING_SECONDS);
	}

	private walk(member: Member, goal: Point, now: number): void {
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
		const stuck = now - member.movedAt > STUCK_SECONDS;
		const pace = !body.humanoid.AutoRotate ? CIRCLING_SPEED : gap > 14 ? SPRINT_SPEED : WALK_SPEED + 2;
		if (pace !== body.pace) {
			body.pace = pace;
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
				member.route = path.GetWaypoints().map((waypoint) => waypoint.Position);
				member.routeStep = math.min(1, member.route.size() - 1);
				member.blocked = false;
			} else {
				member.route = undefined;
				member.blocked = true;
			}
		});
	}
}
