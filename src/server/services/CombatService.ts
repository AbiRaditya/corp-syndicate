/**
 * Every hit in the game is decided here, from where the server says people
 * are. A client only says what it wants to do and where it was pointing.
 */

import { CarryService } from "server/services/CarryService";
import { Body, FighterService } from "server/services/FighterService";
import { Point } from "shared/carry/carryRules";
import { Doing } from "shared/family/people/history";
import {
	applyDamage,
	AttackVerdict,
	canHurt,
	draw,
	fallVelocity,
	inMeleeReach,
	isUp,
	tickReload,
	tryReload,
	tryShoot,
} from "shared/combat/combatRules";
import { FightEvent } from "shared/combat/events";
import {
	balanceLeft,
	chainStep,
	Contact,
	dropStrike,
	finishStrike,
	isExposed,
	isFront,
	knockOpen,
	meet,
	setGuard,
	settle,
	startStrike,
	stun,
	trySidestep,
	wear,
	WEARS,
} from "shared/combat/melee";
import {
	GUNS,
	GunWeapon,
	isGun,
	MELEE,
	HEAVY_WAY,
	pelletDamageAt,
	PUNISH,
	Strike,
	strikeDamage,
	pelletPaths,
} from "shared/combat/weapons";
import { BOSS_RETURN_SECONDS, MOST_LAG_SECONDS, STEP_SECONDS } from "shared/config/balance";
import { answerTo, sideOf } from "shared/combat/poses";
import { Rng } from "shared/rng";
import { ROOF_FOOT } from "shared/defense/layout";
import { LOOKOUT_FOOT } from "shared/world/districtLayout";
import { SWING_WAY } from "shared/sim/swing";
import { fightAllowed, isDistrict, SITES } from "shared/world/sites";
import { FighterAttribute } from "shared/tags";
import { toWorld } from "shared/world/worldMap";

const Debris = game.GetService("Debris");
const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");
/** From the middle of somebody to the tips of their fingers, with a little to spare for walking. */
const ARMS_LENGTH = 3.6;
const CHEST = new Vector3(0, 1.2, 0);
/** Studs a second. */
const RUNS_FROM = 8;
const FLAT = new Vector3(1, 0, 1);
const ROOF_HEIGHT = 22;
/** A strike pressed this much before the last one is over still counts. */
const EARLY_SECONDS = 0.2;
/** The blow that ends it for somebody who was reeling takes this much, vest and all. */
const ENDS_DAMAGE = 120;
const SHOVE_SECONDS = 0.16;
const DEEP = 8;

function flat(v: Vector3): Point {
	return { x: v.X, z: v.Z };
}

/** Where a hit came from, for the one it lands on. */
/** How long a blast carries somebody who stays on their feet. */
const BLAST_SECONDS = 0.28;

interface Blow {
	readonly by: Body;
	readonly heavy: boolean;
	readonly at: Vector3;
	/** The part of the body it reached. */
	readonly part?: BasePart;
	/** They were reeling, and this is the end of it. */
	readonly ends?: boolean;
}

interface Tells {
	readonly stops?: boolean;
	readonly reels?: boolean;
	readonly answer?: number;
}

export class CombatService {
	private readonly rng = new Rng(os.time());
	/** Who has fired a gun, and in which fight. */
	private readonly shooters = new Map<string, number>();
	/** Told whenever someone is hit, to break off what they were doing. */
	public onInterrupted: (id: string) => void = () => {};
	/** Told when someone who can be carried to safety goes down. */
	public onDown: (body: Body) => void = () => {};
	/** Somebody has been knocked down by somebody else. */
	public onFelled: (by: Body, target: Body) => void = () => {};
	/** Something that others nearby can hear. */
	public onSound: (by: Body, kind: "swing" | "fight" | "shot") => void = () => {};

