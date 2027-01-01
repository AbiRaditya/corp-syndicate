/** Whatever is in the air: where it is, whom it meets first, and where it comes down. */

import { RoomTools } from "server/props/Room";
import { Body } from "server/services/FighterService";
import { isUp } from "shared/combat/combatRules";
import { isGun } from "shared/combat/weapons";
import { flightOf, flyingAt, HITS_TALL, HITS_WITHIN, meantFor, pastNobody } from "shared/props/choose";
import { HELD, HeldId } from "shared/props/held";
import { ThingId } from "shared/props/kinds";

const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
const HAND = new Vector3(0, 1.7, 0);
/** Ahead of them, so that it does not begin in a wall behind their arm. */
const OUT = 1.1;
/** Everybody but a player aims a little ahead of whoever runs. */
const LEADS = 0.5;
/** Nothing flies longer than this, whatever happens. */
const MOST_SECONDS = 2.5;

interface Flight {
	readonly id: number;
	readonly thing: HeldId;
	readonly by: Body;
	readonly from: Vector3;
	readonly to: Vector3;
	readonly seconds: number;
	readonly since: number;
	last: Vector3;
}

interface Does {
	readonly people: () => ReadonlyArray<Body>;
	readonly noise: (id: ThingId, at: Vector3) => void;
	readonly bumps: (id: string) => void;
	/** It lies on the floor near here now. */
	readonly lands: (id: HeldId, at: Vector3, way: Vector3) => void;
	readonly gives: (body: Body, id: HeldId) => void;
	/** It hits something that belongs to the room. */
	readonly strikes: (instance: Instance, way: Vector3, by: Body) => void;
	/** Goes through whatever holds nothing up on this stretch. Returns whether there was anything. */
	readonly passes: (from: Vector3, to: Vector3, by: Body) => boolean;
}

export class Flights {
	private readonly flying = new Map<number, Flight>();
	private lastId = 0;

	constructor(
		private readonly on: RoomTools,
		private readonly does: Does,
	) {}

	public count(): number {
		return this.flying.size();
	}

	/** It leaves their hand now. A player throws at whoever is right ahead, or to where they point while it is quiet. */
	public launch(by: Body, thing: HeldId, now: number, target?: Body, aim?: Vector3): void {
		const { root } = by;
		const look = root.CFrame.LookVector.mul(FLAT).Unit;
		const from = root.Position.add(HAND).add(look.mul(OUT));
		const { far } = HELD[thing].thrown;
		const to = this.goalOf(by, from, look, thing, target, aim);
		const gap = to.sub(from).mul(FLAT);
		const way = gap.Magnitude > far ? gap.Unit.mul(far) : gap;
		const goal = new Vector3(from.X + way.X, to.Y, from.Z + way.Z);
		const seconds = flightOf(from, goal, thing);
		this.lastId += 1;
		const id = this.lastId;
		this.flying.set(id, { id, thing, by, from, to: goal, seconds, since: now, last: root.Position.add(HAND) });
		this.on.combat.face(by, goal.sub(from));
		this.on.tell({ kind: "flies", flight: id, by: by.setup.id, thing, from, to: goal, seconds });
	}

	private goalOf(
		by: Body,
		from: Vector3,
		look: Vector3,
		thing: HeldId,
		target: Body | undefined,
		aim: Vector3 | undefined,
	): Vector3 {
		if (aim !== undefined) return aim;
		const others = this.does.people().filter((body) => isUp(body.fighter) && this.on.combat.opposes(by, body));
		const spots = others.map((body) => body.root.Position);
		const meant = target ?? others[meantFor(from, look, HELD[thing].thrown.far, spots)];
		if (meant === undefined) return pastNobody(from, look, thing, by.root.Position.Y - 3);
		const at = meant.root.Position;
		if (by.setup.isPlayer) return at;
		return at.add(meant.root.AssemblyLinearVelocity.mul(FLAT).mul(flightOf(from, at, thing) * LEADS));
	}

	public move(now: number): void {
		for (const [, flight] of this.flying) this.follow(flight, now);
	}

