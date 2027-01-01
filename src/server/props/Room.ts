/**
 * Everything a fight can use in one place: who picks up what, what is set off,
 * whom it meets and what is left of it. The server decides all of it from where
 * it says people are. Screens only show it.
 */

import { Flights } from "server/props/Flights";
import { Going, Thing } from "server/props/Thing";
import { CarryService } from "server/services/CarryService";
import { CombatService, ThingBlow } from "server/services/CombatService";
import { Body, FighterService } from "server/services/FighterService";
import { isUp, letGo, pickUp } from "shared/combat/combatRules";
import { MELEE, Strike } from "shared/combat/weapons";
import { High } from "shared/places/place";
import { handGoesTo, HURL_RECOVERS, HURL_SECONDS, HURL_WARNING, stretchTo } from "shared/props/choose";
import { ThingEvent } from "shared/props/events";
import { HELD, HeldId, isHeld } from "shared/props/held";
import { BIG, BigId, noiseOf, Placed, stuffOf, ThingId, TOUCHES } from "shared/props/kinds";
import {
	barrelAt,
	bobAt,
	isInZone,
	Moving,
	ROLL_FAR,
	rolled,
	rollSpeed,
	secondsOf,
	swung,
	zoneOf,
} from "shared/props/motion";
import { Placement, toWorld } from "shared/world/worldMap";
import { NoiseKind } from "shared/watch/senses";

const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
const FEET = new Vector3(0, -3, 0);
/** At most this many things move at once in one place. */
export const MOST_MOVING = 12;
/** And at most this many lie about that were not there at the start. */
const MOST_LEFT_OVER = 6;
/** Nothing comes to lie this near to where somebody has to be. */
const KEEPS_CLEAR = 4;
/** Being thrown against a wall, or against something. */
const WALL = { holds: 0.5, hurts: 4 };
const FURNITURE = { holds: 0.6, hurts: 5 };
const BUMPS_FROM = 9;
const JET = 17;
const JET_BEAT = 0.15;
const MOST_ROLLS = 3;
const DARK_SECONDS = 9;
/** How many of those who see it coming get out of the way, when they are not on the side that did it. */
const STEPS_ASIDE = 0.35;

export interface RoomSetup {
	readonly site: number;
	readonly placement: Placement;
	readonly things: ReadonlyArray<Placed>;
	readonly level: Instance;
	readonly isOver: () => boolean;
	/** In the place's own studs: where nothing may come to lie. */
	readonly clear?: ReadonlyArray<High>;
	/** People on watch hear it. */
	readonly hears?: (kind: NoiseKind, at: High) => void;
	/** Something has hit somebody who had no idea. */
	readonly bumps?: (id: string) => void;
	/** What a valve opens, by its number. */
	readonly pipes?: ReadonlyArray<{ readonly burst: () => void }>;
}

export interface RoomTools {
	readonly fighters: FighterService;
	readonly carry: CarryService;
	readonly combat: CombatService;
	readonly tell: (event: ThingEvent) => void;
}

interface Holding {
	readonly id: HeldId;
	left: number;
}

interface Darkness {
	readonly at: Vector3;
	readonly reach: number;
	readonly till: number;
}

export class Room {
	public readonly things = new Set<Thing>();
	private readonly held = new Map<string, Holding>();
	private readonly flights: Flights;
	private readonly dark = new Array<Darkness>();
	private readonly clear: ReadonlyArray<Vector3>;
	private moving = 0;
	private leftOver = 0;
	private sprayedAt = 0;
	/** What was used here last, for whoever copies others. */
	public last: ThingId | undefined;

	constructor(
		public readonly setup: RoomSetup,
		private readonly on: RoomTools,
	) {
		const { clear = [], level, things } = setup;
		this.clear = clear.map((spot) => this.world(spot));
		for (const placed of things) {
			const at = this.world(placed);
			const foot = new CFrame(at).mul(CFrame.Angles(0, math.rad(placed.turn ?? 0), 0));
			this.things.add(new Thing(placed.id, foot, level, placed));
		}
		this.flights = new Flights(on, {
			people: () => this.people(),
			noise: (id, at) => this.noise(id, at),
			bumps: (id) => setup.bumps?.(id),
			lands: (id, at, way) => this.leave(id, at, way),
			gives: (body, id) => this.give(body, id),
			strikes: (instance, way, by) => this.strikeInstance(instance, way, by),
			passes: (from, to, by) => this.breakBetween(from, to, by),
		});
	}

