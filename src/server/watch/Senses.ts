/** What everybody on watch sees and hears, several times a second. Rays are only for whoever is near enough to matter. */

import { Body } from "server/services/FighterService";
import { Errands } from "server/watch/Errands";
import { Ground } from "server/watch/Ground";
import { Guard } from "server/watch/Guard";
import { apart, footing, shownOf, speedOf, upright, WatchTools } from "server/watch/tools";
import { Sound, Tricks } from "server/watch/Tricks";
import { isUp } from "shared/combat/combatRules";
import { WALK_SPEED } from "shared/config/balance";
import { Hint } from "shared/watch/attention";
import { Conduct, countNear, FACE_REACH, standsOut } from "shared/watch/conduct";
import {
	At,
	Eyes,
	FRONT,
	hearing,
	inBeam,
	mightSee,
	NOISES,
	RAIN_SIGHT,
	RAIN_SOUND,
	seeing,
} from "shared/watch/senses";

/** Faster than this is running. */
const RUNNING = WALK_SPEED + 2;
const STILL = 1;
/** A recruit who waits this near to a hiding place is in it. */
const IN_HIDING = 2.6;
/** Somebody who knows where you went finds you from here. */
const FINDS_WITHIN = 11;
/** Clothes give way for this long after a toss. */
const TOSSES_SHOW = 2.5;
/** People who lie there are found from here. */
const FINDS_FRIENDS = 26;
const GREET_REACH = 12;
const GREETS_AGAIN = 30;
const EARS = 4.5;

/** Somebody of ours who can be noticed. */
export interface Seen {
	readonly body: Body;
	readonly at: At;
	readonly speed: number;
	readonly dark: boolean;
	readonly hidden: boolean;
	/** Small, in the place they were told to wait. */
	readonly crouched: boolean;
	/** Only for somebody in the right clothes. */
	readonly conduct: Conduct | undefined;
}

export class Senses {
	private readonly rains: boolean;
	private readonly carried: number;
	private readonly torches: boolean;

	constructor(
		private readonly on: WatchTools,
		private readonly ground: Ground,
		private readonly guards: ReadonlyArray<Guard>,
		private readonly tricks: Tricks,
		private readonly errands: Errands,
	) {
		this.rains = ground.scene.dangers.includes("rain");
		this.carried = this.rains ? RAIN_SOUND : 1;
		this.torches = ground.scene.dangers.includes("dark");
	}

	/** The Boss, and recruits who are out on their own. Whoever follows is where the Boss is. */
	public people(boss: Body | undefined, now: number): Array<Seen> {
		const out = new Array<Seen>();
		const crowd =
			this.tricks.coat !== undefined
				? (this.ground.plan.crowd?.().map((each) => this.ground.world(each)) ?? [])
				: [];
		if (boss !== undefined && isUp(boss.fighter)) out.push(this.seenAs(boss, now, crowd));
		for (const body of this.ground.scene.crew()) {
			const { id } = body.setup;
			if (this.on.crew.isSent(id) || this.errands.isOut(id)) out.push(this.seenAs(body, now, crowd));
		}
		return out;
	}

	private seenAs(body: Body, now: number, crowd: ReadonlyArray<At>): Seen {
		const at = footing(body);
		const speed = speedOf(body);
		const { isPlayer, id } = body.setup;
		const waits = !isPlayer && !this.errands.isOut(id) && speed < STILL;
		const inPlace = waits && this.ground.hidingNear(at, IN_HIDING) !== undefined;
		return {
			body,
			at,
			speed,
			dark: this.tricks.isDark(at),
			hidden: isPlayer ? this.tricks.isHidden() : inPlace,
			crouched: waits,
			conduct: this.tricks.coat?.isOn(body) === true ? this.conductOf(body, at, speed, now, crowd) : undefined,
		};
	}

	private conductOf(body: Body, at: At, speed: number, now: number, crowd: ReadonlyArray<At>): Conduct {
		const { id, isPlayer } = body.setup;
		const { phase } = body.fighter.stance;
		const spot = this.ground.scene.spotOf(body);
		const offLimits = this.ground.plan.clothes?.offLimits?.some(
			({ x0, x1, z0, z1 }) => spot.x >= x0 && spot.x <= x1 && spot.z >= z0 && spot.z <= z1,
		);
		return {
			fights: phase !== "ready" || this.errands.isSinging(id) || (isPlayer && this.tricks.lulling !== undefined),
			carries: this.on.fighters.isHolding(id),
			tosses: isPlayer && now - this.tricks.tossedAt < TOSSES_SHOW,
			runs: speed > RUNNING,
			offLimits: offLimits === true,
			faced: false,
			among: countNear(at, crowd),
		};
	}

