/**
 * One family's pool hall while the Boss is at home: who is in it, what each of
 * them is up to, and the one thing a few of them are doing together.
 */

import { crewId, CrewService } from "server/services/CrewService";
import { Family, FIELD_SLOTS } from "server/services/FamilyService";
import { FighterService } from "server/services/FighterService";
import { Resident } from "server/services/home/Resident";
import { HallFittings } from "server/world/HallFittings";
import { giveProp } from "server/world/HandProps";
import { distance, Point } from "shared/carry/carryRules";
import { findRecruit } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { bondOf, closenessOf } from "shared/family/home/bonds";
import { waitingFarewell } from "shared/family/home/farewell";
import { Guest, isDrawnAway, nextPastime, Pastime, Room, total } from "shared/family/home/freeTime";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { isInHall, spotOf } from "shared/family/home/hall";
import { JUKEBOX_SONGS } from "shared/family/home/jukebox";
import { lineFor, Occasion, REACTIONS } from "shared/family/home/reactions";
import { nextScene, Part, Scene, SceneId, stage } from "shared/family/home/scenes";
import { signatureOf, WALKS } from "shared/family/home/signature";
import { Act } from "shared/family/home/solo";
import { Activity, ENTRANCE, whoIsAbout } from "shared/family/home/spots";
import { PARTS } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";
import { homeSite, SITES } from "shared/world/sites";
import { toLocal, toWorld } from "shared/world/worldMap";

/** How often anybody looks up from what they are doing. */
const LOOK_SECONDS = 0.2;
/** The Boss has to stand still this long before anyone comes over. */
const STANDS_STILL = 1.2;
/** With nowhere to go they try again after this. */
const TRIES_AGAIN = 5;
/** Before the same thing starts over. */
const BREATHER = [3, 7] as const;
/** Nobody waits longer than this for the others to turn up. */
const GATHERS_FOR = 15;
const BETWEEN_SCENES = [5, 12] as const;
/** Two people do not talk at the same time. */
const ONE_VOICE = 1.7;
const SNEAKING_PACE = 4.5;
/** A Copycat needs a moment to see how it is done. */
const ECHO_AFTER = 1;
/** Sleepyheads are told about it later. */
const NOTICES_AFTER = 4;
const GREETERS = 2;
const REMEMBERS_SCENES = 4;
const WAITS_FOR_ANSWER = 40;
const GAME_TABLE_X = 64;

/** Somebody who is at home. One of those who come along has a body of their own, which fights too. */
interface Person {
	readonly recruit: Recruit;
	/** What they look like and whether they are free. When that changes they start again. */
	readonly key: string;
	readonly resident?: Resident;
	readonly fighterId?: string;
	readonly busy: boolean;
	pastime: Pastime;
	/** When they get up, or nothing while they are on their way. */
	stopsAt: number | undefined;
	/** The next of the things they do here, and when. */
	turn: number;
	actsAt: number;
	gesture: GestureId | undefined;
	/** Part of what a few people do together. */
	engaged: boolean;
}

interface Playing {
	readonly scene: Scene;
	readonly since: number;
	startedAt: number | undefined;
	next: number;
	/** Called once everybody is in place. */
	readonly ready?: () => void;
}

function stay({ x, z, facing, id, prop, seated }: Activity): Pastime {
	return { at: { x, z }, facing, spot: id, prop, seated, stays: math.huge };
}

function keyOf(recruit: Recruit, at: Activity | undefined): string {
	return `${at?.id ?? "free"}:${recruit.trait}:${PARTS.map((part) => recruit.wardrobe.home[part]).join(",")}`;
}

export class Hall {
	private readonly folder = new Instance("Folder");
	private readonly people = new Map<number, Person>();
	private readonly fittings: HallFittings;
	private bossAt: Point | undefined;
	private bossSince = os.clock();
	/** Whether the Boss was in the hall when anybody last looked. */
	private bossIn = false;
	private lookAt = 0;
	private playing: Playing | undefined;
	private sceneAt = os.clock() + BETWEEN_SCENES[0];
	private readonly lately = new Array<SceneId>();
	private quietUntil = 0;
	private turns = 0;