	private follow(flight: Flight, now: number): void {
		const { by, from, last, seconds, since, to } = flight;
		const at = flyingAt(from, to, (now - since) / seconds);
		const step = at.sub(last);
		if (step.Magnitude < 0.05) return;
		flight.last = at;
		this.does.passes(last, at, by);
		const wall = Workspace.Raycast(last, step, this.on.combat.sceneryOnly());
		const reached = wall !== undefined ? wall.Position : at;
		const met = this.firstIn(flight, last, reached);
		if (met !== undefined) this.meet(flight, met, last.Lerp(reached, 0.5), step.Unit);
		else if (wall !== undefined) {
			const out = wall.Position.add(wall.Normal.mul(0.7));
			this.does.strikes(wall.Instance, step, by);
			this.end(flight, out, step.Unit, HELD[flight.thing].thrown.breaks ? "breaks" : "falls");
		} else if (now - since > MOST_SECONDS) this.end(flight, at, step.Unit, "breaks");
	}

	/** Whoever is nearest to the hand that threw it. Friends duck. */
	private firstIn({ by }: Flight, from: Vector3, to: Vector3): Body | undefined {
		const way = to.sub(from);
		const long = math.max(0.01, way.Magnitude);
		let first: Body | undefined;
		let least = math.huge;
		for (const body of this.does.people()) {
			if (body === by || body.setup.team === by.setup.team || !isUp(body.fighter)) continue;
			const gap = body.root.Position.sub(from);
			const along = math.clamp(gap.Dot(way) / long, 0, long);
			const off = gap.sub(way.Unit.mul(along));
			if (off.mul(FLAT).Magnitude > HITS_WITHIN || math.abs(off.Y) > HITS_TALL || along >= least) continue;
			first = body;
			least = along;
		}
		return first;
	}

	private meet(flight: Flight, body: Body, at: Vector3, way: Vector3): void {
		const { by, thing } = flight;
		const { combat } = this.on;
		if (!combat.opposes(by, body)) {
			// Somebody who was minding his own business.
			this.does.bumps(body.setup.id);
			this.end(flight, at, way, "falls");
			return;
		}
		const late = combat.lagOf(body);
		if (late === 0) {
			this.strike(flight, body, at, way);
			return;
		}
		// On their own screen it is still on its way. A guard or a step in that time counts.
		this.flying.delete(flight.id);
		const where = body.root.Position;
		task.delay(late, () => {
			if (body.root.Position.sub(where).mul(FLAT).Magnitude > HITS_WITHIN + 0.4) {
				this.does.lands(thing, at, way);
				this.tellEnd(flight, at, way, "falls");
			} else this.strike(flight, body, at, way);
		});
	}

	private strike(flight: Flight, body: Body, at: Vector3, way: Vector3): void {
		const { by, thing } = flight;
		const { breaks, capped, holds, hurts, shoves } = HELD[thing].thrown;
		const contact = this.on.combat.hitWith(by, body, {
			id: thing,
			feels: thing,
			hurts,
			holds,
			shoves,
			at,
			way,
			guarded: true,
			caps: capped,
		});
		const { fighter, setup } = body;
		if (contact === "parried" && fighter.spare === undefined && !isGun(fighter.weapon)) {
			this.flying.delete(flight.id);
			this.tellEnd(flight, at, way, "caught", setup.id);
			this.does.gives(body, thing);
			return;
		}
		if (contact === "hit" && capped === true) this.end(flight, at, way, "caps", setup.id);
		else
			this.end(flight, at.sub(way.mul(0.8)), way, breaks && contact !== "parried" ? "breaks" : "falls", setup.id);
	}

	private end(flight: Flight, at: Vector3, way: Vector3, how: "breaks" | "falls" | "caps", on?: string): void {
		const { by, thing } = flight;
		this.flying.delete(flight.id);
		this.tellEnd(flight, at, way, how, on);
		this.does.noise(thing, at);
		if (how === "falls") this.does.lands(thing, at, way);
		const { cloud, holds } = HELD[thing].thrown;
		if (cloud === undefined) return;
		for (const body of this.does.people()) {
			if (body.setup.id === on || !this.on.combat.opposes(by, body)) continue;
			if (body.root.Position.sub(at).Magnitude <= cloud) this.on.combat.stagger(body, holds * 0.7);
		}
	}

	private tellEnd(
		{ id, thing }: Flight,
		at: Vector3,
		way: Vector3,
		how: "breaks" | "falls" | "caps" | "caught",
		on?: string,
	): void {
		this.on.tell({ kind: "ends", flight: id, thing, at, way, how, on });
	}
}