	public hintsFor(
		guard: Guard,
		body: Body,
		people: ReadonlyArray<Seen>,
		sounds: ReadonlyArray<Sound>,
		dt: number,
		now: number,
	): Array<Hint> {
		const eyes: Eyes = { ...guard.eyes(body), clear: this.rains ? RAIN_SIGHT : undefined };
		const head = upright(eyes.at, EARS);
		const hints = new Array<Hint>();
		for (const seen of people) {
			const sight = this.sightOf(guard, seen, eyes, head);
			if (sight !== undefined && sight.adds > 0) {
				hints.push({ ...sight, adds: sight.adds * dt });
				if (seen.body.setup.isPlayer) this.tricks.seenAt = now;
			} else if (sight !== undefined && seen.body.setup.isPlayer) this.sayHello(guard, seen, eyes, now);
			const step = this.stepsOf(seen, eyes.at, head);
			if (step !== undefined) hints.push({ ...step, adds: step.adds * dt });
		}
		for (const sound of sounds) {
			if (sound.says !== undefined && this.whoGoes(sound) !== guard) continue;
			const adds = this.heardBy(eyes.at, sound);
			const sure = NOISES[sound.kind].sure === true;
			if (adds <= 0) continue;
			hints.push({ adds, at: sound.at, cause: sound.cause, sure });
			if (sound.says !== undefined && guard.mind.alert === "calm") guard.answers = sound.says;
		}
		this.findFriends(guard, eyes, head, hints);
		return hints;
	}

	/** Undefined when they cannot see them at all, and nothing added when they see nothing wrong with them. */
	private sightOf(
		guard: Guard,
		{ at, body, conduct, crouched, dark, hidden, speed }: Seen,
		eyes: Eyes,
		head: Vector3,
	): Hint | undefined {
		if (hidden) return undefined;
		// Half the lamps are off tonight. Theirs are not.
		const unseen = dark && !(this.torches && inBeam(eyes, at));
		const target = { at, dark: unseen, still: speed < STILL };
		if (!mightSee(eyes, target)) return undefined;
		const given = this.tricks.hiding?.known === true && body.setup.isPlayer && apart(eyes.at, at) < FINDS_WITHIN;
		const shown = given ? 1 : shownOf(this.on, head, body) * (crouched ? 0.5 : 1);
		const adds = seeing(eyes, target, shown);
		if (adds <= 0) return undefined;
		if (conduct === undefined || guard.sawThrough)
			return { adds, at, cause: conduct !== undefined ? "clothes" : dark ? "dark" : "seen", sure: true };
		const faced = guard.plan.knowsAll === true && apart(eyes.at, at) <= FACE_REACH && mightSee(eyes, target);
		const stands = standsOut({ ...conduct, faced });
		return { adds: adds * stands, at, cause: conduct.fights ? "fight" : "clothes", sure: true };
	}

	/** Running carries far. Walking is only heard from right behind. */
	private stepsOf({ at, body, conduct, hidden, speed }: Seen, ears: At, head: Vector3): Hint | undefined {
		if (hidden || speed < STILL + 1) return undefined;
		const kind = speed > RUNNING ? "run" : "steps";
		// Steps belong here when they are made by somebody in the right shoes.
		if (kind === "steps" && conduct !== undefined) return undefined;
		if (apart(ears, at) > NOISES[kind].reach) return undefined;
		const adds = hearing(kind, ears, at, !this.on.combat.clearLine(head, body.root.Position), this.carried);
		return { adds, at, cause: kind === "run" ? "running" : "steps", sure: false };
	}

	private heardBy(ears: At, { at, kind }: Sound): number {
		const walled = !this.on.combat.clearLine(upright(ears, EARS), upright(at, 1.5));
		return hearing(kind, ears, at, walled, this.carried);
	}

	/** Whoever hears it best goes. The nearest may well be on another floor, and hear nothing. */
	private whoGoes(sound: Sound): Guard | undefined {
		let best: Guard | undefined;
		let most = 0;
		for (const guard of this.guards) {
			const body = guard.body();
			if (body === undefined || !guard.isFree()) continue;
			const adds = this.heardBy(footing(body), sound);
			if (adds <= most) continue;
			best = guard;
			most = adds;
		}
		return best;
	}

	/** A colleague on the floor. Asleep is strange, and knocked out is worse. */
	private findFriends(guard: Guard, eyes: Eyes, head: Vector3, hints: Array<Hint>): void {
		for (const other of this.guards) {
			const body = other.body();
			if (body === undefined || other === guard || guard.found.has(other.id)) continue;
			const fallen = body.fighter.downSince !== undefined;
			if (!fallen && !other.asleep) continue;
			const at = { ...footing(body), y: math.max(0, footing(body).y) };
			if (
				apart(eyes.at, at) > FINDS_FRIENDS ||
				!mightSee(eyes, { at, dark: this.tricks.isDark(at), still: true })
			)
				continue;
			if (!this.on.combat.clearLine(head, body.root.Position.add(new Vector3(0, 1, 0)))) continue;
			guard.found.add(other.id);
			hints.push({ adds: fallen ? 1 : 0.75, at, cause: fallen ? "fallen" : "sleeper", sure: fallen });
		}
	}

	private sayHello(guard: Guard, { at }: Seen, eyes: Eyes, now: number): void {
		if (!guard.isFree() || now < guard.greetsFrom || apart(eyes.at, at) > GREET_REACH) return;
		const way = new Vector3(at.x - eyes.at.x, 0, at.z - eyes.at.z);
		const ahead = new Vector3(eyes.facing.x, 0, eyes.facing.z);
		if (way.Magnitude < 1 || way.Unit.Dot(ahead.Unit) < math.cos(FRONT)) return;
		guard.greetsFrom = now + GREETS_AGAIN;
		guard.greet(at);
	}
}