	private world(spot: High): Vector3 {
		const { x, z } = toWorld(this.setup.placement, spot);
		return new Vector3(x, spot.y ?? 0, z);
	}

	private now(): number {
		return Workspace.GetServerTimeNow();
	}

	private people(): Array<Body> {
		return this.on.fighters.all().filter((body) => body.site === this.setup.site);
	}

	private noise(id: ThingId, at: Vector3): void {
		const { hears, placement } = this.setup;
		hears?.(noiseOf(id), { x: at.X - placement.originX, y: at.Y, z: at.Z - placement.originZ });
	}

	public isDark(at: Vector3): boolean {
		const now = this.now();
		return this.dark.some((each) => now < each.till && each.at.sub(at).Magnitude <= each.reach);
	}

	// ── Hands ──────────────────────────────────────────────────────────────

	public holds(body: Body): HeldId | undefined {
		return this.held.get(body.setup.id)?.id;
	}

	/** What somebody's hand would go to right now. */
	public find(body: Body): Thing | undefined {
		if (this.holds(body) !== undefined || this.on.fighters.isHolding(body.setup.id)) return undefined;
		const feet = body.root.Position.add(FEET);
		const near = new Array<Thing>();
		for (const thing of this.things)
			if (stretchTo(feet, thing) <= TOUCHES && this.isUsable(thing, body)) near.push(thing);
		return near[handGoesTo(feet, body.root.CFrame.LookVector, near)];
	}

	public isUsable(thing: Thing, body: Body): boolean {
		const { going, id, placed, readyAt, tipped } = thing;
		if (going !== undefined || tipped || this.now() < readyAt) return false;
		if (isHeld(id)) return true;
		const { act } = BIG[id];
		if (act === "none" || this.isBusy()) return false;
		if (act === "blow") return body.fighter.encounter !== 0 && this.setup.pipes?.[placed?.works ?? 0] !== undefined;
		if (act !== "tip" && act !== "flip") return true;
		return this.isFree(thing, this.wayFrom(thing, body.root.Position));
	}

	private isBusy(): boolean {
		return this.moving + this.flights.count() >= MOST_MOVING;
	}

	/** Pick it up, or set it off. */
	public use(body: Body, thing: Thing): boolean {
		const { id } = thing;
		if (!this.things.has(thing) || !this.isUsable(thing, body)) return false;
		if (isHeld(id)) {
			this.remove(thing);
			this.give(body, id);
			return true;
		}
		this.on.combat.face(body, thing.core.Position.sub(body.root.Position));
		return this.setOff(thing, this.wayFrom(thing, body.root.Position), body);
	}

	private give(body: Body, id: HeldId): void {
		const { fighters, tell } = this.on;
		pickUp(body.fighter, id);
		this.held.set(body.setup.id, { id, left: HELD[id].blows });
		this.last = id;
		fighters.refresh(body.setup.id);
		tell({ kind: "grab", by: body.setup.id, thing: id, at: body.root.Position });
	}

	/** Out of their hands. Returns what it was. */
	private take(body: Body): HeldId | undefined {
		const holding = this.held.get(body.setup.id);
		if (holding === undefined) return undefined;
		this.held.delete(body.setup.id);
		letGo(body.fighter);
		this.on.fighters.refresh(body.setup.id);
		return holding.id;
	}

	/** Down on the floor in front of them, for somebody else. */
	public putDown(body: Body): void {
		const id = this.take(body);
		if (id === undefined) return;
		const ahead = body.root.CFrame.LookVector.mul(FLAT);
		const way = ahead.Magnitude > 0.1 ? ahead.Unit : Vector3.zAxis;
		this.leave(id, body.root.Position.add(way.mul(isUp(body.fighter) ? 2 : 0)), way);
	}