	constructor(
		private readonly family: Family,
		private readonly fighters: FighterService,
		private readonly crew: CrewService,
		private readonly rng: Rng,
		parent: Instance,
	) {
		// Two families can both have a Lou.
		this.folder.Name = `Residents ${family.id}`;
		this.folder.Parent = parent;
		this.fittings = new HallFittings((spot) => this.toWorld(spot), this.folder, JUKEBOX_SONGS);
	}

	private toWorld(spot: Spot): Spot {
		return toWorld(SITES[homeSite(this.family.home)], spot);
	}

	private between([least, most]: readonly [number, number]): number {
		return least + (most - least) * this.rng.nextNumber();
	}

	/** Everybody who belongs here now, and nobody else. */
	public refresh(): void {
		const { state } = this.family;
		const about = whoIsAbout(state);
		const wanted = new Map<number, string>();
		for (const { recruit, at } of about) wanted.set(recruit.id, keyOf(recruit, at));
		for (const [id, { key, resident }] of this.people) {
			if (resident === undefined || wanted.get(id) === key) continue;
			resident.leave();
			this.people.delete(id);
		}
		for (const { recruit, at } of about) if (!this.people.has(recruit.id)) this.moveIn(recruit, at);
	}

	private moveIn(recruit: Recruit, at: Activity | undefined): void {
		const guest = this.guestFor(recruit, { at: ENTRANCE, facing: 90, sits: true });
		const pastime = at !== undefined ? stay(at) : nextPastime(guest, this.room(), this.rng);
		if (pastime === undefined) return;
		const resident = new Resident(recruit, this.folder, (spot) => this.toWorld(spot), pastime);
		const now = os.clock();
		// Whoever has just arrived does not all get up at the same moment.
		const stopsAt = now + pastime.stays * (0.4 + this.rng.nextNumber() * 0.6);
		const busy = at !== undefined;
		this.people.set(recruit.id, {
			...{ recruit, key: keyOf(recruit, at), resident, busy, pastime, stopsAt },
			...{ turn: 0, actsAt: now + 1.5, gesture: undefined, engaged: false },
		});
	}

	// ── Every moment ───────────────────────────────────────────────────────

	public step(): void {
		const now = os.clock();
		for (const [, { resident }] of this.people) resident?.walk();
		if (now < this.lookAt) return;
		this.lookAt = now + LOOK_SECONDS;
		this.callIn(now);
		this.watchBoss(now);
		const room = this.room();
		if (this.playing !== undefined) this.playOn(this.playing, now);
		else if (now >= this.sceneAt) this.gather(room, now);
		let sent = false;
		for (const [, person] of this.people) {
			if (person.busy || person.engaged) continue;
			if (person.stopsAt === undefined) {
				this.checkArrival(person, now);
				continue;
			}
			const guest = room.guests.find((each) => each.id === person.recruit.id);
			if (guest === undefined) continue;
			const drawn = isDrawnAway(guest, room, person.pastime.at);
			if (now < person.stopsAt && !drawn) {
				this.act(person, now);
				continue;
			}
			// One at a time, or two of them would head for the same place.
			if (sent) continue;
			const pastime = nextPastime(guest, room, this.rng, drawn ? undefined : person.pastime);
			if (pastime === undefined) person.stopsAt = now + TRIES_AGAIN;
			else {
				this.send(person, pastime);
				sent = true;
			}
		}
	}

	/** The two who come along are off duty too, until there is something to do. */
	private callIn(now: number): void {
		const { family } = this;
		const here = new Set<number>();
		for (const slot of FIELD_SLOTS) {
			const id = family.seats.get(slot);
			const fighterId = crewId(family.id, slot);
			const body = this.fighters.get(fighterId);
			const recruit = id !== undefined ? findRecruit(family.state, id) : undefined;
			if (recruit === undefined || body === undefined || !this.crew.isFree(fighterId)) continue;
			here.add(recruit.id);
			if (this.people.get(recruit.id)?.fighterId === fighterId) continue;
			this.people.get(recruit.id)?.resident?.leave();
			const at = toLocal(SITES[homeSite(family.home)], this.fighters.pointOf(body));
			const pastime: Pastime = { at, facing: 90, prop: "none", stays: 0 };
			// A moment beside the Boss first, as people do when they come in.
			const stopsAt = now + 1 + slot;
			this.people.set(recruit.id, {
				...{ recruit, key: "field", fighterId, busy: false, pastime, stopsAt },
				...{ turn: 0, actsAt: math.huge, gesture: undefined, engaged: false },
			});
		}
		for (const [id, { fighterId }] of this.people)
			if (fighterId !== undefined && !here.has(id)) this.people.delete(id);
	}

