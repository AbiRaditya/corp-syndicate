/** From one man who knows to everybody who knows. In between he can be stopped. */

import { Ground } from "server/watch/Ground";
import { Guard, Step } from "server/watch/Guard";
import { apart, floored, footing, WatchTools } from "server/watch/tools";
import { distance } from "shared/carry/carryRules";
import { canHurt, isUp } from "shared/combat/combatRules";
import { FighterAttribute, PlayerAttribute } from "shared/tags";
import {
	bellFor,
	GASP_SECONDS,
	RING_SECONDS,
	SHOUT_REACH,
	SHOUT_SECONDS,
	SPREADS_SECONDS,
	SURPRISED,
} from "shared/watch/alarm";
import { WatchMood } from "shared/watch/events";
import { GASPS, INTERRUPTED, pick, RUNS, SHOUTS, WHY } from "shared/watch/lines";

const LOUD: WatchMood = "loud";
/** Once it is loud they are told where you are this often, as long as somebody sees you. */
const TELLS_AGAIN = 2;
const TELLS_WITHIN = 70;

export class Alarm {
	public loud = false;
	/** What gave it away. */
	public why: string | undefined;
	private toldAt = 0;

	constructor(
		private readonly on: WatchTools,
		private readonly ground: Ground,
		private readonly guards: ReadonlyArray<Guard>,
		/** Everything quiet ends here. */
		private readonly before: () => void,
	) {}

	/** Nobody can hurt them, and whatever they carry stays away. */
	public disarm(id: string): void {
		const { fighters } = this.on;
		if (this.loud) return;
		fighters.setEncounter(id, 0);
		fighters.draw(id, false);
	}

	/** One man knows. Nobody else does, until he has told them. */
	public alarm(guard: Guard): void {
		const body = guard.body();
		if (body === undefined) return;
		const { fighters } = this.on;
		guard.hold(false);
		guard.release();
		body.fighter.health = math.max(1, math.floor(body.fighter.maxHealth * SURPRISED));
		if (guard.plan.harmless !== true) fighters.draw(guard.id, true);
		fighters.setEncounter(guard.id, this.ground.scene.stage.encounter);
		this.callOut(guard, GASPS);
	}

	private callOut(guard: Guard, first: ReadonlyArray<string>): void {
		const body = guard.body();
		const at = guard.mind.about;
		if (body === undefined || at === undefined) return;
		const roll = this.ground.scene.rng.nextNumber();
		const friends = this.guards
			.filter((other) => other !== guard && other.isAwake())
			.mapFiltered((other) => other.body())
			.map((other) => footing(other));
		const alarms = (this.ground.plan.alarms ?? []).map((each) => ({ ...each, ...this.ground.scene.world(each) }));
		const bell = bellFor(footing(body), alarms, friends, guard.plan.harmless === true);
		const gasp: Step = { faces: at, act: "startled", says: pick(first, roll), seconds: GASP_SECONDS };
		const shouts: Step = {
			act: "holler",
			says: pick(SHOUTS, roll),
			seconds: SHOUT_SECONDS,
			done: () => this.goLoud(guard, undefined, false),
		};
		if (bell === undefined) {
			guard.run([gasp, shouts]);
			return;
		}
		const spot = floored(bell);
		const rings: Step = {
			faces: spot,
			act: bell.kind === "phone" ? "phone" : "ring",
			seconds: RING_SECONDS,
			done: () => {
				// Stuck on the way, they make do with their voice.
				const here = guard.body();
				const there = here !== undefined && apart(footing(here), spot) < 6;
				this.goLoud(guard, undefined, there && bell.kind !== "phone");
			},
		};
		guard.run([{ ...gasp, done: () => guard.runTo(spot, pick(RUNS, roll), rings) }]);
	}

	/** Hit in the middle of a word. They have to take another breath. */
	public interrupted(id: string): void {
		const guard = this.guards.find((each) => each.id === id);
		if (guard === undefined || guard.mind.alert !== "alarmed" || !guard.isAwake() || this.loud) return;
		this.callOut(guard, INTERRUPTED);
	}

	public goLoud(by: Guard | undefined, why: string | undefined, bell: boolean): void {
		if (this.loud) return;
		this.loud = true;
		const { scene } = this.ground;
		const who = by?.plan.name;
		this.why = why ?? (by !== undefined ? WHY[by.mind.cause] : "everybody knows");
		this.before();
		this.on.crew.setQuiet(scene.family.id, false);
		scene.family.player.SetAttribute(PlayerAttribute.Watch, LOUD);
		this.ground.tell({ kind: "loud", who, why: this.why, bell });
		const from = by?.body();
		const heard = from !== undefined ? footing(from) : undefined;
		for (const guard of this.guards) {
			const body = guard.body();
			if (body === undefined || !guard.isAwake()) continue;
			const near = bell || heard === undefined || apart(heard, footing(body)) <= SHOUT_REACH;
			if (guard === by || near) this.rouse(guard);
			else task.delay(SPREADS_SECONDS, () => !scene.stage.closed && guard.isAwake() && this.rouse(guard));
		}
		this.ground.plan.onLoud?.({ who, why: this.why });
	}

	/** From here on they fight like anybody else, and whoever cannot gets out of the way. */
	private rouse(guard: Guard): void {
		const body = guard.body();
		if (body === undefined) return;
		const { crew, fighters } = this.on;
		guard.mind.alert = "alarmed";
		guard.mind.level = 1;
		guard.release();
		guard.show("alarmed");
		if (guard.plan.harmless === true) {
			fighters.setEncounter(guard.id, 0);
			guard.run([{ act: "hide", seconds: math.huge }]);
			return;
		}
		if (body.fighter.health <= body.fighter.maxHealth * SURPRISED) body.fighter.health = body.fighter.maxHealth;
		crew.perform(guard.id, undefined);
		crew.guide(guard.id, undefined);
		body.record.SetAttribute(FighterAttribute.Eyes, undefined);
		fighters.draw(guard.id, true);
		fighters.setEncounter(guard.id, this.ground.scene.stage.encounter);
		// Nobody goes back to guard a door now. They walk their round, and come for whoever they see.
		const [from, to] = [guard.plan.round[0], guard.plan.round[1] ?? guard.plan.round[0]];
		crew.repost(guard.id, { ...this.ground.scene.world(from), floor: from.y ?? 0 }, this.ground.scene.world(to));
		this.toldAt = 0;
	}

	/** As long as one of them sees the Boss, all of them know where to go. */
	public spread(now: number): void {
		if (now < this.toldAt) return;
		this.toldAt = now + TELLS_AGAIN;
		const boss = this.ground.scene.boss();
		if (boss === undefined || !isUp(boss.fighter)) return;
		const awake = this.guards.filter((guard) => guard.isAwake() && guard.plan.harmless !== true);
		const sees = awake.some((guard) => {
			const body = guard.body()!;
			if (!canHurt(body.fighter, boss.fighter)) return false;
			if (distance(footing(body), footing(boss)) > TELLS_WITHIN) return false;
			return this.on.combat.clearLine(body.root.Position, boss.root.Position);
		});
		if (!sees) return;
		const { x, y, z } = footing(boss);
		this.on.crew.alert(
			awake.map(({ id }) => id),
			{ x, z },
			math.max(0, y),
		);
	}
}