	/** It has done so many blows more. After the last it comes apart in their hands. */
	public wear(body: Body, blows: number): void {
		const holding = this.held.get(body.setup.id);
		if (holding === undefined) return;
		holding.left -= blows;
		if (holding.left > 0) return;
		const { id } = holding;
		this.take(body);
		const way = body.root.CFrame.LookVector;
		const at = CFrame.lookAt(body.root.Position, body.root.Position.add(way)).mul(new CFrame(0, 0.8, -2.2));
		this.on.tell({ kind: "breaks", thing: id, at, way });
		this.noise(id, body.root.Position);
	}

	/** Throw what they hold: at somebody in particular, to a place, or at whoever is right ahead. */
	public hurl(body: Body, target?: Body, aim?: Vector3): boolean {
		const id = this.holds(body);
		if (id === undefined || this.isBusy()) return false;
		const { combat, tell } = this.on;
		const windup = body.setup.isPlayer ? HURL_SECONDS : HURL_WARNING;
		const leaves = combat.hurl(body, windup, HURL_RECOVERS);
		if (leaves === undefined) return false;
		if (target !== undefined) combat.face(body, target.root.Position.sub(body.root.Position));
		else if (aim !== undefined) combat.face(body, aim.sub(body.root.Position));
		const busy = body.fighter.stance.until;
		tell({ kind: "hurl", by: body.setup.id, thing: id, windup });
		task.delay(windup, () => {
			if (this.holds(body) !== id) return;
			// A blow in the meantime has spoiled it.
			if (!isUp(body.fighter) || body.fighter.stance.until !== busy) return;
			this.take(body);
			this.last = id;
			this.flights.launch(body, id, this.now(), target, aim);
		});
		return true;
	}

	// ── Setting things off ─────────────────────────────────────────────────

	/** Away from whoever pushes, or the one way it can go. */
	public wayFrom({ foot, id, placed, at }: Thing, from: Vector3): Vector3 {
		if (placed?.way !== undefined) return new Vector3(placed.way.x, 0, placed.way.z).Unit;
		const ahead = foot.LookVector.mul(FLAT);
		if (id === "shelf" || id === "door" || id === "valve" || id === "switch") return ahead.Unit;
		const gap = at.sub(from).mul(FLAT);
		if (gap.Magnitude < 0.1) return id === "barrel" ? Vector3.xAxis : ahead.Unit;
		if (id !== "table" && id !== "stack") return gap.Unit;
		const side = foot.RightVector;
		const [along, across] = [gap.Dot(ahead), gap.Dot(side)];
		if (id === "table" || math.abs(along) >= math.abs(across)) return ahead.mul(along >= 0 ? 1 : -1);
		return side.mul(across >= 0 ? 1 : -1);
	}

	/** Where it will be, seen from the thing: ahead of it, and to one side. */
	private seenFrom(thing: Thing, way: Vector3, at: Vector3): readonly [number, number] {
		const gap = at.sub(thing.core.Position).mul(FLAT);
		return [gap.Dot(way), gap.Dot(way.Cross(Vector3.yAxis))];
	}

	/** Nobody who is down, nothing to carry and nowhere that matters gets buried. */
	private isFree(thing: Thing, way: Vector3): boolean {
		const zone = zoneOf(thing.id as BigId);
		if (zone === undefined) return true;
		const covers = (at: Vector3) => {
			if (math.abs(at.Y - thing.at.Y) > 5) return false;
			const [ahead, aside] = this.seenFrom(thing, way, at);
			return isInZone({ ...zone, half: zone.half + 1 }, ahead, aside);
		};
		if (this.clear.some(covers)) return false;
		for (const item of this.on.carry.board.all()) {
			if (item.district !== this.setup.site || item.carrier !== undefined) continue;
			if (covers(new Vector3(item.position.x, thing.at.Y, item.position.z))) return false;
		}
		return !this.people().some((body) => !isUp(body.fighter) && covers(body.root.Position));
	}