	// ── The Boss ───────────────────────────────────────────────────────────

	public bossSpot(): Point | undefined {
		const boss = this.fighters.get(`boss:${this.family.id}`);
		if (boss === undefined || boss.site !== homeSite(this.family.home) || boss.root.Position.Y > 15)
			return undefined;
		return toLocal(SITES[boss.site], this.fighters.pointOf(boss));
	}

	private watchBoss(now: number): void {
		const at = this.bossSpot();
		if (at === undefined || this.bossAt === undefined || distance(at, this.bossAt) > 1.5) {
			this.bossAt = at;
			this.bossSince = now;
		}
		const inside = at !== undefined && isInHall(at);
		const arrives = inside && !this.bossIn;
		this.bossIn = inside;
		if (arrives) this.welcome(at, now);
	}

	/** The nearest two say hello in their own way, and some people cannot help themselves. */
	private welcome(at: Point, now: number): void {
		const near = new Array<Person>();
		for (const [, person] of this.people) {
			if (person.busy || person.engaged || person.stopsAt === undefined) continue;
			if (person.recruit.trait === "scaredy") this.react(person, "fright", now);
			else if (person.gesture !== "dozing") near.push(person);
		}
		near.sort((a, b) => distance(a.pastime.at, at) < distance(b.pastime.at, at));
		near.forEach((person, index) => {
			const watches = person.recruit.trait === "cautious";
			if (index >= GREETERS && !watches) return;
			const { gesture } = signatureOf(person.recruit).greeting;
			this.face(person, at, false);
			this.perform(person, { seconds: 1.6, gesture: watches ? undefined : gesture });
			person.actsAt = now + 2.4;
		});
	}

	// ── What they know ─────────────────────────────────────────────────────

	private isSomber(): boolean {
		const { state } = this.family;
		return state.recruits.some((each) => each.fellAt !== undefined) || waitingFarewell(state) !== undefined;
	}

	public room(): Room {
		const guests = new Array<Guest>();
		for (const [, { recruit, pastime, busy, fighterId, engaged, gesture }] of this.people) {
			const { at, facing, spot } = pastime;
			const asleep = gesture === "dozing";
			const sits = fighterId === undefined;
			guests.push(this.guestFor(recruit, { at, facing, spot, busy, engaged, asleep, sits }));
		}
		const { bossAt } = this;
		const standing = os.clock() - this.bossSince >= STANDS_STILL;
		const boss = bossAt !== undefined ? { at: bossAt, standing } : undefined;
		return { guests, boss, somber: this.isSomber() };
	}

	private guestFor(recruit: Recruit, rest: Pick<Guest, "at" | "facing" | "sits"> & Partial<Guest>): Guest {
		const { state } = this.family;
		const { id, story, trait } = recruit;
		const friends = new Array<number>();
		const quarrels = new Array<number>();
		const savedBy = new Array<number>();
		const madeUp = new Array<number>();
		let mentor: number | undefined;
		for (const other of state.recruits) {
			if (other.id === id) continue;
			const bond = bondOf(state, id, other.id);
			if (bond?.quarrel !== undefined) quarrels.push(other.id);
			else if (closenessOf(bond) === "partners") friends.push(other.id);
			if (bond?.saves[tostring(other.id)] !== undefined) savedBy.push(other.id);
			if (bond?.mentor === other.id) mentor = other.id;
			if (bond?.settled === true) madeUp.push(other.id);
		}
		return { ...rest, id, story, trait, friends, quarrels, savedBy, madeUp, mentor };
	}

	// ── On their own ───────────────────────────────────────────────────────

	private send(person: Person, pastime: Pastime): void {
		person.pastime = pastime;
		person.stopsAt = undefined;
		person.turn = 0;
		person.gesture = undefined;
		const { fighterId, recruit, resident } = person;
		resident?.go(pastime);
		if (fighterId === undefined) return;
		const sneaks = pastime.sneaks === true;
		const pace = sneaks ? SNEAKING_PACE : WALKS[signatureOf(recruit).walk].pace;
		const mood = sneaks ? this.written("sneaking") : undefined;
		this.crew.relax(fighterId, { at: this.toWorld(pastime.at), facing: pastime.facing, mood, sneaks, pace });
		this.crew.lookAt(fighterId, undefined, false);
	}