	/** Everything but people and loot. */
	private readonly scenery = new RaycastParams();
	private sceneryAt = -1;

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly screens: RemoteEvent,
	) {}

	// ── Up close ───────────────────────────────────────────────────────────

	/** A player strikes at whoever they point at, or at what is right in front of them. */
	public strikeAt(id: string, strike: Strike, aim: Vector3, early = true): void {
		const body = this.fighters.get(id);
		if (body === undefined) return;
		const { stance } = body.fighter;
		const now = os.clock();
		// Their screen may be a moment ahead of this server, and that should not cost them the strike.
		if (early && stance.phase === "recover" && stance.until > now && stance.until - now <= EARLY_SECONDS) {
			task.delay(stance.until - now + 0.01, () => this.strikeAt(id, strike, aim, false));
			return;
		}
		if (this.strike(id, strike) !== "ok") return;
		body.root.SetAttribute(SWING_WAY, this.towards(body, aim));
	}

	/** Which way a strike goes: at a rival close to where they point, so nobody swings past someone's ear. */
	private towards(body: Body, aim: Vector3): Vector3 {
		const wanted = aim.sub(body.root.Position).mul(FLAT);
		const way = wanted.Magnitude > 0.5 ? wanted.Unit : body.root.CFrame.LookVector;
		const reach = MELEE[body.fighter.melee].reach + 2;
		let best = way;
		let bestGap = reach;
		for (const other of this.fighters.inFightWith(body)) {
			if (!canHurt(body.fighter, other.fighter)) continue;
			const gap = other.root.Position.sub(body.root.Position).mul(FLAT);
			if (gap.Magnitude > bestGap || gap.Magnitude < 0.1 || gap.Unit.Dot(way) < 0.35) continue;
			best = gap.Unit;
			bestGap = gap.Magnitude;
		}
		return best;
	}

	/** `warning` is extra time to see it coming, which everyone but a player gives. */
	public strike(id: string, strike: Strike, warning = 0, lesson?: boolean, at?: string): AttackVerdict {
		const body = this.fighters.get(id);
		if (body === undefined) return "down";
		const { fighter } = body;
		// Nobody can start anything outside a fight.
		if (fighter.encounter === 0) return "peace";
		if (!isUp(fighter)) return "down";
		if (this.fighters.isHolding(id)) return "carrying";
		if (isGun(fighter.weapon)) return "busy";
		const now = os.clock();
		const lands = startStrike(fighter.stance, fighter.melee, strike, now, warning);
		if (lands === undefined) return "busy";
		// Nobody can tell beforehand which side a rival begins from. It shows in how they draw back.
		if (!body.setup.isPlayer && strike === "light" && fighter.stance.chain === 0)
			fighter.stance.side = this.rng.nextInteger(0, 2);
		const step = chainStep(fighter.stance);
		this.show({
			kind: "strike",
			id,
			strike,
			weapon: fighter.melee,
			step,
			seconds: lands - now,
			lesson,
			at,
		});
		this.fighters.refresh(id);
		task.delay(lands - now, () => this.land(body, strike, lands, step));
		this.onSound(body, "swing");
		return "ok";
	}

	/** The end of a swing: whoever is still in front and in reach is met by it. */
	private land(body: Body, strike: Strike, lands: number, step: number): void {
		const { fighter, stats } = body;
		const { stance } = fighter;
		// Knocked open, knocked down or replaced since it began.
		if (stance.phase !== strike || stance.until !== lands || this.fighters.get(body.setup.id) !== body) return;
		if (!isUp(fighter)) return;
		if (this.fighters.isHolding(body.setup.id)) {
			dropStrike(stance);
			this.fighters.refresh(body.setup.id);
			return;
		}
		const inFront = this.inFront(body, MELEE[fighter.melee].reach);
		// A bat swung with everything behind it takes all of them along.
		const all = strike === "heavy" && HEAVY_WAY[fighter.melee].sweeps;
		const targets = inFront.filter((_, index) => index === 0 || all);
		const now = os.clock();
		finishStrike(stance, fighter.melee, targets.size() > 0, now, stats);
		// Their own screen has to hear when they may step out of it.
		if (body.setup.isPlayer) task.delay(stance.stepsFrom - now + 0.01, () => this.fighters.refresh(body.setup.id));
		this.fighters.refresh(body.setup.id);
		for (const target of targets) {
			// What a player saw a moment ago and answered in time should count.
			const late = target.fighter.stance.phase !== "guard" ? this.lagOf(target) : 0;
			if (late > 0) task.delay(late, () => this.connect(body, target, strike, now, step));
			else this.connect(body, target, strike, now, step);
		}
	}

	private connect(body: Body, target: Body, strike: Strike, landed: number, step: number): void {
		if (!canHurt(body.fighter, target.fighter)) return;
		const towards = body.root.Position.sub(target.root.Position).mul(FLAT);
		const from = towards.Magnitude > 0.1 ? towards.Unit : target.root.CFrame.LookVector;
		const front = isFront(flat(target.root.CFrame.LookVector.mul(FLAT).Unit), flat(from));
		const holding = this.fighters.isHolding(target.setup.id);
		const { stance } = target.fighter;
		const open = isExposed(stance);
		const { melee } = body.fighter;
		const contact: Contact = holding ? "hit" : meet(stance, strike, front, landed, target.stats, melee);
		body.metAt = os.clock();
		this.onSound(body, "fight");
		const heavy = strike === "heavy";
		const at = target.root.Position.add(from.mul(0.9)).add(CHEST.mul(heavy ? 0.6 : 1));
		(contact === "blocked" || contact === "parried" ? target : body).practiced.add("melee");
		if (contact === "hit") {
			// Only a Boss makes the most of an opening. That is what they fight for.
			const ends = heavy && stance.reeling && body.setup.isPlayer;
			const usual = strikeDamage(melee, strike, body.stats.strength);
			const damage = math.floor(usual * (open && body.setup.isPlayer ? PUNISH : 1) + 0.5);
			this.hurt(target, ends ? ENDS_DAMAGE : damage, { by: body, heavy, at, ends });
			if (heavy && isUp(target.fighter)) this.shove(target, from.mul(-HEAVY_WAY[melee].shove));
			return;
		}
		const now = os.clock();
		let reels: boolean;
		let answer: number | undefined;
		if (contact === "parried") {
			knockOpen(body.fighter.stance, now);
			reels = this.wears(target, body, "parry");
			answer = answerTo(sideOf(melee, step), target.fighter.melee);
			if (target.setup.isPlayer) stance.side = answer;
		} else reels = this.wears(body, target, contact === "broken" ? "broken" : "guard");
		this.tellContact(target, { by: body, heavy, at }, contact, 0, false, false, false, { reels, answer });
		for (const each of [body, target]) this.watchStance(each);
	}

	/** A Boss wears down whoever stands up to them. Between everybody else it is only about who is hurt. */
	private wears(by: Body, on: Body, how: keyof typeof WEARS): boolean {
		return by.setup.isPlayer && !on.setup.isPlayer && wear(on.fighter.stance, how, os.clock(), on.stats);
	}

	/** Pushed back on their feet, but never over an edge. */
	private shove({ root }: Body, way: Vector3): void {
		const params = this.sceneryOnly();
		const under = Workspace.Raycast(root.Position.add(way), new Vector3(0, -DEEP, 0), params);
		if (under !== undefined) this.push(root, way.div(SHOVE_SECONDS), SHOVE_SECONDS);
	}

	/** Seconds this player's connection is behind, as far as it is allowed to matter. */
	private lagOf(body: Body): number {
		if (!body.setup.isPlayer) return 0;
		const player = Players.GetPlayerByUserId(body.setup.owner);
		return player !== undefined ? math.min(MOST_LAG_SECONDS, player.GetNetworkPing()) : 0;
	}

	public guard(id: string, on: boolean): void {
		const body = this.fighters.get(id);
		if (body === undefined) return;
		const { fighter, stats } = body;
		const allowed = on && fighter.encounter !== 0 && isUp(fighter) && !isGun(fighter.weapon);
		setGuard(fighter.stance, allowed && !this.fighters.isHolding(id), os.clock(), stats);
		this.fighters.refresh(id);
	}

	/** Recruits and rivals step aside like this. A player's own step is predicted on their screen. */
	public sidestep(id: string, way: Vector3): boolean {
		const body = this.fighters.get(id);
		if (body === undefined || !isUp(body.fighter) || this.fighters.isHolding(id)) return false;
		if (way.Magnitude < 0.1 || !trySidestep(body.fighter.stance, os.clock())) return false;
		this.push(body.root, way.mul(FLAT).Unit.mul(body.stats.stepStuds / STEP_SECONDS), STEP_SECONDS);
		this.tellStep(id, way);
		return true;
	}

	public tellStep(id: string, way: Vector3): void {
		this.show({ kind: "step", id, way });
	}

	/** Broken and open pass by themselves. Everyone's screen should know when. */
	private watchStance(body: Body): void {
		const { stance } = body.fighter;
		this.fighters.refresh(body.setup.id);
		if (!isExposed(stance)) return;
		task.delay(math.max(0, stance.until - os.clock()) + 0.02, () => this.fighters.refresh(body.setup.id));
	}

	/** Everybody a strike can reach, nearest first. */
	private inFront(body: Body, reach: number): Array<Body> {
		const from = this.fighters.pointOf(body);
		const facing = flat(body.root.CFrame.LookVector);
		const found = new Array<{ readonly other: Body; readonly gap: number }>();
		for (const other of this.fighters.inFightWith(body)) {
			if (!canHurt(body.fighter, other.fighter)) continue;
			const to = this.fighters.pointOf(other);
			if (!inMeleeReach(from, facing, to, reach)) continue;
			if (math.abs(other.root.Position.Y - body.root.Position.Y) > 5) continue;
			if (!fightAllowed(body.site, from, to)) continue;
			if (!this.clearLine(body.root.Position, other.root.Position)) continue;
			found.push({ other, gap: other.root.Position.sub(body.root.Position).Magnitude });
		}
		found.sort((a, b) => a.gap < b.gap);
		return found.map(({ other }) => other);
	}

	// ── Guns ───────────────────────────────────────────────────────────────

	/** Take the gun out, or put it away. */
	public draw(id: string, out?: boolean): void {
		const body = this.fighters.get(id);
		if (body === undefined || !isUp(body.fighter) || this.fighters.isHolding(id)) return;
		const { fighter, stats } = body;
		// A swing that has begun is finished first, with what it began with.
		if (fighter.stance.phase === "light" || fighter.stance.phase === "heavy") return;
		setGuard(fighter.stance, false, os.clock(), stats);
		draw(fighter, out ?? !isGun(fighter.weapon));
		this.fighters.refresh(id);
	}

	/**
	 * `cone` is half the angle a recruit's aim is off by. Players aim for
	 * themselves, and `at` is who their crosshair was on.
	 */
	public shoot(id: string, aim: Vector3, cone = 0, at?: string): AttackVerdict {
		const body = this.fighters.get(id);
		if (body === undefined) return "down";
		if (body.fighter.encounter === 0) return "peace";
		const verdict = tryShoot(body.fighter, os.clock(), this.fighters.isHolding(id));
		if (verdict === "empty") this.reload(id);
		if (verdict !== "ok" || !isGun(body.fighter.weapon)) return verdict;
		body.fired += 1;
		this.noteFire(body);
		this.onSound(body, "shot");
		this.fire(body, GUNS[body.fighter.weapon], this.onTarget(body, aim, at), cone);
		if (body.fighter.ammo === 0) this.reload(id);
		// Nothing left to load: back to what never runs out.
		if (body.fighter.ammo === 0 && body.fighter.reserve === 0) {
			task.delay(0.4, () => {
				if (body.fighter.ammo + body.fighter.reserve === 0) this.draw(id, false);
			});
		}
		this.fighters.refresh(id);
		return verdict;
	}

	private noteFire({ fighter }: Body): void {
		this.shooters.set(fighter.id, fighter.encounter);
	}

	/** Whether this very person has fired in the fight they are in. */
	public hasFired(id: string): boolean {
		const encounter = this.fighters.get(id)?.fighter.encounter ?? 0;
		return encounter !== 0 && this.shooters.get(id) === encounter;
	}

	public reload(id: string): void {
		const body = this.fighters.get(id);
		if (body === undefined || !isGun(body.fighter.weapon)) return;
		const { fighter, stats } = body;
		const gun = fighter.weapon as keyof typeof GUNS;
		if (!tryReload(fighter, os.clock(), this.fighters.isHolding(id), stats.reloadSooner)) return;
		this.show({ kind: "reload", id, gun, seconds: GUNS[gun].reload - stats.reloadSooner });
		this.fighters.refresh(id);
	}

	/** Point a gun at somebody, for everyone to see, before firing it. */
	public takeAim(body: Body, at: Vector3, seconds: number): void {
		this.face(body, at.sub(body.root.Position));
		this.show({ kind: "aim", id: body.setup.id, seconds });
	}

	/**
	 * Arms swing differently on every screen. Whoever had the crosshair on a
	 * hand that is somewhere else here still aimed at that person, so the shot
	 * goes for their chest. Only when the point really was within arm's length.
	 */
	private onTarget(body: Body, aim: Vector3, at: string | undefined): Vector3 {
		const target = at !== undefined ? this.fighters.get(at) : undefined;
		if (target === undefined || !canHurt(body.fighter, target.fighter)) return aim;
		const middle = target.root.Position;
		if (aim.sub(middle).Magnitude > ARMS_LENGTH) return aim;
		const chest = body.root.Position.add(CHEST);
		const params = this.targetsOf(body);
		const meets = (point: Vector3) => {
			const hit = Workspace.Raycast(chest, point.sub(chest).Unit.mul(GUNS.pistol.maxRange), params);
			return hit !== undefined && this.fighters.fromPart(hit.Instance) === target;
		};
		return !meets(aim) && meets(middle) ? middle : aim;
	}

	private fire(body: Body, gun: GunWeapon, aim: Vector3, cone: number): void {
		const chest = body.root.Position.add(CHEST);
		const wanted = aim.sub(chest);
		const straight = wanted.Magnitude > 0.5 ? wanted.Unit : body.root.CFrame.LookVector;
		const direction = this.scatter(straight, cone);
		this.face(body, direction);
		// Starting inside the shooter's own body means a wall can never be behind the muzzle.
		const muzzle = chest.add(direction.mul(0.8));
		const params = this.targetsOf(body);
		const damage = new Map<Body, { amount: number; pellets: number; at: Vector3; part: BasePart; near: boolean }>();
		const ends = new Array<Vector3>();
		const solid = new Array<boolean>();
		// A recruit who aims badly moves the whole pattern. The pattern itself never changes.
		const line = CFrame.lookAt(Vector3.zero, direction);
		for (const { turn, tilt } of pelletPaths(gun)) {
			const path = line
				.mul(CFrame.Angles(0, 0, math.rad(turn)))
				.mul(CFrame.Angles(math.rad(tilt), 0, 0)).LookVector;
			const hit = Workspace.Raycast(muzzle, path.mul(gun.maxRange), params);
			ends.push(hit?.Position ?? muzzle.add(path.mul(gun.maxRange)));
			const target = hit !== undefined ? this.fighters.fromPart(hit.Instance) : undefined;
			solid.push(hit !== undefined && target === undefined);
			if (hit === undefined || target === undefined || !canHurt(body.fighter, target.fighter)) continue;
			if (!fightAllowed(body.site, flat(muzzle), flat(hit.Position))) continue;
			const known = damage.get(target) ?? {
				amount: 0,
				pellets: 0,
				at: hit.Position,
				part: hit.Instance,
				near: hit.Distance <= gun.fullRange,
			};
			known.amount += pelletDamageAt(gun, hit.Distance);
			known.pellets += 1;
			damage.set(target, known);
		}
		this.show({
			kind: "shot",
			id: body.setup.id,
			gun: body.fighter.gun ?? "pistol",
			from: muzzle.add(direction.mul(1.6)),
			ends,
			solid,
		});
		if (this.isAimedAtSomeone(body, muzzle, direction, gun.maxRange)) body.practiced.add("firearms");
		for (const [target, { amount, at, part, pellets, near }] of damage) {
			// Most of a shotgun shell at once throws somebody back like a heavy blow.
			this.hurt(target, math.round(amount), {
				by: body,
				heavy: gun.pellets > 1 && near && pellets >= 3,
				at,
				part,
			});
		}
	}

	private scatter(direction: Vector3, degrees: number): Vector3 {
		if (degrees <= 0) return direction;
		const turn = this.rng.nextNumber() * math.pi * 2;
		const tilt = math.rad(degrees) * math.sqrt(this.rng.nextNumber());
		return CFrame.lookAt(Vector3.zero, direction)
			.mul(CFrame.Angles(0, 0, turn))
			.mul(CFrame.Angles(tilt, 0, 0)).LookVector;
	}

	/** An honest miss teaches as much as a hit. Shooting at the scenery teaches nothing. */
	private isAimedAtSomeone(body: Body, muzzle: Vector3, direction: Vector3, range: number): boolean {
		return this.fighters.inFightWith(body).some((other) => {
			if (!canHurt(body.fighter, other.fighter)) return false;
			const gap = other.root.Position.sub(muzzle);
			if (gap.Magnitude > range || gap.Unit.Dot(direction) < 0.97) return false;
			return this.clearLine(muzzle, other.root.Position);
		});
	}

	// ── Being hit ──────────────────────────────────────────────────────────

	/** Without a blow it simply happens, as in a lesson. */
	public hurt(target: Body, amount: number, blow?: Blow): void {
		const { fighter } = target;
		const armored = fighter.armor >= amount;
		const vest = fighter.armor > 0;
		const wasUp = isUp(fighter);
		const down = applyDamage(fighter, amount, os.clock());
		if (!wasUp) return;
		target.struckAt = os.clock();
		// Before anything is dropped, because that is what it may have cost them.
		if (down) target.doing = this.doingOf(target);
		this.onInterrupted(target.setup.id);
		if (blow !== undefined && !target.setup.isPlayer) blow.by.struck.add(target.setup.team);
		if (blow !== undefined && down) blow.by.felled.add(target.setup.team);
		if (blow !== undefined) {
			const { by, heavy } = blow;
			const { weapon } = by.fighter;
			// Whoever is hit first does not finish what they had begun.
			const stops =
				!down && stun(fighter.stance, weapon, heavy ? "heavy" : "light", os.clock(), target.stats.sturdy);
			const reels = !down && !isGun(weapon) && this.wears(by, target, heavy ? "heavy" : "light");
			this.tellContact(target, blow, "hit", amount, armored, down, vest && fighter.armor === 0, { stops, reels });
			if (!down) this.watchStance(target);
		}
		if (!down) {
			this.fighters.refresh(target.setup.id);
			return;
		}
		this.carry.loseHold(target, blow?.by);
		setGuard(fighter.stance, false, os.clock(), target.stats);
		if (!target.setup.isPlayer && isDistrict(target.site) && target.root.Position.Y > 10) {
			// Nobody can be carried down from a perch, so they end up on the ground nearby.
			const onRoof = target.root.Position.Y > ROOF_HEIGHT;
			this.fighters.place(target.setup.id, toWorld(SITES[target.site], onRoof ? ROOF_FOOT : LOOKOUT_FOOT));
		}
		let velocity = Vector3.zero;
		let strength = 0;
		if (blow !== undefined) {
			const { weapon } = blow.by.fighter;
			const [from, to] = [this.fighters.pointOf(blow.by), this.fighters.pointOf(target)];
			const { x, y, z } = fallVelocity(weapon, blow.heavy, from, to);
			strength = new Vector3(x, 0, z).Magnitude;
			velocity = this.fighters.dropAt(target.setup.id, new Vector3(x, y, z), weapon, blow.heavy);
		} else this.fighters.dropAt(target.setup.id, velocity);
		if (target.setup.savable === true) {
			this.carry.addPerson(target);
			this.onDown(target);
		}
		this.fighters.knock(target.setup.id, velocity, strength, blow?.part);
		this.fighters.refresh(target.setup.id);
		if (blow !== undefined) this.onFelled(blow.by, target);
	}

	/** Steam, or a load on a chain: it hurts and throws whoever is in the way, and nobody did it. */
	public blast(target: Body, amount: number, velocity: Vector3): void {
		this.hurt(target, amount);
		if (isUp(target.fighter)) this.push(target.root, velocity.mul(FLAT), BLAST_SECONDS);
		else this.fighters.knock(target.setup.id, velocity, velocity.Magnitude);
	}

	private doingOf({ setup, root, hurrying }: Body): Doing {
		if (this.fighters.isHolding(setup.id)) return "carrying";
		// How fast that is depends on what they wear. Standing still is never running.
		return hurrying && root.AssemblyLinearVelocity.mul(FLAT).Magnitude > RUNS_FROM ? "sprinting" : "other";
	}

	private tellContact(
		target: Body,
		{ by, heavy, at, ends }: Blow,
		contact: Contact,
		damage: number,
		armored: boolean,
		down: boolean,
		stripped = false,
		more: Tells = {},
	): void {
		by.opponent = { id: target.setup.id, at: os.clock() };
		const gap = target.root.Position.sub(by.root.Position).mul(FLAT);
		const push = gap.Magnitude > 0.1 ? gap.Unit : by.root.CFrame.LookVector;
		const { weapon } = by.fighter;
		const gives = !down && this.fighters.react(target.setup.id, { contact, weapon, heavy, armored }, at, push);
		this.show({
			kind: "contact",
			id: target.setup.id,
			by: by.setup.id,
			weapon,
			heavy,
			contact,
			at,
			push,
			damage,
			armored,
			stripped,
			down,
			gives,
			ends,
			...more,
		});
	}

	/** Reloads that have finished, guards that can go up again, and Bosses who are due back on their feet. */
	public step(bodies: ReadonlyArray<Body>): void {
		const now = os.clock();
		for (const body of bodies) {
			const { fighter } = body;
			const { phase } = fighter.stance;
			settle(fighter.stance, now);
			if (!body.setup.isPlayer && fighter.encounter !== 0)
				body.record.SetAttribute(
					FighterAttribute.Balance,
					math.round(balanceLeft(fighter.stance, now, body.stats) * 20) / 20,
				);
			if (tickReload(fighter, now) || fighter.stance.phase !== phase) this.fighters.refresh(body.setup.id);
			const since = fighter.downSince;
			if (body.setup.isPlayer && body.returns && since !== undefined && now - since >= BOSS_RETURN_SECONDS) {
				this.fighters.recover(body.setup.id);
				this.fighters.place(body.setup.id, body.returnTo);
			}
		}
	}

	/** Can these two see each other, ignoring people and loot? */
	public clearLine(from: Vector3, to: Vector3): boolean {
		return Workspace.Raycast(from, to.sub(from), this.sceneryOnly()) === undefined;
	}

	public sceneryOnly(): RaycastParams {
		// The same list for every look, made again only when somebody comes or goes.
		if (this.sceneryAt !== this.fighters.changes) {
			this.sceneryAt = this.fighters.changes;
			this.scenery.FilterType = Enum.RaycastFilterType.Exclude;
			this.scenery.FilterDescendantsInstances = [...this.fighters.models(), this.carry.folder];
		}
		return this.scenery;
	}

	/** Everything a bullet can hit: scenery, and rivals who are still up. Bystanders cannot block it. */
	private targetsOf(body: Body): RaycastParams {
		const ignored: Array<Instance> = [this.carry.folder];
		for (const other of this.fighters.all()) {
			if (!canHurt(body.fighter, other.fighter)) ignored.push(other.model);
		}
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = ignored;
		return params;
	}

	/** Held for a moment, because feet stop a single nudge almost at once. */
	private push(root: BasePart, velocity: Vector3, seconds: number): void {
		const at = new Instance("Attachment");
		const force = new Instance("LinearVelocity");
		force.Attachment0 = at;
		force.RelativeTo = Enum.ActuatorRelativeTo.World;
		force.VectorVelocity = velocity;
		force.ForceLimitMode = Enum.ForceLimitMode.PerAxis;
		force.MaxAxesForce = new Vector3(math.huge, 0, math.huge);
		force.Parent = at;
		at.Parent = root;
		Debris.AddItem(at, seconds);
	}

	/** `close` is how nearly right they may already be looking: 1 is exactly. */
	public face(body: Body, direction: Vector3, close = 0.94): void {
		const ahead = direction.mul(FLAT);
		if (ahead.Magnitude < 0.1 || ahead.Unit.Dot(body.root.CFrame.LookVector) > close) return;
		body.root.CFrame = CFrame.lookAt(body.root.Position, body.root.Position.add(ahead));
	}

	private show(event: FightEvent): void {
		this.screens.FireAllClients(event);
	}
}