	private setOff(thing: Thing, way: Vector3, by: Body): boolean {
		const { id } = thing;
		if (isHeld(id) || thing.going !== undefined || this.isBusy()) return false;
		const { act, again } = BIG[id];
		const now = this.now();
		this.last = id;
		if (act === "blow") {
			this.setup.pipes?.[thing.placed?.works ?? 0]?.burst();
			thing.readyAt = now + (again ?? 0);
			thing.setReady(false);
			this.noise(id, thing.at);
			return true;
		}
		thing.setSolid(act === "spray");
		const path = act === "roll" ? this.pathOf(thing, way) : undefined;
		if (path !== undefined && path.far < 2) {
			thing.setSolid(true);
			return false;
		}
		const moving: Moving = {
			id,
			from: thing.foot,
			way,
			far: path?.far ?? 0,
			floors: path?.floors,
			hangs: thing.hangs(),
		};
		const going: Going = {
			moving,
			by,
			since: now,
			over: now + secondsOf(id, moving.far),
			met: new Set<string>(),
			struck: false,
			into: path?.into,
			bumps: path?.into !== undefined && rollSpeed(moving.far) > BUMPS_FROM,
		};
		this.moving += 1;
		thing.start(going);
		this.warn(thing, going);
		return true;
	}

	/** Everybody who works with whoever did it gets out of the way, and so do some of the others. */
	private warn(thing: Thing, { by, moving }: Going): void {
		const { combat } = this.on;
		const { far, way } = moving;
		const act = BIG[moving.id].act;
		if (act === "dark" || act === "slam" || act === "spray") return;
		const zone = zoneOf(moving.id) ?? { from: 0, to: act === "roll" ? far : 9, half: 2.6, at: 0 };
		for (const body of this.people()) {
			if (body.setup.isPlayer || !isUp(body.fighter)) continue;
			const [ahead, aside] = this.seenFrom(thing, way, body.root.Position);
			if (!isInZone(zone, ahead, aside)) continue;
			const friend = body.setup.team === by.setup.team;
			if (!friend && math.random() > STEPS_ASIDE) continue;
			const side = way.Cross(Vector3.yAxis).mul(aside >= 0 ? 1 : -1);
			const wait = body === by ? 0.05 : friend ? 0.12 : body.stats.reaction;
			task.delay(wait, () => combat.sidestep(body.setup.id, side));
		}
	}

	/** Stud by stud along the floor, down stairs, until something stops it. */
	private pathOf(thing: Thing, way: Vector3): { far: number; floors: Array<number>; into?: Instance } {
		const params = this.on.combat.sceneryOnly();
		const round = BIG.barrel.size[0] / 2;
		let floor = thing.at.Y;
		const floors = [floor];
		let into: Instance | undefined;
		let far = 0;
		while (far < ROLL_FAR) {
			const here = thing.at.add(way.mul(far));
			const from = new Vector3(here.X, floor + round + 0.1, here.Z);
			const wall = Workspace.Spherecast(from, round * 0.72, way.mul(1 + round * 0.4), params);
			if (wall !== undefined) {
				into = wall.Instance;
				break;
			}
			const under = Workspace.Raycast(from.add(way).add(new Vector3(0, 0.4, 0)), new Vector3(0, -4.2, 0), params);
			// The edge of a gallery has a railing, even where no ray finds it.
			if (under === undefined) break;
			floor = under.Position.Y;
			floors.push(floor);
			far += 1;
		}
		far = math.min(far, ROLL_FAR);
		const crowded = (at: Vector3) => !this.mayLieAt(at);
		while (far > 2 && crowded(thing.at.add(way.mul(far)))) {
			far -= 1;
			into = undefined;
		}
		return { far, floors, into };
	}

	private mayLieAt(at: Vector3): boolean {
		if (this.clear.some((spot) => spot.sub(at).mul(FLAT).Magnitude < KEEPS_CLEAR && math.abs(spot.Y - at.Y) < 5))
			return false;
		return !this.on.carry.board
			.all()
			.some(
				({ carrier, district, position }) =>
					district === this.setup.site &&
					carrier === undefined &&
					new Vector3(position.x - at.X, 0, position.z - at.Z).Magnitude < KEEPS_CLEAR,
			);
	}

	// ── While something moves ──────────────────────────────────────────────

	public isStill(): boolean {
		return this.moving === 0 && this.flights.count() === 0;
	}

