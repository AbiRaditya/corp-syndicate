/**
 * Lets the crew who came along share the work. It gathers what they can see and
 * reach, asks choose.ts who does what, and hands everybody their task. Guards at
 * their posts and rivals decide for themselves.
 */

import { CarryService } from "server/services/CarryService";
import { Body, FighterService } from "server/services/FighterService";
import { HandsService } from "server/services/HandsService";
import { distance, Point } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { PICKUP_REACH, WALK_SPEED } from "shared/config/balance";
import { assign } from "shared/crew/choose";
import { ClaimBoard } from "shared/crew/claims";
import { CrewOrder } from "shared/crew/orders";
import { Permits } from "shared/crew/permits";
import { followSpots, likedSpot, shareSpots } from "shared/crew/spots";
import { Cargo, Casualty, Helper, lootClaim, personClaim, Situation, Task, Threat } from "shared/crew/tasks";
import { CHARACTERS } from "shared/crew/traits";
import { FighterAttribute } from "shared/tags";

/** With less of their health left than this, a Boss could do with some help. */
const HURT = 0.35;
const Workspace = game.GetService("Workspace");

/** How often a crew looks at the whole situation. In between, everyone carries on. */
const SHARE_SECONDS = 0.25;
/** Going up to something counts as starting on it. */
const BEGINS_WITHIN = 24;
/** What the Boss stands beside is theirs to take. After this long without touching it, anybody may. */
const LEFT_TO_BOSS_SECONDS = 3;
/** From farther away nobody watches anybody's back. */
const STANDS_BY = 14;
/** A rival this near to somebody with full hands makes it a trip worth telling. */
const CONTESTED_WITHIN = 20;
/** Told to come back, they are back once they are this near. */
const BACK_WITHIN = 9;
/** What they could not reach is worth another try after this long. */
const TRIES_AGAIN_SECONDS = 10;
/** After its last blow a fight still counts as going on for this long. */
const STILL_AT_IT = 4;
/** Trouble this near to the Boss is worth hiding from. */
const TROUBLE_WITHIN = 34;
/** The Boss has to look another way for this long, or walk this far, before anyone changes places. */
const TURNS_AFTER_SECONDS = 0.6;
const TURNS_FROM = math.cos(math.rad(50));

/** What this needs to know about one of them, and may change. */
export interface Mate {
	readonly body: Body;
	/** What the Boss, or the job itself, told them. */
	given: CrewOrder | undefined;
	task: Task | undefined;
	/** Rivals they can see right now. */
	readonly seen: ReadonlyArray<Threat>;
	/** Until when they leave something alone that they could not get to. */
	readonly givenUp: Map<string, number>;
	/** Their place near the Boss. */
	spot: Point | undefined;
}

interface Team {
	readonly encounter: number;
	readonly permits: Permits;
	way: Point;
	wayAt: Point;
	turnedSince: number | undefined;
	nextAt: number;
	/** Since when the Boss has stood beside each thing without touching it. */
	readonly beside: Map<number, number>;
	/** Trips a rival came close to, by who carries, with everyone who looked after them on the way. */
	readonly contested: Map<string, Set<Body>>;
}