	private isThere({ fighterId, resident }: Person): boolean {
		return fighterId !== undefined ? this.crew.hasSettled(fighterId) : resident?.isWalking() !== true;
	}

	private checkArrival(person: Person, now: number): void {
		const { fighterId, pastime } = person;
		if (fighterId !== undefined && !this.crew.isRelaxing(fighterId)) person.stopsAt = now + TRIES_AGAIN;
		else if (this.isThere(person)) {
			this.arrive(person, now);
			person.stopsAt = now + pastime.stays;
			const victim = pastime.startles !== undefined ? this.people.get(pastime.startles) : undefined;
			if (victim !== undefined && victim.stopsAt !== undefined && !victim.engaged) this.frighten(victim, person);
		}
	}

	private arrive(person: Person, now: number): void {
		const { fighterId, pastime } = person;
		person.actsAt = now + (pastime.sneaks === true ? 0 : 0.5);
		if (fighterId === undefined) return;
		this.crew.perform(fighterId, undefined);
		const body = this.fighters.get(fighterId);
		if (body !== undefined) giveProp(body.model, pastime.prop);
	}

	/** The next thing on their list, and from the top again after a breather. */
	private act(person: Person, now: number): void {
		const { acts, copies } = person.pastime;
		if (now < person.actsAt) return;
		if (acts === undefined || copies !== undefined) {
			if (person.gesture !== undefined) this.perform(person, { seconds: 0 });
			return;
		}
		if (person.turn >= acts.size()) {
			person.turn = 0;
			this.perform(person, { seconds: 0 });
			const again = now + this.between(BREATHER);
			// No use in starting something they will not finish.
			person.actsAt = again + total(acts) < (person.stopsAt ?? 0) ? again : math.huge;
			return;
		}
		const each = acts[person.turn];
		person.turn += 1;
		person.actsAt = now + each.seconds;
		this.perform(person, now >= this.quietUntil && !this.isSomber() ? each : { ...each, line: undefined });
	}

	// ── Showing it ─────────────────────────────────────────────────────────

	private written(gesture: GestureId): string {
		this.turns += 1;
		return writeGesture(gesture, this.turns);
	}

	private perform(person: Person, act: Act): void {
		const { fighterId, recruit, resident } = person;
		const { effect, eyes, gesture, hops, line, prop } = act;
		person.gesture = gesture;
		if (line !== undefined) this.quietUntil = os.clock() + ONE_VOICE;
		if (eyes !== undefined) {
			const at = eyes === "boss" ? this.bossAt : this.whereIs(eyes);
			if (at !== undefined) this.face(person, at, eyes === "boss");
		}
		if (resident !== undefined) resident.perform(act);
		else if (fighterId !== undefined) {
			this.crew.perform(fighterId, gesture !== undefined ? this.written(gesture) : undefined, line, hops);
			const body = this.fighters.get(fighterId);
			if (prop !== undefined && body !== undefined) giveProp(body.model, prop);
		}
		if (effect === "next song") this.fittings.playSong();
		else if (effect === "stop song") this.fittings.stopSong();
		if (gesture === undefined) return;
		for (const [, other] of this.people) {
			if (other.pastime.copies !== recruit.id || other.engaged || other.stopsAt === undefined) continue;
			task.delay(ECHO_AFTER, () => {
				if (other.pastime.copies === recruit.id && other.stopsAt !== undefined && !other.engaged) {
					this.perform(other, { seconds: act.seconds, gesture, hops });
					other.actsAt = os.clock() + act.seconds;
				}
			});
		}
	}

	private whereIs(id: number): Point | undefined {
		const other = this.people.get(id);
		return other !== undefined ? (spotOf(other.pastime.spot) ?? other.pastime.at) : undefined;
	}

	private face({ fighterId, resident }: Person, at: Point, body: boolean): void {
		const there = this.toWorld(at);
		resident?.lookAt(there, body);
		if (fighterId !== undefined) this.crew.lookAt(fighterId, there, body);
	}

