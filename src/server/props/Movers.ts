/** While something rolls, falls, swings or sprays: who sees it coming, whom it reaches, and what it does to them. */

import { Going, Thing } from "server/props/Thing";
import { RoomTools } from "server/props/Room";
import { ThingBlow } from "server/services/CombatService";
import { Body } from "server/services/FighterService";
import { isUp } from "shared/combat/combatRules";
import { BIG, BigId, stuffOf, ThingId } from "shared/props/kinds";
import { barrelAt, bobAt, isInZone, rolled, swung, zoneOf } from "shared/props/motion";

const FLAT = new Vector3(1, 0, 1);
const FEET = new Vector3(0, -3, 0);
const JET = 17;
const JET_BEAT = 0.15;
/** How many of those who see it coming get out of the way, when they are not on the side that did it. */
const STEPS_ASIDE = 0.35;

interface About {
	readonly people: () => ReadonlyArray<Body>;
	readonly noise: (id: ThingId, at: Vector3) => void;
	readonly darken: (thing: Thing) => void;
	/** It has hit somebody who had no idea. */
	readonly bumps: (id: string) => void;
}

/** Where something is, seen from a thing that goes this way: ahead of it, and to one side. */
export function seenFrom(thing: Thing, way: Vector3, at: Vector3): readonly [number, number] {
	const gap = at.sub(thing.core.Position).mul(FLAT);
	return [gap.Dot(way), gap.Dot(way.Cross(Vector3.yAxis))];
}

export class Movers {
	constructor(
		private readonly on: RoomTools,
		private readonly about: About,
	) {}

	/** Everybody who works with whoever did it gets out of the way, and so do some of the others. */
	public warn(thing: Thing, { by, moving }: Going): void {
		const { combat } = this.on;
		const { far, way } = moving;
		const act = BIG[moving.id].act;
		if (act === "dark" || act === "slam" || act === "spray") return;
		const zone = zoneOf(moving.id) ?? { from: 0, to: act === "roll" ? far : 9, half: 2.6, at: 0 };
		for (const body of this.about.people()) {
			if (body.setup.isPlayer || !isUp(body.fighter)) continue;
			const [ahead, aside] = seenFrom(thing, way, body.root.Position);
			if (!isInZone(zone, ahead, aside)) continue;
			const friend = body.setup.team === by.setup.team;
			if (!friend && math.random() > STEPS_ASIDE) continue;
			const side = way.Cross(Vector3.yAxis).mul(aside >= 0 ? 1 : -1);
			const wait = body === by ? 0.05 : friend ? 0.12 : body.stats.reaction;
			task.delay(wait, () => combat.sidestep(body.setup.id, side));
		}
	}

	public meet(thing: Thing, going: Going, seconds: number): void {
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
			if (act === "dark") this.about.darken(thing);
			this.about.noise(moving.id, thing.at);
			if (zone === undefined) return;
			for (const body of this.about.people()) {
				if (math.abs(body.root.Position.Y + FEET.Y - thing.at.Y) > 4) continue;
				const [ahead, aside] = seenFrom(thing, moving.way, body.root.Position);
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
			this.about.bumps(body.setup.id);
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
		for (const body of this.about.people()) {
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
		for (const body of this.about.people()) {
			const gap = body.root.Position.sub(at);
			if (math.abs(gap.Y) > 3.6 || gap.mul(FLAT).Magnitude > 2.2) continue;
			this.reach(going, body, way, beat, () => body.root.Position.sub(at).mul(FLAT).Magnitude < 3.4);
		}
	}

	private spray(thing: Thing, going: Going, seconds: number): void {
		const zone = zoneOf("hydrant")!;
		if (!going.struck) {
			going.struck = true;
			this.about.noise("hydrant", thing.at);
		}
		if (seconds - going.beat < JET_BEAT) return;
		going.beat = seconds;
		const { way } = going.moving;
		const { combat } = this.on;
		for (const body of this.about.people()) {
			if (body === going.by || !isUp(body.fighter) || body.fighter.encounter === 0) continue;
			const [ahead, aside] = seenFrom(thing, way, body.root.Position);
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
}
