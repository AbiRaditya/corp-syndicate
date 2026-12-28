/** Crew and rivals: their eyes, legs and hands. What to do comes from crewBrain. */

import { CarryService } from "server/services/CarryService";
import { CombatService } from "server/services/CombatService";
import { Body, FighterService } from "server/services/FighterService";
import { createCrewModel } from "server/world/CrewModels";
import { distance, LootKind, Point } from "shared/carry/carryRules";
import { canHurt, isUp } from "shared/combat/combatRules";
import { usefulRange, WeaponId, WEAPONS } from "shared/combat/weapons";
import {
	CREW_AIM_ERROR_DEGREES,
	CREW_ATTACK_SLOWDOWN,
	CREW_REACTION_SECONDS,
	CREW_SIGHT,
	SPRINT_SPEED,
	VAN_REACH,
	WALK_SPEED,
} from "shared/config/balance";
import { CrewView, decide } from "shared/crew/crewBrain";
import { AllyOption, CrewOrder, describeOrder, LootOption, orderFromPoint } from "shared/crew/orders";
import { FighterAttribute } from "shared/tags";
import { VAN_DROP } from "shared/world/districtLayout";
import { PLACEMENTS, toWorld } from "shared/world/worldMap";

const PathfindingService = game.GetService("PathfindingService");
const Workspace = game.GetService("Workspace");

const EYES = new Vector3(0, 1.5, 0);
const KNEES = new Vector3(0, -0.6, 0);
const REPATH_SECONDS = 2.5;
const STUCK_SECONDS = 2.5;

interface Member {
	readonly body: Body;
	readonly side: number;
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
	/** Where and when they last made progress, to notice being stuck. */
	movedFrom: Point;
	movedAt: number;
}

export interface CrewSetup {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	readonly district: number;
	readonly owner: number;
	readonly slot: number;
	readonly weapon: WeaponId;
	readonly jacket: Color3;
	readonly at: Point;
	/** Rivals hold a post; crew start out following their Boss. */
	readonly post?: Point;
}

export function bossId(userId: number): string {
	return `boss:${userId}`;
}

export function crewId(userId: number, slot: number): string {
	return `crew:${userId}:${slot}`;
}

