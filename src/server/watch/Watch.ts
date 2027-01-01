/**
 * A place where people are on watch. A job says who walks where and what there
 * is to use, and this does the rest: who notices whom, hiding, distracting,
 * putting to sleep, borrowed clothes, and the moment it gets loud. Until then
 * nobody is in any fight, and after that it is the usual one.
 */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Alarm } from "server/watch/Alarm";
import { Chatter } from "server/watch/Chatter";
import { Coat } from "server/watch/Coat";
import { Errands } from "server/watch/Errands";
import { Ground, TOUCH } from "server/watch/Ground";
import { Guard } from "server/watch/Guard";
import { Senses } from "server/watch/Senses";
import { apart, footing, speedOf, upright, WatchTools } from "server/watch/tools";
import { Sound, Tricks } from "server/watch/Tricks";
import { isGun } from "shared/combat/weapons";
import { PlayerAttribute } from "shared/tags";
import { Cause, Hint } from "shared/watch/attention";
import { WatchMood } from "shared/watch/events";
import { pick, WAKES } from "shared/watch/lines";
import { Place, Tally, WatchPlan } from "shared/watch/plan";
import { At, NoiseKind } from "shared/watch/senses";

const HIDING_NEAR = 24;
/** After a swing it takes this long until a weapon goes away again. */
const ARMED_SECONDS = 3;
/** These were meant to be heard. Nobody counts them against you. */
const MEANT: ReadonlyArray<Cause> = ["toss", "noise", "sleeper", "fallen"];

export class Watch {
	public readonly guards = new Array<Guard>();
	private readonly ground: Ground;
	private readonly tricks: Tricks;
	private readonly senses: Senses;
	private readonly alarm: Alarm;
	private readonly errands: Errands;
	private readonly chatter: Chatter;
	private readonly sounds = new Array<Sound>();
	private readonly downed = new Set<string>();
	private armedBody: Model | undefined;
	private ended = false;
	private noticed = 0;
	private stopped = 0;
	private slept = 0;
	private knocked = 0;
	private shots = 0;
	private steppedAt = os.clock();
	private rope = "";
	private armed: boolean | undefined;
	private swungAt = -math.huge;

	constructor(
		private readonly on: WatchTools,
		private readonly scene: Scene,
		plan: WatchPlan,
	) {
		const { guards } = this;
		const { clothes } = plan;
		const coat = clothes && new Coat(on.fighters, scene.on.families, scene.family, clothes.outfit);
		this.ground = new Ground(scene, plan);
		this.errands = new Errands(on, (guard) => this.putToSleep(guard));
		this.tricks = new Tricks(on, this.ground, guards, coat, {
			hears: (sound) => this.hear(sound),
			feels: (guard, hint) => this.feel(guard, [hint], 0),
			sleeps: (guard) => this.putToSleep(guard),
		});
		this.senses = new Senses(on, this.ground, guards, this.tricks, this.errands);
		this.alarm = new Alarm(on, this.ground, guards, () => this.stopSneaking());
		this.chatter = new Chatter(on, guards, scene.rng);
		for (const each of plan.guards) this.post(each);
		on.crew.setStoreys(scene.site, plan.storeys === true);
		this.setMood("quiet");
	}

	// ── For the job ────────────────────────────────────────────────────────

	public isLoud(): boolean {
		return this.alarm.loud;
	}

	public tally(): Tally {
		const { loud, why } = this.alarm;
		const { noticed, stopped, slept, knocked, shots } = this;
		return { loud, why, noticed, stopped, asleep: slept, knockedOut: knocked, shots };
	}

	/** Something in the place makes a noise: a door, a crate, a pipe. */
	public noise(kind: NoiseKind, at: Place): void {
		const world = this.ground.world(at);
		this.hear({ kind, at: world, cause: kind === "fight" ? "fight" : kind === "shot" ? "shot" : "noise" });
	}