export class TeamMind {
	private readonly teams = new Map<number, Team>();
	/** Shared by everyone in the same fight, so two families never go for the same person. */
	private readonly claims = new Map<number, ClaimBoard>();

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly hands: HandsService,
		private readonly give: (mate: Mate, task: Task) => void,
	) {
		hands.onDone = (body) => {
			// Whatever the Boss gets done here, the work has begun.
			if (body.setup.isPlayer) this.teams.get(body.setup.owner)?.permits.begin();
		};
		carry.onTaken = (body, itemId) => this.taken(body, itemId);
		carry.onPutDown = (body, itemId) => {
			// Set down on purpose: nobody picks it up again without being told.
			if (body.setup.isPlayer) this.teams.get(body.setup.owner)?.permits.close(itemId);
		};
		carry.onLoaded = (body) => this.loaded(body);
	}

	/** Look at things again right away. */
	public hurry(owner: number): void {
		const team = this.teams.get(owner);
		if (team !== undefined) team.nextAt = 0;
	}

	/** Knocked down or gone: whatever they were on is open to everybody again. */
	public drop({ setup, fighter }: Body): void {
		this.claims.get(fighter.encounter)?.release(setup.id);
		this.teams.get(setup.owner)?.contested.delete(setup.id);
		this.hurry(setup.owner);
	}

	/** Call it every frame with everyone who came along with this Boss and is on their feet. */
	public step(now: number, owner: number, boss: Body, mates: ReadonlyArray<Mate>): void {
		const { encounter } = boss.fighter;
		let team = this.teams.get(owner);
		if (team === undefined || team.encounter !== encounter) {
			team = {
				encounter,
				permits: new Permits(),
				way: this.wayOf(boss),
				wayAt: this.fighters.pointOf(boss),
				turnedSince: undefined,
				nextAt: 0,
				beside: new Map<number, number>(),
				contested: new Map<string, Set<Body>>(),
			};
			this.teams.set(owner, team);
		}
		if (now < team.nextAt) return;
		team.nextAt = now + SHARE_SECONDS;
		this.follow(team, boss, mates, now);

		const claims = this.claimsOf(encounter);
		this.watchBoss(team, claims, boss);
		const mine = new Set(mates.map((mate) => mate.body.setup.id));
		for (const mate of mates) {
			for (const [claim, again] of mate.givenUp) if (now > again) mate.givenUp.delete(claim);
			this.settleRegroup(mate, boss);
		}
		const situation = this.look(team, claims, boss, mates);
		const tasks = assign(situation);
		this.watchTrips(team, boss, mates, situation.threats);
		for (const mate of mates) {
			const { id } = mate.body.setup;
			const task = tasks.get(id);
			if (task === undefined) continue;
			claims.release(id, task.claim);
			if (task.claim !== undefined && !mine.has(claims.holder(task.claim) ?? id)) continue;
			if (task.claim !== undefined) {
				// A partner who did it until now has something else to do.
				const before = claims.holder(task.claim);
				if (before !== undefined && before !== id) claims.release(before);
				claims.claim(task.claim, id);
			}
			if (task !== mate.task) this.give(mate, task);
		}
	}

	/** They could not get there. Somebody else may, and they look for something useful meanwhile. */
	public giveUp(mate: Mate, now: number): void {
		const claim = mate.task?.claim;
		if (claim !== undefined) mate.givenUp.set(claim, now + TRIES_AGAIN_SECONDS);
		this.hurry(mate.body.setup.owner);
	}

	private claimsOf(encounter: number): ClaimBoard {
		let claims = this.claims.get(encounter);
		if (claims === undefined) {
			claims = new ClaimBoard();
			this.claims.set(encounter, claims);
			// Fights are numbered upwards. The old ones are over.
			for (const [old] of this.claims) if (old < encounter - 40) this.claims.delete(old);
		}
		return claims;
	}

	// ── What the Boss is doing ─────────────────────────────────────────────

	private watchBoss(team: Team, claims: ClaimBoard, boss: Body): void {
		const { id } = boss.setup;
		const held = this.carry.board.carriedBy(id);
		const doing = this.hands.doing(id);
		const reaching = doing?.sub(1, 5) === "take:" ? tonumber(doing.sub(6)) : undefined;
		const item = held?.id ?? reaching;
		if (item === undefined) {
			claims.release(id);
			return;
		}
		const lying = this.carry.board.get(item)?.fighterId;
		const claim = lying !== undefined ? personClaim(lying) : lootClaim(item);
		claims.release(id, claim);
		claims.claim(claim, id, true);
		team.beside.delete(item);
		if (lying !== undefined) return;
		const source = this.carry.placeOf(item);
		if (source !== undefined) team.permits.touch(source, `take ${item}`);
		team.permits.begin();
	}

	private taken(body: Body, itemId: number): void {
		const team = this.teams.get(body.setup.owner);
		if (team === undefined || body.setup.isPlayer) return;
		// This trip has been made, whoever asked for it.
		const source = this.carry.placeOf(itemId);
		if (source !== undefined) team.permits.spend(source);
		team.permits.close(itemId);
	}

	/** What a habit grows from: a rival near somebody with full hands, and who stood by them. */
	private watchTrips(
		{ contested }: Team,
		boss: Body,
		mates: ReadonlyArray<Mate>,
		threats: ReadonlyArray<Threat>,
	): void {
		const people = [boss, ...mates.map((mate) => mate.body)];
		for (const carrier of people) {
			const { id } = carrier.setup;
			const held = this.carry.board.carriedBy(id);
			if (held === undefined || held.kind === "person") {
				contested.delete(id);
				continue;
			}
			const at = this.fighters.pointOf(carrier);
			if (!threats.some((threat) => distance(threat.at, at) <= CONTESTED_WITHIN)) continue;
			const beside = contested.get(id) ?? new Set<Body>();
			contested.set(id, beside);
			for (const { body, given, task } of mates) {
				const order = given ?? task?.order;
				const guards = order?.kind === "protect" || order?.kind === "cover";
				const near = distance(this.fighters.pointOf(body), at) <= STANDS_BY;
				if (guards && order.allyId === id && near) beside.add(body);
			}
		}
	}

	private loaded(body: Body): void {
		const team = this.teams.get(body.setup.owner);
		const beside = team?.contested.get(body.setup.id);
		if (beside === undefined) return;
		team!.contested.delete(body.setup.id);
		const { isPlayer, name } = body.setup;
		if (!isPlayer) body.proofs.set("courier", "");
		for (const friend of beside) friend.proofs.set("watch", isPlayer ? "the Boss" : name);
	}

	/** Called back: once they are there with empty hands they make themselves useful again. */
	private settleRegroup(mate: Mate, boss: Body): void {
		if (mate.given?.kind !== "regroup" || this.fighters.isHolding(mate.body.setup.id)) return;
		if (distance(this.fighters.pointOf(mate.body), this.fighters.pointOf(boss)) <= BACK_WITHIN)
			mate.given = undefined;
	}

	// ── What they know ─────────────────────────────────────────────────────

	private look(team: Team, claims: ClaimBoard, boss: Body, mates: ReadonlyArray<Mate>): Situation {
		const { site } = boss;
		const at = this.fighters.pointOf(boss);
		const threats = new Map<string, Threat>();
		for (const mate of mates) for (const threat of mate.seen) threats.set(threat.id, threat);
		const watch = this.carry.watchAt(site);
		return {
			helpers: mates.map((mate) => this.helper(mate)),
			boss: {
				id: boss.setup.id,
				at,
				up: isUp(boss.fighter),
				holding: this.fighters.isHolding(boss.setup.id),
				fighting: this.opponentOf(boss),
				hurt: boss.fighter.health <= boss.fighter.maxHealth * HURT,
			},
			threats: [...threats].map(([, threat]) => ({
				...threat,
				wronged: this.fighters.get(threat.id)?.felled.has(boss.setup.team),
			})),
			cargo: this.cargo(team, boss, at, watch?.fetches, watch?.fetchesWithin?.()),
			arriving: watch?.arriving?.(),
			casualties: this.casualties(boss, mates),
			shutters: watch?.shutters?.() ?? [],
			heldBy: (claim) => claims.holder(claim),
		};
	}

	/** Who the Boss is trading blows with, as long as it lasts. */
	private opponentOf({ opponent }: Body): string | undefined {
		if (opponent === undefined || os.clock() - opponent.at > STILL_AT_IT) return undefined;
		const other = this.fighters.get(opponent.id);
		return other !== undefined && isUp(other.fighter) ? opponent.id : undefined;
	}

	private helper({ body, given, task, givenUp }: Mate): Helper {
		const { setup, stats } = body;
		const held = this.carry.board.carriedBy(setup.id);
		return {
			id: setup.id,
			name: setup.name,
			slot: setup.slot,
			at: this.fighters.pointOf(body),
			trait: stats.nature?.trait ?? "steady",
			specialty: stats.nature?.specialty ?? "driver",
			habit: stats.nature?.habit,
			holding: held === undefined ? "nothing" : held.kind === "person" ? "person" : "loot",
			pace: math.max(WALK_SPEED, stats.sprint),
			carryPace: stats.carrySpeed,
			allyPace: stats.allySpeed,
			pickupSeconds: stats.pickupSeconds,
			liftSeconds: stats.liftSeconds,
			shutterSeconds: stats.shutterSeconds,
			given,
			current: task,
			givenUp: new Set([...givenUp].map(([claim]) => claim)),
		};
	}

	/** What is free to take, and what the Boss has opened the way to. */
	private cargo(
		team: Team,
		boss: Body,
		at: Point,
		fetches: "source" | "item" | undefined,
		within = math.huge,
	): Array<Cargo> {
		const { permits } = team;
		const out = new Array<Cargo>();
		if (fetches === undefined) return out;
		const once = new Set<string>();
		for (const item of this.carry.board.all()) {
			if (item.district !== boss.site || item.kind === "person" || item.state !== "home") continue;
			if (item.team !== undefined && item.team !== boss.setup.team) continue;
			if (distance(at, item.position) > within) continue;
			if (fetches === "item") {
				if (distance(at, item.position) <= BEGINS_WITHIN) permits.begin();
				if (!permits.mayFetch(item.id)) continue;
			} else {
				const source = this.carry.placeOf(item.id);
				// One trip: one thing at a time from each place, too.
				if (source === undefined || once.has(source) || !permits.mayFetchFrom(source)) continue;
				once.add(source);
			}
			if (this.leftToBoss(team, boss, at, item.id, item.position)) continue;
			out.push({ id: item.id, at: item.position, to: item.van, worth: this.carry.worthOf(item.id) });
		}
		out.sort((a, b) => distance(at, a.at) < distance(at, b.at));
		return out;
	}

	/** Nobody takes something from under the Boss's hands, unless they had already started on it. */
	private leftToBoss({ beside }: Team, boss: Body, at: Point, item: number, position: Point): boolean {
		const free = isUp(boss.fighter) && !this.fighters.isHolding(boss.setup.id);
		if (!free || distance(at, position) > PICKUP_REACH) {
			beside.delete(item);
			return false;
		}
		const now = os.clock();
		const since = beside.get(item) ?? now;
		beside.set(item, since);
		if (now - since > LEFT_TO_BOSS_SECONDS) return false;
		return !this.fighters.alongside(boss).some((mate) => this.hands.doing(mate.setup.id) === `take:${item}`);
	}

	private casualties(boss: Body, mates: ReadonlyArray<Mate>): Array<Casualty> {
		const out = new Array<Casualty>();
		const now = Workspace.GetServerTimeNow();
		const [first] = mates;
		if (first === undefined) return out;
		for (const other of this.fighters.alongside(first.body)) {
			const { fighter, setup, record } = other;
			if (fighter.downSince === undefined || fighter.sittingOut) continue;
			if (setup.isPlayer) {
				// In a raid a Boss gets up alone. On a job only somebody else can help.
				if (other !== boss || other.returns) continue;
				out.push({ id: setup.id, name: setup.name, at: this.fighters.pointOf(other), carried: false });
				continue;
			}
			const person = this.carry.personItem(setup.id);
			if (person === undefined) continue;
			const by = record.GetAttribute(FighterAttribute.RescueBy) as number | undefined;
			out.push({
				id: setup.id,
				name: setup.name,
				at: this.fighters.restOf(other),
				to: person.van,
				left: by !== undefined ? by - now : undefined,
				carried: person.carrier !== undefined,
			});
		}
		return out;
	}

	// ── Where they walk ────────────────────────────────────────────────────

	private wayOf(boss: Body): Point {
		const { LookVector } = boss.root.CFrame;
		const flat = new Vector3(LookVector.X, 0, LookVector.Z);
		const { X, Z } = flat.Magnitude > 0.05 ? flat.Unit : new Vector3(0, 0, -1);
		return { x: X, z: Z };
	}

	/** Beside the Boss, one on each side. A glance over the shoulder does not send everybody running. */
	private follow(team: Team, boss: Body, mates: ReadonlyArray<Mate>, now: number): void {
		const at = this.fighters.pointOf(boss);
		const way = this.wayOf(boss);
		const turned = way.x * team.way.x + way.z * team.way.z < TURNS_FROM;
		if (!turned) team.turnedSince = undefined;
		else team.turnedSince ??= now;
		const long = team.turnedSince !== undefined && now - team.turnedSince > TURNS_AFTER_SECONDS;
		if (long || (distance(at, team.wayAt) > 6 && turned)) {
			team.way = way;
			team.turnedSince = undefined;
		}
		if (distance(at, team.wayAt) > 6) team.wayAt = at;
		const lookout = mates.some((mate) => mate.body.stats.nature?.specialty === "lookout");
		const spots = followSpots({ at, way: team.way }, lookout);
		const shared = shareSpots(
			mates.map((mate) => this.fighters.pointOf(mate.body)),
			spots,
		);
		const trouble = this.nearestTrouble(at, mates);
		mates.forEach((mate, index) => {
			const spot = spots[shared[index] ?? index % spots.size()];
			const { nature } = mate.body.stats;
			const place = nature !== undefined ? CHARACTERS[nature.trait].place : "beside";
			mate.spot = likedSpot(spot, { at, way: team.way }, place, trouble);
		});
	}

	private nearestTrouble(at: Point, mates: ReadonlyArray<Mate>): Point | undefined {
		let best: Point | undefined;
		for (const mate of mates) {
			for (const threat of mate.seen) {
				const gap = distance(threat.at, at);
				if (gap <= TROUBLE_WITHIN && (best === undefined || gap < distance(best, at))) best = threat.at;
			}
		}
		return best;
	}
}