	/** Every frame, as long as something moves. */
	public move(): void {
		const now = this.now();
		this.flights.move(now);
		if (this.moving === 0) return;
		for (const thing of this.things) {
			const { going } = thing;
			if (going === undefined) continue;
			this.meet(thing, going, now - going.since);
			if (now >= going.over) this.settle(thing, going, now);
		}
	}

	private meet(thing: Thing, going: Going, seconds: number): void {
		const { moving } = going;
		const { act, warns } = BIG[moving.id];
		if (seconds < warns) return;
		if (act === "roll") this.bowl(going, seconds);
		else if (act === "swing") this.sweep(going, seconds);
		else if (act === "spray") this.spray(thing, going, seconds);
		else {
			const zone = zoneOf(moving.id);
			if (going.struck || (zone !== undefined && seconds < zone.at)) return;
			going.struck = true;
			if (act === "dark") this.darken(thing);
			this.noise(moving.id, thing.at);
			if (zone === undefined) return;
			for (const body of this.people()) {
				if (math.abs(body.root.Position.Y + FEET.Y - thing.at.Y) > 4) continue;
				const [ahead, aside] = this.seenFrom(thing, moving.way, body.root.Position);
				if (isInZone(zone, ahead, aside)) this.reach(going, body, moving.way);
			}
		}
	}

	private blowOf(id: BigId, way: Vector3, body: Body): ThingBlow {
		const { holds, hurts, shoves, tumbles } = BIG[id];
		const feels = stuffOf(id) === "wood" ? "crate" : "toolbox";
		const at = body.root.Position.sub(way.mul(0.9));
		return { id, feels, hurts, holds, shoves, tumbles, way, at };
	}

	/** It gets to somebody: once, and only whoever is on the other side. */
	private reach(going: Going, body: Body, way: Vector3, key = "", stillThere?: () => boolean): void {
		const { by, met, moving } = going;
		const mark = `${body.setup.id}${key}`;
		if (met.has(mark) || body === by || !isUp(body.fighter)) return;
		met.add(mark);
		if (body.fighter.encounter === 0 && by.fighter.encounter === 0 && body.setup.team !== by.setup.team) {
			this.setup.bumps?.(body.setup.id);
			return;
		}
		const { combat } = this.on;
		const hit = () => combat.hitWith(by, body, this.blowOf(moving.id, way, body));
		// What they did about it a moment ago, on their own screen, counts.
		const late = combat.lagOf(body);
		if (late > 0 && stillThere !== undefined) task.delay(late, () => stillThere() && hit());
		else hit();
	}

	private bowl(going: Going, seconds: number): void {
		const { moving } = going;
		const { warns, size } = BIG.barrel;
		const ahead = rolled(seconds - warns, moving.far);
		if (ahead >= moving.far) return;
		const at = barrelAt(moving, seconds);
		const wide = size[1] / 2 + 0.9;
		for (const body of this.people()) {
			const gap = body.root.Position.sub(at);
			// Over the top of it is also out of the way.
			if (gap.Y > 3.4 || gap.Y < -1) continue;
			const [along, across] = [gap.Dot(moving.way), gap.Dot(moving.way.Cross(Vector3.yAxis))];
			if (math.abs(across) > wide || along < -0.6 || along > size[0] / 2 + 1.1) continue;
			const stays = () => {
				const now = body.root.Position.sub(at);
				return math.abs(now.Dot(moving.way.Cross(Vector3.yAxis))) < wide + 0.5 && now.Y < 3.4;
			};
			this.reach(going, body, moving.way, "", stays);
		}
	}

	private sweep(going: Going, seconds: number): void {
		const { moving } = going;
		const since = seconds - BIG.hanging.warns;
		const turning = swung(since + 0.02, moving.hangs ?? 1) - swung(since, moving.hangs ?? 1);
		// Near the end it only dangles.
		if (math.abs(turning) < 0.45) return;
		const at = bobAt(moving, seconds);
		const way = moving.way.mul(turning > 0 ? 1 : -1);
		const beat = `${turning > 0 ? "out" : "back"}${math.floor(since / 1.5)}`;
		for (const body of this.people()) {
			const gap = body.root.Position.sub(at);
			if (math.abs(gap.Y) > 3.6 || gap.mul(FLAT).Magnitude > 2.2) continue;
			this.reach(going, body, way, beat, () => body.root.Position.sub(at).mul(FLAT).Magnitude < 3.4);
		}
	}