	/** Something has flown or rolled into somebody who had no idea. Now he has one. */
	public bump(id: string): void {
		const guard = this.guards.find((each) => each.id === id);
		const body = guard?.body();
		if (guard === undefined || body === undefined || this.alarm.loud || !guard.isAwake()) return;
		this.feel(guard, [{ adds: 1, at: footing(body), cause: "poke", sure: true }], 0);
	}

	/** Something up in the sky that nobody can help looking at. Whoever suspects nothing stands there for a while. */
	public dazzle(at: Place, seconds: number, lines: ReadonlyArray<string>): void {
		if (this.alarm.loud) return;
		const faces = this.ground.world(at);
		for (const guard of this.guards)
			if (guard.isFree())
				guard.run([{ faces, act: "peer", says: pick(lines, this.scene.rng.nextNumber()), seconds }]);
	}

	/** Everybody knows, for a reason only the job knows. */
	public raise(why = "everybody knows"): void {
		this.alarm.goLoud(undefined, why, true);
	}

	public isHidden(): boolean {
		return this.tricks.isHidden();
	}

	/** In the clothes of this place. */
	public isDressed(): boolean {
		const boss = this.scene.boss();
		return boss !== undefined && this.tricks.coat?.isOn(boss) === true;
	}

	// ── While it lasts ─────────────────────────────────────────────────────

	/** Call it a few times a second. */
	public step(): void {
		const { alarm, guards, scene, tricks } = this;
		const now = os.clock();
		const dt = math.min(0.5, now - this.steppedAt);
		this.steppedAt = now;
		if (this.ended || !scene.stage.live) return;
		// Again and again, for a Boss who was away for a moment.
		this.setMood(alarm.loud ? "loud" : "quiet");
		this.countDown();
		tricks.runGadgets(now);
		if (alarm.loud) {
			alarm.spread(now);
			for (const guard of guards) if (guard.plan.harmless === true) guard.step();
			return;
		}
		const boss = scene.boss();
		tricks.watchHands(boss);
		tricks.watchHiding(boss);
		this.leadCrew(boss);
		this.showArms(now, boss);
		this.errands.step(now);
		const people = this.senses.people(boss, now);
		const sounds = [...this.sounds];
		this.sounds.clear();
		for (const guard of guards) {
			const body = guard.body();
			if (body === undefined) continue;
			const expected = guard.plan.expects?.() === true;
			if (!expected && guard.isAwake() && !guard.held && guard.mind.alert !== "alarmed") {
				// Coming back from a dropped connection puts everybody into the fight. Not here.
				if (body.fighter.encounter !== 0) alarm.disarm(guard.id);
				this.feel(guard, this.senses.hintsFor(guard, body, people, sounds, dt, now), dt);
			}
			guard.step();
			if (alarm.loud) return;
			guard.show(guard.asleep ? "asleep" : guard.mind.alert);
		}
		this.chatter.startChats(now);
	}

	/** An order came in. */
	public told(recruit: Body): void {
		this.errands.end(recruit.setup.id);
	}

	/** Nobody sneaks with a bat over their shoulder. It comes out as soon as there is somebody to stop. */
	private showArms(now: number, boss: Body | undefined): void {
		const { fighters } = this.on;
		const armed =
			now - this.swungAt < ARMED_SECONDS ||
			(boss !== undefined && isGun(boss.fighter.weapon)) ||
			this.guards.some((guard) => guard.mind.alert === "alarmed" && guard.isAwake());
		// Somebody who has just come back holds whatever they like.
		if (armed === this.armed && boss?.model === this.armedBody) return;
		this.armedBody = boss?.model;
		this.armed = armed;
		for (const body of [boss, ...this.scene.crew()]) if (body !== undefined) fighters.draw(body.setup.id, armed);
	}

	private stopSneaking(): void {
		for (const body of [this.scene.boss(), ...this.scene.crew()])
			if (body !== undefined && !this.scene.stage.closed) this.on.fighters.draw(body.setup.id, true);
		this.tricks.letGo();
		this.tricks.comeOut();
		this.errands.endAll();
		this.on.crew.setQuiet(this.scene.family.id, false);
	}