	private react(person: Person, occasion: Occasion, now: number): void {
		const { trait } = person.recruit;
		const { gesture, hops } = REACTIONS[trait][occasion];
		this.perform(person, { seconds: 2, gesture, hops, line: lineFor(trait, occasion, this.rng) });
		// Whatever they were in the middle of goes on afterwards.
		person.actsAt = now + 2;
	}

	/** Boo. One of those who saw it has something to say about it, too. */
	private frighten(victim: Person, by: Person): void {
		const late = victim.recruit.trait === "sleepyhead" ? NOTICES_AFTER : 0.35;
		const still = (each: Person) => this.people.get(each.recruit.id) === each && each.stopsAt !== undefined;
		task.delay(late, () => {
			if (still(victim) && !victim.engaged) this.react(victim, "fright", os.clock());
		});
		const saw = new Array<Person>();
		for (const [, each] of this.people) {
			const near = distance(each.pastime.at, victim.pastime.at) < 16;
			if (each !== victim && each !== by && near && still(each) && !each.busy && !each.engaged) saw.push(each);
		}
		if (saw.size() === 0) return;
		const witness = saw[this.rng.nextInteger(0, saw.size() - 1)];
		task.delay(2, () => {
			if (still(witness) && !witness.engaged) this.react(witness, "fright", os.clock());
		});
	}

	/** Look at the Boss for a while. Whatever else they were doing can wait. */
	public listen(id: number, seconds: number): void {
		const person = this.people.get(id);
		if (person === undefined) return;
		if (person.engaged) this.cut();
		if (person.stopsAt === undefined) return;
		const now = os.clock();
		person.stopsAt = math.max(person.stopsAt, now + seconds);
		person.actsAt = now + seconds;
		this.perform(person, { seconds, eyes: "boss" });
	}

	// ── Together ───────────────────────────────────────────────────────────

	private gather(room: Room, now: number): void {
		this.sceneAt = now + 3;
		// With nobody to see it, it has not happened.
		if (!this.bossIn || room.somber === true) return;
		const scene = nextScene(room, this.rng, this.lately);
		if (scene !== undefined) this.begin(scene, now);
	}

	private begin(scene: Scene, now: number, ready?: () => void): void {
		this.cut();
		if (scene.id !== "hand") this.lately.push(scene.id);
		while (this.lately.size() > REMEMBERS_SCENES) this.lately.remove(0);
		this.playing = { scene, since: now, startedAt: undefined, next: 0, ready };
		for (const part of scene.cast) {
			const person = this.people.get(part.id);
			if (person === undefined) continue;
			person.engaged = true;
			if (part.stays !== true) this.place(person, part);
		}
	}

	private place(person: Person, { at, facing, prop, sneaks, spot }: Part): void {
		this.send(person, { at, facing, prop, sneaks, spot, stays: math.huge });
	}

	private playOn(playing: Playing, now: number): void {
		const { scene } = playing;
		const cast = new Array<Person>();
		for (const { id } of scene.cast) {
			const person = this.people.get(id);
			if (person !== undefined && !person.busy) cast.push(person);
		}
		if (cast.size() < scene.cast.size()) {
			this.cut();
			return;
		}
		for (const person of cast) {
			if (person.stopsAt !== undefined || !person.engaged || !this.isThere(person)) continue;
			this.arrive(person, now);
			person.stopsAt = math.huge;
		}
		if (playing.startedAt === undefined) {
			if (cast.every((each) => each.stopsAt !== undefined)) {
				playing.startedAt = now;
				playing.ready?.();
			} else if (now - playing.since > GATHERS_FOR) this.cut();
			return;
		}
		const elapsed = now - playing.startedAt;
		while (playing.next < scene.cues.size() && scene.cues[playing.next].at <= elapsed) {
			const { act, goes, leaves, who } = scene.cues[playing.next];
			const person = this.people.get(who);
			// Somebody who is still on their way holds everybody up.
			if (person !== undefined && person.engaged && person.stopsAt === undefined) {
				playing.startedAt += LOOK_SECONDS;
				return;
			}
			playing.next += 1;
			if (person === undefined) continue;
			if (act !== undefined) this.perform(person, act);
			if (goes !== undefined) this.place(person, goes);
			if (leaves === true) this.release(person, now);
		}
		if (elapsed < scene.length) return;
		const { result } = scene;
		const winner = result !== undefined ? this.people.get(result.winner) : undefined;
		if (winner !== undefined) this.fittings.scored(winner.recruit.name.split(" ")[0]);
		this.cut();
	}