	private spray(thing: Thing, going: Going, seconds: number): void {
		const zone = zoneOf("hydrant")!;
		if (!going.struck) {
			going.struck = true;
			this.noise("hydrant", thing.at);
		}
		if (seconds - this.sprayedAt < JET_BEAT && seconds >= this.sprayedAt) return;
		this.sprayedAt = seconds;
		const { way } = going.moving;
		const { combat } = this.on;
		for (const body of this.people()) {
			if (body === going.by || !isUp(body.fighter) || body.fighter.encounter === 0) continue;
			const [ahead, aside] = this.seenFrom(thing, way, body.root.Position);
			if (!isInZone(zone, ahead, aside) || math.abs(body.root.Position.Y - thing.core.Position.Y) > 4) continue;
			if (!combat.clearLine(thing.core.Position.add(way.mul(1.2)), body.root.Position)) continue;
			if (!going.met.has(body.setup.id) && combat.opposes(going.by, body)) {
				going.met.add(body.setup.id);
				combat.stagger(body, BIG.hydrant.holds);
			}
			// Weaker the farther away, so that there is always a way out of it.
			combat.carryAlong(body, way.mul(JET * (1.15 - ahead / zone.to)), JET_BEAT + 0.03);
		}
	}

	private darken(thing: Thing): void {
		const reach = thing.placed?.reach ?? 30;
		this.dark.push({ at: thing.at, reach, till: this.now() + DARK_SECONDS });
		this.on.tell({ kind: "dark", at: thing.at, reach, seconds: DARK_SECONDS });
	}

	/** It is over: what stays, and what is left of the rest. */
	private settle(thing: Thing, going: Going, now: number): void {
		const { id, way } = going.moving;
		const { act, again, leaves } = BIG[id];
		this.moving -= 1;
		thing.stop(now);
		if (act === "tip") {
			this.remove(thing);
			this.on.tell({ kind: "breaks", thing: id, at: thing.core.CFrame, way });
			(leaves ?? []).forEach((left, index) => {
				const ahead = way.mul(3 + index * 2.4).add(way.Cross(Vector3.yAxis).mul(index * 2 - 0.8));
				this.leave(left, thing.at.add(ahead).add(new Vector3(0, 1, 0)), way);
			});
			return;
		}
		thing.wantsSolid = thing.isSolid();
		if (act === "flip") {
			thing.tipped = true;
			return;
		}
		thing.readyAt = now + (again ?? 0);
		if (act !== "roll") return;
		thing.worn += 1;
		if (going.bumps === true) {
			this.on.tell({ kind: "bump", thing: id, at: thing.core.Position, way });
			this.noise(id, thing.at);
			if (going.into !== undefined) this.strikeInstance(going.into, way, going.by);
		}
		if (thing.worn >= MOST_ROLLS) this.breakUp(thing, way);
	}

	// ── What happens to things ─────────────────────────────────────────────

	private remove(thing: Thing): void {
		if (!this.things.delete(thing)) return;
		if (thing.placed === undefined) this.leftOver -= 1;
		thing.remove();
	}

	private breakUp(thing: Thing, way: Vector3): void {
		if (!this.things.has(thing)) return;
		this.on.tell({ kind: "breaks", thing: thing.id, at: thing.core.CFrame, way });
		this.noise(thing.id, thing.at);
		this.remove(thing);
	}

	/** Something lies here now, if it is not in the way. */
	private leave(id: HeldId, near: Vector3, way: Vector3): void {
		const params = this.on.combat.sceneryOnly();
		const onward = way.mul(FLAT).Magnitude > 0.1 ? way.mul(FLAT).Unit : Vector3.xAxis;
		// Not inside anybody, and not in the way of anything.
		let spot = near.add(new Vector3(0, 0.5, 0));
		for (let i = 0; i < 4 && (this.isTaken(spot) || !this.mayLieAt(spot.add(FEET))); i++) {
			const farther = spot.add(onward.mul(1.6));
			if (Workspace.Raycast(spot, onward.mul(2.4), params) !== undefined) break;
			spot = farther;
		}
		const under = Workspace.Raycast(spot, new Vector3(0, -40, 0), params);
		if (under === undefined || this.leftOver >= MOST_LEFT_OVER) return;
		const at = under.Position;
		const turn = CFrame.Angles(0, math.random() * 2, 0);
		this.leftOver += 1;
		this.things.add(new Thing(id, CFrame.lookAt(at, at.add(onward)).mul(turn), this.setup.level));
	}