	/** Done here: nothing of it goes home with anybody. */
	public end(): void {
		if (this.ended) return;
		this.ended = true;
		this.stopSneaking();
		this.tricks.end();
		this.on.crew.setStoreys(this.scene.site, false);
		this.setMood(undefined);
	}

	public isOver(): boolean {
		return this.ended || this.scene.stage.closed;
	}

	private isQuiet(): boolean {
		return !this.alarm.loud && !this.ended && this.scene.stage.live;
	}

	private setMood(mood: WatchMood | undefined): void {
		const { family } = this.scene;
		if (!family.gone) family.player.SetAttribute(PlayerAttribute.Watch, mood);
	}

	public choreFor(boss: Body): Chore | undefined {
		return this.isQuiet() ? this.tricks.choreFor(boss) : undefined;
	}

	public toss(boss: Body, aim: Vector3): void {
		if (this.isQuiet()) this.tricks.toss(boss, aim);
	}

	private hear(sound: Sound): void {
		if (!this.alarm.loud) this.sounds.push(sound);
	}

	private putToSleep(guard: Guard): void {
		if (guard.asleep || this.alarm.loud) return;
		guard.sleep();
		guard.show("asleep");
		this.slept += 1;
	}

	private post(plan: WatchPlan["guards"][number]): void {
		const { scene } = this.ground;
		const round = plan.round.map((stop) => ({
			...stop,
			...scene.world(stop),
			looksAt: stop.looksAt !== undefined ? scene.world(stop.looksAt) : undefined,
		}));
		const [first, second] = [plan.round[0], plan.round[1] ?? plan.round[0]];
		const { harmless, health, jacket, name, skills, weapon } = plan;
		const id = scene.hire([
			{
				name,
				weapon: weapon ?? (harmless === true ? "fists" : "bat"),
				jacket: jacket !== undefined ? Color3.fromRGB(...jacket) : undefined,
				health,
				skills,
				at: { ...first, y: first.y ?? 0 },
				walksTo: second,
				ready: (hired) => this.alarm.disarm(hired),
			},
		])[0];
		this.guards.push(new Guard(id, plan, round, this.on, scene.rng));
	}

	private countDown(): void {
		for (const guard of this.guards) {
			const body = guard.body();
			if (body?.fighter.downSince === undefined || this.downed.has(guard.id)) continue;
			this.downed.add(guard.id);
			this.knocked += 1;
			guard.release();
			if (!this.alarm.loud && guard.mind.alert === "alarmed") this.stopped += 1;
		}
	}

	// ── What they make of it ───────────────────────────────────────────────

	private feel(guard: Guard, hints: ReadonlyArray<Hint>, dt: number): void {
		const { mind } = guard;
		const worse = mind.step(dt, hints);
		if (mind.alert === "calm") return;
		if (!guard.counted && !MEANT.includes(mind.cause)) {
			guard.counted = true;
			this.noticed += 1;
		}
		if (!worse) {
			if (hints.size() > 0 && guard.follows()) guard.redirect();
			return;
		}
		if (mind.alert === "alarmed") {
			this.alarm.alarm(guard);
			return;
		}
		if (mind.alert === "searching") {
			guard.sawThrough = mind.cause === "clothes" || guard.sawThrough;
			guard.answers = undefined;
		}
		guard.worry(mind.alert === "searching" ? this.spotsToSearch(mind.about!) : []);
		if (mind.cause === "sleeper") this.goWake(guard);
	}

	/** Round about, and always past a place where he would hide himself. */
	private spotsToSearch(about: At): Array<At> {
		const out = new Array<At>();
		const near = this.ground.hidingNear(about, HIDING_NEAR);
		if (near !== undefined) {
			const place = this.ground.world(near);
			const gap = math.max(1, apart(about, place));
			// He stops short of it. Otherwise nobody could ever sit there and hold their breath.
			const share = math.max(0, 1 - 5.5 / gap);
			out.push({
				x: about.x + (place.x - about.x) * share,
				y: about.y,
				z: about.z + (place.z - about.z) * share,
			});
		}
		const turn = this.scene.rng.nextNumber() * math.pi * 2;
		for (const each of [0, 2.3, 4.4]) {
			if (out.size() >= 2) break;
			const at = { x: about.x + math.cos(turn + each) * 11, y: about.y, z: about.z + math.sin(turn + each) * 11 };
			if (this.on.combat.clearLine(upright(about, 2), upright(at, 2))) out.push(at);
		}
		return out;
	}