export class CrewService {
	private readonly members = new Map<string, Member>();
	private readonly wanted = new Set<string>();
	private readonly folder: Folder;

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly combat: CombatService,
	) {
		this.folder = new Instance("Folder");
		this.folder.Name = "Crew";
		this.folder.Parent = Workspace;
	}

	/** Yields while the body loads. */
	public hire(setup: CrewSetup): void {
		this.wanted.add(setup.id);
		const [ok, result] = pcall(() => createCrewModel(setup.name, setup.jacket));
		if (!ok) {
			warn(`[Crew] could not create ${setup.name}: ${result}`);
			return;
		}
		const model = result as Model;
		// Their Boss may have left while the body was loading.
		if (!this.wanted.has(setup.id)) {
			model.Destroy();
			return;
		}
		model.PivotTo(new CFrame(setup.at.x, 3.2, setup.at.z));
		model.Parent = this.folder;
		const body = this.fighters.add({ ...setup, isPlayer: false }, model);
		if (body === undefined) return;
		this.members.set(setup.id, {
			body,
			side: setup.slot === 1 ? 2.5 : -2.5,
			order: { kind: setup.post !== undefined ? "hold" : "regroup", point: setup.post ?? setup.at },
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
	public order(userId: number, slot: number, point: Point): void {
		const member = this.members.get(crewId(userId, slot));
		if (member === undefined) return;
		if (!isUp(member.body.fighter)) {
			this.report(member, "", "Can't take orders right now");
			return;
		}
		const loot = this.lootOptions(member.body.setup.district);
		const allies = this.allyOptions(member.body);
		const order = orderFromPoint(member.body.setup.id, point, loot, allies);
		const holdingLoot = this.holding(member) === "loot";
		this.setOrder(member, order);
		this.report(member, `On it: ${describeOrder(order, loot, allies, holdingLoot)}`, "");
	}

	/** Slot 0 calls everyone back. */
	public regroup(userId: number, slot: number): void {
		for (const each of [1, 2]) {
			const member = this.members.get(crewId(userId, each));
			if (member === undefined || (slot !== 0 && slot !== each)) continue;
			this.setOrder(member, { kind: "regroup", point: this.fighters.pointOf(member.body) });
			this.report(member, "Coming back", "");
		}
	}

	/** Start of a new round: back beside the Boss, or back on post. */
	public resetPosition(id: string, at: Point): void {
		const member = this.members.get(id);
		if (member === undefined) return;
		if (member.body.setup.owner !== 0) this.setOrder(member, { kind: "regroup", point: at });
		member.route = undefined;
		member.blocked = false;
		member.body.model.PivotTo(new CFrame(at.x, 3.2, at.z));
		this.report(member, "", "");
	}

	public step(): void {
		const now = os.clock();
		for (const [, member] of this.members) {
			if (!isUp(member.body.fighter)) continue;
			const view = this.look(member);
			const decision = decide(view);
			if (decision.hands === "take" && member.order.lootId !== undefined) {
				this.carry.take(member.body, member.order.lootId);
			} else if (decision.hands === "lift" && member.order.allyId !== undefined) {
				const person = this.carry.personItem(member.order.allyId);
				if (person !== undefined) this.carry.take(member.body, person.id);
			} else if (decision.hands === "deliver") this.carry.deliver(member.body);
			else if (decision.hands === "drop") this.carry.forceDrop(member.body);

			this.fight(member, decision.attackId, now);
			this.walk(member, decision.goal, now);
			if (member.body.setup.owner !== 0) this.report(member, decision.status, decision.problem ?? "");
			if (decision.finished === true) {
				this.setOrder(member, { kind: "regroup", point: view.self });
			}
		}
	}

	private setOrder(member: Member, order: CrewOrder): void {
		member.order = order;
		member.allyLeftVan = false;
		member.route = undefined;
		member.blocked = false;
		const following = order.kind === "regroup";
		member.body.record.SetAttribute(FighterAttribute.OrderX, following ? undefined : order.point.x);
		member.body.record.SetAttribute(FighterAttribute.OrderZ, following ? undefined : order.point.z);
	}

	private report(member: Member, status: string, problem: string): void {
		member.body.record.SetAttribute(FighterAttribute.Status, status);
		member.body.record.SetAttribute(FighterAttribute.Problem, problem);
	}

	private holding(member: Member): "nothing" | "loot" | "person" {
		const item = this.carry.board.carriedBy(member.body.setup.id);
		if (item === undefined) return "nothing";
		return item.kind === "person" ? "person" : "loot";
	}

	private lootOptions(district: number): Array<LootOption> {
		const out = new Array<LootOption>();
		for (const item of this.carry.board.all()) {
			if (item.district !== district || item.kind === "person") continue;
			out.push({ id: item.id, kind: item.kind as LootKind, position: item.position, state: item.state });
		}
		return out;
	}

	private allyOptions(body: Body): Array<AllyOption> {
		return this.fighters
			.inDistrict(body.setup.district)
			.filter((other) => other.setup.team === body.setup.team)
			.map((other) => ({
				id: other.setup.id,
				name: other.setup.name,
				position: this.fighters.pointOf(other),
				down: other.fighter.downSince !== undefined && !other.setup.isPlayer,
				sittingOut: other.fighter.sittingOut,
			}));
	}

	private look(member: Member): CrewView {
		const { body, order } = member;
		const here = this.fighters.pointOf(body);
		const eyes = body.root.Position.add(EYES);
		const rivals = this.fighters
			.inDistrict(body.setup.district)
			.filter((other) => canHurt(body.fighter, other.fighter))
			.map((other) => ({ id: other.setup.id, position: this.fighters.pointOf(other), other }))
			.filter((seen) => distance(here, seen.position) <= CREW_SIGHT)
			.filter((seen) => this.combat.clearLine(eyes, seen.other.root.Position.add(EYES)));
		rivals.sort((a, b) => distance(here, a.position) < distance(here, b.position));

		const weapon = WEAPONS[body.fighter.weapon];
		const van = toWorld(PLACEMENTS[body.setup.district], VAN_DROP);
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
			loot: item && { position: item.position, state: item.state, mine: item.carrier === body.setup.id },
			ally,
			allyLeftVan: member.allyLeftVan,
			routeBlocked: member.blocked,
		};
	}

	/** Behind the Boss and to one side, unless a wall is there. */
	private formation(member: Member): Point {
		const { body } = member;
		const boss = body.setup.owner !== 0 ? this.fighters.get(bossId(body.setup.owner)) : undefined;
		if (boss === undefined) return this.fighters.pointOf(body);
		const spot = boss.root.CFrame.mul(new CFrame(member.side, 0, 5)).Position;
		const target = this.combat.clearLine(boss.root.Position, spot) ? spot : boss.root.Position;
		return { x: target.X, z: target.Z };
	}

	private fight(member: Member, targetId: string | undefined, now: number): void {
		if (targetId !== member.targetId) {
			member.targetId = targetId;
			member.targetSince = now;
		}
		const target = targetId !== undefined ? this.fighters.get(targetId) : undefined;
		if (target === undefined || now - member.targetSince < CREW_REACTION_SECONDS || now < member.nextAttackAt)
			return;
		const { body } = member;
		const weapon = WEAPONS[body.fighter.weapon];
		const gap = target.root.Position.sub(body.root.Position);
		if (weapon.type === "melee") {
			const ahead = gap.mul(new Vector3(1, 0, 1));
			if (ahead.Magnitude > 0.1) {
				body.root.CFrame = CFrame.lookAt(body.root.Position, body.root.Position.add(ahead));
			}
		}
		const drift = math.tan(math.rad(CREW_AIM_ERROR_DEGREES)) * gap.Magnitude;
		const miss = new Vector3(math.random() - 0.5, (math.random() - 0.5) * 0.5, math.random() - 0.5).mul(2 * drift);
		if (this.combat.attack(body.setup.id, target.root.Position.add(miss)) === "ok") {
			member.nextAttackAt = now + weapon.interval * CREW_ATTACK_SLOWDOWN;
		}
	}

	private walk(member: Member, goal: Point, now: number): void {
		const { body } = member;
		const { root, humanoid } = body;
		const here = this.fighters.pointOf(body);
		const gap = distance(here, goal);
		if (gap < 1.5) {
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
		const pace = gap > 14 ? SPRINT_SPEED : WALK_SPEED + 2;
		if (pace !== body.pace) {
			body.pace = pace;
			this.fighters.refresh(body.setup.id);
		}
		const target = new Vector3(goal.x, root.Position.Y, goal.z);
		if (!stuck && this.laneClear(root.Position, target)) {
			member.route = undefined;
			member.blocked = false;
			humanoid.MoveTo(target);
			return;
		}
		const stale =
			member.routeGoal === undefined ||
			distance(member.routeGoal, goal) > 4 ||
			now - member.routeAt > REPATH_SECONDS;
		if (stale && !member.thinking) this.plan(member, goal, now);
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
		if (free !== undefined) model.PivotTo(new CFrame(free.X, 3.2, free.Z).mul(root.CFrame.Rotation));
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

	private plan(member: Member, goal: Point, now: number): void {
		member.thinking = true;
		member.routeGoal = goal;
		member.routeAt = now;
		const from = member.body.root.Position;
		const order = member.order;
		task.spawn(() => {
			const path = PathfindingService.CreatePath({ AgentRadius: 2, AgentHeight: 5, AgentCanJump: false });
			const [ok] = pcall(() => path.ComputeAsync(from, new Vector3(goal.x, 1, goal.z)));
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