	private isTaken(at: Vector3): boolean {
		return this.people().some(({ root }) => {
			const gap = root.Position.sub(at);
			return math.abs(gap.Y) < 5 && gap.mul(FLAT).Magnitude < 1.9;
		});
	}

	private thingOf(instance: Instance): Thing | undefined {
		for (const thing of this.things) if (thing.core === instance) return thing;
		return undefined;
	}

	private strikeInstance(instance: Instance, way: Vector3, by: Body): void {
		const thing = this.thingOf(instance);
		if (thing !== undefined) this.knock(thing, way, 2, by);
	}

	/** Somebody or something hits it. 2 is as hard as a heavy blow. */
	private knock(thing: Thing, way: Vector3, force: 1 | 2, by: Body): void {
		const { going, id, tipped } = thing;
		if (going !== undefined) return;
		const ahead = way.mul(FLAT);
		if (ahead.Magnitude < 0.05) return;
		const unit = ahead.Unit;
		if (isHeld(id)) {
			if (force === 2 && HELD[id].thrown.breaks) this.breakUp(thing, unit);
			else this.on.tell({ kind: "knock", thing: id, at: thing.core.Position, way: unit });
			return;
		}
		const { act, tough } = BIG[id];
		if (tough !== undefined) {
			thing.worn += force;
			if (thing.worn >= tough) {
				this.breakUp(thing, unit);
				return;
			}
		} else if (force === 2 && !tipped && act !== "blow" && act !== "dark" && this.now() >= thing.readyAt) {
			const along = act === "tip" ? this.wayFrom(thing, thing.at.sub(unit.mul(4))) : unit;
			if ((act !== "tip" || this.isFree(thing, along)) && this.setOff(thing, along, by)) return;
		}
		this.on.tell({ kind: "knock", thing: id, at: thing.core.Position, way: unit });
	}

	/** Windows and planks hold nobody and nothing up. Whatever goes through them goes on. */
	private breakBetween(from: Vector3, to: Vector3, by: Body): boolean {
		let any = false;
		for (const thing of this.things) {
			const { core, going, id } = thing;
			if (going !== undefined || isHeld(id) || BIG[id].act !== "none") continue;
			const [a, b] = [core.CFrame.PointToObjectSpace(from), core.CFrame.PointToObjectSpace(to)];
			const half = core.Size.div(2).add(new Vector3(0.6, 0.6, 0.9));
			const crosses = [0, 0.25, 0.5, 0.75, 1].some((share) => {
				const at = a.Lerp(b, share);
				return math.abs(at.X) < half.X && math.abs(at.Y) < half.Y && math.abs(at.Z) < half.Z;
			});
			if (!crosses && a.Z * b.Z > 0) continue;
			const where = a.Lerp(b, math.abs(a.Z) / math.max(0.01, math.abs(a.Z) + math.abs(b.Z)));
			if (!crosses && (math.abs(where.X) > half.X || math.abs(where.Y) > half.Y)) continue;
			this.knock(thing, to.sub(from), 2, by);
			any = true;
		}
		return any;
	}

	/** A blow sends somebody this way. Whatever stands there gives them a second one, and does not stay as it was. */
	public shoved(target: Body, way: Vector3, by: Body): void {
		const { combat, tell } = this.on;
		const from = target.root.Position;
		const unit = way.Unit;
		const far = way.Magnitude + 1.5;
		const through = this.breakBetween(from, from.add(unit.mul(far)), by);
		const wall = Workspace.Raycast(from.sub(new Vector3(0, 0.9, 0)), unit.mul(far), combat.sceneryOnly());
		if (wall === undefined) {
			if (through) combat.stagger(target, 0.25, 2);
			return;
		}
		const thing = this.thingOf(wall.Instance);
		if (isUp(target.fighter)) {
			const { holds, hurts } = thing !== undefined ? FURNITURE : WALL;
			combat.stagger(target, holds, hurts);
			tell({ kind: "slam", id: target.setup.id, at: wall.Position, way: unit });
			this.noise("crate", wall.Position);
		}
		if (thing !== undefined) this.knock(thing, unit, 2, by);
	}