	private goWake(guard: Guard): void {
		const sleeper = this.guards.find((other) => {
			const body = other.asleep ? other.body() : undefined;
			return body !== undefined && guard.mind.about !== undefined && apart(footing(body), guard.mind.about) < 3;
		});
		const at = guard.mind.about;
		if (sleeper === undefined || at === undefined) return;
		const around = this.spotsToSearch(at);
		const line = pick(WAKES, this.scene.rng.nextNumber());
		guard.run([
			{ faces: at, act: "point", seconds: 0.9 },
			{ to: at, pace: 11, faces: at, act: "nudge", says: line, seconds: 1.8, done: () => this.wake(sleeper) },
			{ seconds: 1, act: "fume", done: () => guard.worry(around) },
		]);
	}

	private wake(sleeper: Guard): void {
		sleeper.wake();
		// The next time he nods off is news again.
		for (const guard of this.guards) guard.found.delete(sleeper.id);
	}

	/** Somebody strikes, lands one or shoots in this place. */
	public fought(by: Body, kind: "swing" | "fight" | "shot"): void {
		const ours = by.setup.team === this.scene.family.team;
		if (ours && kind === "shot") this.shots += 1;
		if (this.alarm.loud) return;
		if (ours) this.swungAt = os.clock();
		const at = footing(by);
		this.hear({ kind, at, cause: kind === "shot" ? "shot" : "fight" });
		if (!ours || kind !== "swing") return;
		// A calm man cannot be hurt. But he certainly notices.
		const { LookVector } = by.root.CFrame;
		for (const guard of this.guards) {
			const body = guard.body();
			if (body === undefined || !guard.isAwake() || guard.mind.alert === "alarmed") continue;
			const way = body.root.Position.sub(by.root.Position);
			if (way.Magnitude > TOUCH || way.Unit.Dot(LookVector) < 0.35) continue;
			this.feel(guard, [{ adds: 1, at, cause: "poke", sure: true }], 0);
		}
	}

	public hurt(id: string): void {
		this.alarm.interrupted(id);
	}

	// ── The crew ───────────────────────────────────────────────────────────

	/** They creep while somebody could hear them, and duck when the Boss does. */
	private leadCrew(boss: Body | undefined): void {
		if (boss === undefined) return;
		const moves = speedOf(boss) > 1;
		const mood = this.tricks.hiding !== undefined ? "hide" : moves && !this.isDressed() ? "sneaking" : undefined;
		const rope = mood ?? "none";
		if (rope === this.rope) return;
		this.rope = rope;
		this.on.crew.setQuiet(this.scene.family.id, true, mood);
	}

	/** Pointed at somebody, a recruit goes and puts them to sleep. Pointed at a hiding place, they wait in it. */
	public pointed(recruit: Body, at: Vector3): string | undefined {
		if (this.alarm.loud || this.ended) return undefined;
		this.errands.end(recruit.setup.id);
		const spot = { x: at.X, y: at.Y, z: at.Z };
		let nearest: Guard | undefined;
		let gap = 6;
		for (const guard of this.guards) {
			const body = guard.body();
			if (body === undefined || !guard.isFree()) continue;
			const away = apart(spot, footing(body));
			if (away >= gap) continue;
			nearest = guard;
			gap = away;
		}
		if (nearest !== undefined) return this.errands.send(recruit, nearest);
		const place = this.ground.hidingNear(spot, 9);
		if (place === undefined) return undefined;
		const there = this.ground.world(place);
		this.on.crew.goHold(recruit.setup.id, { x: there.x, z: there.z }, there.y);
		return `Waiting ${place.where}`;
	}
}