	private release(person: Person, now: number): void {
		if (!person.engaged) return;
		person.engaged = false;
		person.stopsAt = now + 0.5 + this.rng.nextNumber();
		person.actsAt = math.huge;
		if (person.gesture !== undefined) this.perform(person, { seconds: 0 });
	}

	/** Over, or interrupted. Everybody is free again, wherever they are. */
	public cut(): void {
		const { playing } = this;
		if (playing === undefined) return;
		this.playing = undefined;
		const now = os.clock();
		this.sceneAt = now + this.between(BETWEEN_SCENES);
		for (const { id } of playing.scene.cast) {
			const person = this.people.get(id);
			if (person !== undefined) this.release(person, now);
		}
		if (playing.scene.id === "dance") this.fittings.stopSong();
	}

	// ── With the Boss ──────────────────────────────────────────────────────

	/** Somebody who is awake, free and close by. */
	public nearest(reach: number): Recruit | undefined {
		const { bossAt } = this;
		if (bossAt === undefined) return undefined;
		let best: Person | undefined;
		for (const [, each] of this.people) {
			if (each.busy || each.engaged || each.stopsAt === undefined || each.gesture === "dozing") continue;
			const far = distance(each.pastime.at, bossAt);
			if (far <= reach && (best === undefined || far < distance(best.pastime.at, bossAt))) best = each;
		}
		return best?.recruit;
	}

	/** What somebody thinks of what the Boss just did. */
	public comment(id: number, good: boolean): void {
		const person = this.people.get(id);
		if (person === undefined || person.engaged || person.busy || person.stopsAt === undefined) return;
		this.react(person, good ? "applause" : "win", os.clock());
		if (this.bossAt !== undefined) this.face(person, this.bossAt, true);
	}

	/** They come to the game table and hide something in their hands. `ready` is called once they are there. */
	public invite(id: number, ready: () => void): void {
		const { bossAt } = this;
		if (bossAt === undefined || !this.people.has(id)) return;
		const seat = bossAt.x > GAME_TABLE_X ? "game west" : "game east";
		const { x, z, facing } = spotOf(seat)!;
		const waits: Act = { seconds: WAITS_FOR_ANSWER, gesture: "think", eyes: "boss" };
		const cast: Array<Part> = [{ id, at: { x, z }, facing, prop: "none", spot: seat }];
		const cues = [{ at: 0.2, who: id, act: waits }];
		this.begin({ id: "hand", cast, cues, length: WAITS_FOR_ANSWER }, os.clock(), ready);
	}

	/** The hands are open. Returns whether they were still there to open them. */
	public reveal(id: number, bossWon: boolean): boolean {
		const { playing } = this;
		const person = this.people.get(id);
		if (playing?.scene.id !== "hand" || person === undefined || !person.engaged) return false;
		this.react(person, bossWon ? "lose" : "win", os.clock());
		if (!bossWon) this.fittings.scored(person.recruit.name.split(" ")[0]);
		task.delay(2.6, () => {
			if (this.playing === playing) this.cut();
		});
		return true;
	}

	/** Another record. Whoever likes to dance comes over by themselves. */
	public nextSong(): void {
		this.fittings.playSong();
		const room = this.room();
		if (room.somber === true || this.playing !== undefined) return;
		for (const lead of room.guests) {
			if (lead.busy === true || lead.asleep === true) continue;
			const scene = stage("dance", lead, room, this.rng);
			if (scene === undefined) continue;
			this.begin(scene, os.clock());
			return;
		}
	}

	// ── For whoever asks ───────────────────────────────────────────────────

	/** People with a plain body, and where they are in the world. */
	public residents(): Array<readonly [number, Spot]> {
		const out = new Array<readonly [number, Spot]>();
		for (const [id, { resident }] of this.people) if (resident !== undefined) out.push([id, resident.where()]);
		return out;
	}

	public close(): void {
		this.playing = undefined;
		for (const [, { fighterId, resident }] of this.people) {
			resident?.leave();
			if (fighterId !== undefined) this.crew.wake(fighterId);
		}
		this.people.clear();
		this.folder.Destroy();
	}
}