	/** The end of somebody's swing: what they hold suffers for it, and so does whatever else was in the way. */
	public landed(by: Body, strike: Strike, touched: number): void {
		const { melee } = by.fighter;
		const heavy = strike === "heavy";
		if (touched === 0 || heavy) {
			const feet = by.root.Position.add(FEET);
			const facing = by.root.CFrame.LookVector.mul(FLAT);
			const reach = MELEE[melee].reach - 1;
			const hit = new Array<Thing>();
			for (const thing of this.things) {
				if (thing.going !== undefined || math.abs(thing.at.Y - feet.Y) > 5) continue;
				if (isHeld(thing.id) || stretchTo(feet, thing) > reach) continue;
				const gap = thing.at.sub(feet).mul(FLAT);
				if (gap.Magnitude > 0.5 && gap.Unit.Dot(facing.Unit) < 0.55) continue;
				hit.push(thing);
			}
			const first = hit[handGoesTo(feet, facing, hit)] ?? hit[0];
			if (first !== undefined) {
				this.knock(first, facing, heavy ? 2 : 1, by);
				if (touched === 0) this.wear(by, 1);
			}
		}
		// Brought down with everything behind it, a chair is only good for that once.
		if (touched > 0 && this.holds(by) !== undefined) this.wear(by, heavy ? 2 : 1);
	}

	// ── A few times a second ───────────────────────────────────────────────

	public step(): void {
		const now = this.now();
		for (const thing of this.things) {
			if (thing.going !== undefined) continue;
			if (thing.wantsSolid && !this.isStoodIn(thing)) {
				thing.wantsSolid = false;
				thing.setSolid(true);
			}
			if (!thing.tipped && now >= thing.readyAt) thing.setReady(true);
		}
		for (const [id] of this.held) {
			const body = this.on.fighters.get(id);
			if (body === undefined) this.held.delete(id);
			else if (!isUp(body.fighter) || this.on.fighters.isHolding(id)) this.putDown(body);
		}
	}

	private isStoodIn({ core }: Thing): boolean {
		const half = core.Size.div(2).add(new Vector3(1, 2.6, 1));
		return this.people().some((body) => {
			const at = core.CFrame.PointToObjectSpace(body.root.Position);
			return math.abs(at.X) < half.X && math.abs(at.Y) < half.Y && math.abs(at.Z) < half.Z;
		});
	}

	/** Nobody takes a chair home. */
	public close(): void {
		for (const [id] of this.held) {
			const body = this.on.fighters.get(id);
			if (body === undefined) continue;
			letGo(body.fighter);
			this.on.fighters.refresh(id);
		}
		this.held.clear();
		for (const thing of this.things) thing.remove();
		this.things.clear();
	}

	/** Whether somebody stands where it would go. */
	public wouldMeet(thing: Thing, by: Body, foe: Body): boolean {
		if (isHeld(thing.id)) return true;
		const way = this.wayFrom(thing, by.root.Position);
		const [ahead, aside] = this.seenFrom(thing, way, foe.root.Position);
		const { act } = BIG[thing.id];
		if (act === "dark") return foe.fighter.gun !== undefined;
		if (act === "blow") return false;
		const zone = zoneOf(thing.id) ?? {
			from: 1,
			to: act === "roll" ? 26 : 8,
			half: act === "roll" ? 2.4 : 2,
			at: 0,
		};
		return isInZone(zone, ahead, aside) && math.abs(foe.root.Position.Y - by.root.Position.Y) < 6;
	}

	/** For tests in the running game: how it looks right now. */
	public count(): { readonly things: number; readonly moving: number; readonly held: number } {
		return { things: this.things.size(), moving: this.moving + this.flights.count(), held: this.held.size() };
	}
}
