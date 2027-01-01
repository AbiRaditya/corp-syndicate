/**
 * One family's pool hall while the Boss is at home: who is in it, what each of
 * them is up to, and the one thing a few of them are doing together.
 */

import { crewId, CrewService } from "server/services/CrewService";
import { Family, FIELD_SLOTS } from "server/services/FamilyService";
import { FighterService } from "server/services/FighterService";
import { Resident } from "server/services/home/Resident";
import { User } from "server/services/home/ToyBox";
import { HallFittings } from "server/world/HallFittings";
import { bossId } from "server/services/CrewService";
import { aimCue, giveProp, touchBall } from "server/world/HandProps";
import { Aimed, PoolGame, Seat } from "server/services/home/PoolGame";
import { AT_REST, PoolTable } from "server/world/PoolTable";
import { distance, Point } from "shared/carry/carryRules";
import { findRecruit } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { bondOf, closenessOf } from "shared/family/home/bonds";
import { thanksFor } from "shared/family/home/coffee";
import { waitingFarewell } from "shared/family/home/farewell";
import { Guest, isDrawnAway, nextPastime, Pastime, Room, total } from "shared/family/home/freeTime";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { anyHit, DartHit, Hidden } from "shared/family/home/games";
import { facingTo, hasRoom, isClear, isInHall, spotOf } from "shared/family/home/hall";
import { JUKEBOX_SONGS } from "shared/family/home/jukebox";
import { lineFor, Occasion, REACTIONS } from "shared/family/home/reactions";
import { POSES, sitting } from "shared/family/home/photograph";
import { recitalFor } from "shared/family/home/recital";
import { nextScene, Part, Scene, SceneId, stage, WithBoss } from "shared/family/home/scenes";
import { signatureOf, WALKS } from "shared/family/home/signature";
import { Act, Effect, isToyEffect, TICS, ToyEffect } from "shared/family/home/solo";
import { Activity, ENTRANCE, whoIsAbout } from "shared/family/home/spots";
import { Shown, tellId } from "shared/family/home/tells";
import { Audience, Reply } from "shared/family/home/toys";
import { Flat, WHITE } from "shared/family/pool/physics";
import { calm } from "shared/family/pool/minds";
import { practiceShot } from "shared/family/pool/stance";
import { styleOf } from "shared/family/pool/style";
import { PoolEnd, PoolView } from "shared/family/pool/view";
import { PARTS } from "shared/family/wardrobe/outfit";
import { RemoteName } from "shared/remotes";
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
/** A cue meets the ball, and a dart leaves the hand, this long after the arm begins to move. */
const PRACTICE_SPEED = 6;
/** They stay bent over the table for this long after a shot of their own. */
const CUE_DOWN = 1.4;
const DART_AFTER = 0.34;
/** Balls that somebody left scattered are put back this long after the last shot. */
const TIDIES_AFTER = 6;
/** It takes a moment to notice what somebody else is doing to you. */
const ANSWERS_AFTER = 0.9;
/** The people around somebody turn to look, but not all at once. */
const LOOKS_UP_AFTER = 0.35;
/** Nobody leaves a table at the same moment. */
const LEAVES_APART = 1.3;
/** Nobody runs to where somebody else already is. */
const ERRAND_ROOM = 2;
/** Close enough to hand somebody a cup. */
const HANDS_OVER = 5.5;
/** Nobody answers at the very same moment. */
const ANSWERS_APART = 0.55;
const CLAPS_APART = 0.25;
const SIDES = { "game west": "west", "game east": "east", "game south": "south" } as const;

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
	/** Which way they are about to play, all by themselves at a table. */
	practises?: Flat;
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

const WITH_BOSS: Record<WithBoss, true> = { hand: true, match: true, recital: true, photograph: true };
function isWithBoss(id: Scene["id"]): id is WithBoss {
	return id in WITH_BOSS;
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
	private pool: PoolGame | undefined;
	private poolTable: PoolTable | undefined;
	private tidyAt = 0;
	private matchAt: Point | undefined;
	/** Cups of coffee, by person. */
	private readonly cups = new Map<number, number>();
	/** Somebody of the family uses one of the things that answer. */
	public onToy: ((effect: ToyEffect, by: User) => void) | undefined;

	constructor(
		private readonly family: Family,
		private readonly fighters: FighterService,
		private readonly crew: CrewService,
		private readonly rng: Rng,
		parent: Instance,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
	) {
		// Two families can both have a Lou.
		this.folder.Name = `Residents ${family.id}`;
		this.folder.Parent = parent;
		this.fittings = new HallFittings(
			(spot) => this.toWorld(spot),
			this.folder,
			JUKEBOX_SONGS,
			remotes.get(RemoteName.Glide)!,
			remotes.get(RemoteName.Pool)!,
			rng,
		);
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
		this.playPool(now);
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
		return { guests, boss, somber: this.isSomber(), match: this.matchAt };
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
		if (copies !== undefined) {
			if (person.gesture !== undefined) this.perform(person, { seconds: 0 });
			return;
		}
		if (acts === undefined || person.turn >= acts.size()) {
			// In between they do what they always do. No use in starting something they will not finish.
			const goesOn = acts !== undefined && now + 6 + total(acts) < (person.stopsAt ?? 0);
			if (person.gesture === "dozing") {
				person.actsAt = math.huge;
				return;
			}
			const tic = TICS[person.recruit.trait];
			const rests = person.gesture !== undefined && person.gesture === tic.gesture;
			this.perform(person, rests ? { seconds: 0 } : tic);
			if (rests && goesOn) person.turn = 0;
			person.actsAt = now + (rests ? this.between(BREATHER) : tic.seconds);
			return;
		}
		const each = acts[person.turn];
		person.turn += 1;
		person.actsAt = now + each.seconds;
		this.perform(person, now >= this.quietUntil && !this.isSomber() ? each : { ...each, line: undefined });
	}

	// ── Showing it ─────────────────────────────────────────────────────────

	private written(gesture: GestureId, hops = false): string {
		this.turns += 1;
		return writeGesture(gesture, this.turns, hops);
	}

	private perform(person: Person, act: Act): void {
		const { fighterId, recruit, resident } = person;
		const { answer, effect, eyes, gesture, hops, line, prop } = act;
		person.gesture = gesture;
		if (line !== undefined) this.quietUntil = os.clock() + ONE_VOICE;
		if (eyes !== undefined) {
			const at = eyes === "boss" ? this.bossAt : this.whereIs(eyes);
			if (at !== undefined) this.face(person, at, eyes === "boss");
		}
		if (resident !== undefined) resident.perform(act);
		else if (fighterId !== undefined) {
			this.crew.perform(fighterId, gesture !== undefined ? this.written(gesture, hops) : undefined, line);
			const body = this.fighters.get(fighterId);
			if (prop !== undefined && body !== undefined) giveProp(body.model, prop);
		}
		if (gesture === "line up") this.addressBall(person);
		if (effect !== undefined) this.happens(effect, person);
		if (answer !== undefined && typeIs(eyes, "number")) this.answer(person, eyes, answer);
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

	/** Something in the room moves because of what somebody does. */
	private happens(effect: Effect, person: Person): void {
		const { games } = this.fittings;
		const side = SIDES[person.pastime.spot as keyof typeof SIDES] as (typeof SIDES)[keyof typeof SIDES] | undefined;
		if (isToyEffect(effect)) this.onToy?.(effect, this.userOf(person));
		else if (effect === "next song") this.fittings.playSong();
		else if (effect === "stop song") this.fittings.stopSong();
		else if (effect === "shoot") this.practice(person);
		else if (effect === "dart" || effect === "dart good" || effect === "dart bad") {
			const good = effect === "dart" ? this.rng.nextNumber() < 0.6 : effect === "dart good";
			task.delay(DART_AFTER, () => games.throwDart(this.handOf(person), anyHit(good, this.rng)));
		} else if (side !== undefined) {
			if (effect === "push") games.dominoes.nudge(side === "west" ? "east" : "west");
			else games.dominoes.lay(side, effect === "slam");
		}
	}

	private bodyOf({ fighterId, resident }: Person): Model | undefined {
		return fighterId !== undefined ? this.fighters.get(fighterId)?.model : resident?.body();
	}

	private handOf(person: Person): Vector3 {
		const { pastime } = person;
		const model = this.bodyOf(person);
		const hand = model?.FindFirstChild("RightHand");
		if (hand?.IsA("BasePart") === true) return hand.Position;
		const { x, z } = this.toWorld(pastime.at);
		return new Vector3(x, 4.4, z);
	}

	/** Down over the table with their cue, or up again. */
	private bend(person: Person, slate: PoolTable, shot: Aimed | undefined): void {
		const model = this.bodyOf(person);
		if (model === undefined) return;
		const { middle } = slate;
		if (shot === undefined) {
			aimCue(model, undefined);
			return;
		}
		const { style, way, white } = shot;
		aimCue(model, {
			middle,
			white: middle.add(new Vector3(white.x, 0, white.z)),
			way: new Vector3(way.x, 0, way.z),
			style,
		});
	}

	/** The table they are playing at by themselves, unless somebody has a game on it. */
	private ownTable({ pastime, stopsAt }: Person): PoolTable | undefined {
		const { x, z } = this.toWorld(pastime.at);
		const slate = this.fittings.games.tableAt(new Vector3(x, 0, z));
		return stopsAt === undefined || slate === this.poolTable ? undefined : slate;
	}

	/** By themselves they play at whatever lies there, from where they already stand. */
	private addressBall(person: Person): void {
		const slate = this.ownTable(person);
		if (slate === undefined) return;
		if (slate.lying().size() < 3) slate.show(AT_REST);
		const { x, z } = this.toWorld(person.pastime.at);
		const from = { x: x - slate.middle.X, z: z - slate.middle.Z };
		const shot = practiceShot(slate.lying(), from) ?? practiceShot(AT_REST, from);
		if (shot === undefined) return;
		const { way, white } = shot;
		slate.show([{ id: WHITE, ...white }, ...slate.lying().filter(({ id }) => id !== WHITE)]);
		person.practises = way;
		this.bend(person, slate, { ...shot, style: styleOf(person.recruit.trait, calm()) });
	}

	private practice(person: Person): void {
		const { practises } = person;
		const slate = this.ownTable(person);
		task.delay(CUE_DOWN, () => {
			if (person.practises !== practises) return;
			person.practises = undefined;
			if (slate !== undefined) this.bend(person, slate, undefined);
		});
		if (slate === undefined || practises === undefined) return;
		const speed = PRACTICE_SPEED + this.rng.nextNumber() * 5;
		slate.roll({ x: practises.x * speed, z: practises.z * speed, side: 0, top: 0 }, this.bodyOf(person));
		this.tidyAt = os.clock() + TIDIES_AFTER;
	}

	/** Whoever it is done to has something to say about it, without a word. */
	private answer(by: Person, id: number, gesture: GestureId): void {
		const other = this.people.get(id);
		if (other === undefined || other.busy || other.engaged || other.gesture === "dozing") return;
		task.delay(ANSWERS_AFTER, () => {
			if (this.people.get(id) !== other || other.stopsAt === undefined || other.engaged) return;
			this.perform(other, { seconds: 1.6, gesture, eyes: by.recruit.id });
			other.actsAt = os.clock() + 1.8;
		});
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
		if (!isWithBoss(scene.id)) this.lately.push(scene.id);
		while (this.lately.size() > REMEMBERS_SCENES) this.lately.remove(0);
		this.playing = { scene, since: now, startedAt: undefined, next: 0, ready };
		if (scene.id === "dominoes") this.fittings.games.dominoes.reset();
		if (scene.plays !== undefined) this.setTable(this.fittings.games.tables[0], scene.plays);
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
				this.pool?.start(now);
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
			if (act !== undefined) {
				this.perform(person, act);
				this.turnHeads(person, cast);
			}
			if (goes !== undefined) this.place(person, goes);
			if (leaves === true) this.release(person, now);
		}
		if (elapsed < scene.length) return;
		const { result } = scene;
		const winner = result !== undefined ? this.people.get(result.winner) : undefined;
		if (winner !== undefined) this.fittings.scored(winner.recruit.name.split(" ")[0]);
		this.cut();
	}

	/** Everybody else in it looks at whoever is doing something now. */
	private turnHeads(at: Person, cast: ReadonlyArray<Person>): void {
		const { playing } = this;
		for (const each of cast) {
			if (each === at || !each.engaged || each.gesture === "dozing") continue;
			task.delay(LOOKS_UP_AFTER * (1 + this.rng.nextNumber()), () => {
				const spot = this.whereIs(at.recruit.id);
				if (this.playing === playing && each.engaged && spot !== undefined) this.face(each, spot, false);
			});
		}
	}

	private release(person: Person, now: number, late = 0): void {
		if (!person.engaged) return;
		person.engaged = false;
		person.stopsAt = now + 0.5 + late + this.rng.nextNumber();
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
		playing.scene.cast.forEach(({ id }, index) => {
			const person = this.people.get(id);
			if (person !== undefined) this.release(person, now, index * LEAVES_APART);
		});
		if (playing.scene.id === "dance") this.fittings.stopSong();
		this.clearTable();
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
		if (good) this.react(person, "applause", os.clock());
		else {
			const gesture =
				person.recruit.trait === "loyal" ? "slow clap" : this.rng.nextNumber() < 0.5 ? "laugh" : "shrug";
			this.perform(person, { seconds: 1.8, gesture });
			person.actsAt = os.clock() + 2;
		}
		if (this.bossAt !== undefined) this.face(person, this.bossAt, true);
	}

	/** They come to the game table and hide something in their hands. `ready` is called once they are there. */
	public invite(id: number, shown: Shown, ready: () => void): void {
		const { bossAt } = this;
		const trait = this.people.get(id)?.recruit.trait;
		if (bossAt === undefined || trait === undefined) return;
		const seat = bossAt.x > GAME_TABLE_X ? "game west" : "game east";
		const { x, z, facing } = spotOf(seat)!;
		const waits: Act = { seconds: WAITS_FOR_ANSWER, gesture: tellId(trait, shown), eyes: "boss" };
		const cast: Array<Part> = [{ id, at: { x, z }, facing, prop: "none", spot: seat }];
		const cues = [{ at: 0.2, who: id, act: waits }];
		this.begin({ id: "hand", cast, cues, length: WAITS_FOR_ANSWER }, os.clock(), ready);
	}

	/** Where somebody is, or is going to be. */
	public seatOf(id: number): Point {
		return this.whereIs(id) ?? { x: GAME_TABLE_X, z: -113 };
	}

	public throwDart(from: Vector3, hit: DartHit): void {
		this.fittings.games.throwDart(from, hit);
	}

	/** The hands are open. Returns whether they were still there to open them. */
	public reveal(id: number, hidden: Hidden, bossWon: boolean): boolean {
		const { playing } = this;
		const person = this.people.get(id);
		if (playing?.scene.id !== "hand" || person === undefined || !person.engaged) return false;
		// Open hands first. What they think of it comes after.
		const open = hidden === 2 ? "show none" : hidden === 0 ? "show right" : "show left";
		const prop = hidden === 2 ? "none" : hidden === 0 ? "domino" : "domino left";
		this.perform(person, { seconds: 1.4, gesture: open, prop, eyes: "boss" });
		task.delay(1.5, () => {
			if (this.playing !== playing) return;
			this.react(person, bossWon ? "lose" : "win", os.clock());
		});
		if (!bossWon) this.fittings.scored(person.recruit.name.split(" ")[0]);
		task.delay(4.2, () => {
			if (this.playing === playing) this.cut();
		});
		return true;
	}

	// ── Pool ───────────────────────────────────────────────────────────────

	/** Whoever could play now, the nearest first. */
	public players(most: number): Array<Recruit> {
		const at = this.bossAt;
		if (at === undefined || this.isSomber()) return [];
		const free = new Array<Person>();
		for (const [, each] of this.people)
			if (!each.busy && !each.engaged && each.stopsAt !== undefined) free.push(each);
		free.sort((a, b) => distance(a.pastime.at, at) < distance(b.pastime.at, at));
		return free.filter((_, index) => index < most).map(({ recruit }) => recruit);
	}

	/** A game between the Boss and one of them, at the table the Boss stands at. */
	public challenge(id: number, tell: (view: PoolView | PoolEnd) => void): boolean {
		const { bossAt } = this;
		const person = this.people.get(id);
		if (bossAt === undefined || person === undefined || person.busy) return false;
		const { x, z } = this.toWorld(bossAt);
		const slate = this.fittings.games.tableAt(new Vector3(x, 0, z));
		const middle = toLocal(SITES[homeSite(this.family.home)], { x: slate.middle.X, z: slate.middle.Z });
		const at = { x: middle.x, z: middle.z + 6.9 };
		// Whoever was practising here finds something else to do.
		for (const [, each] of this.people)
			if (each !== person && !each.busy && distance(each.pastime.at, middle) < 8.5) each.stopsAt &&= os.clock();
		const cast: Array<Part> = [{ id, at, facing: 0, prop: "cue" }];
		this.begin({ id: "match", cast, cues: [], length: math.huge }, os.clock());
		this.setTable(slate, ["boss", id], tell);
		this.matchAt = middle;
		return true;
	}

	public match(): PoolGame | undefined {
		return this.playing?.scene.id === "match" ? this.pool : undefined;
	}

	private setTable(
		slate: PoolTable,
		who: readonly ["boss" | number, "boss" | number],
		tell?: (view: PoolView | PoolEnd) => void,
	): void {
		const seat = (each: "boss" | number): Seat => {
			const recruit = each !== "boss" ? this.people.get(each)?.recruit : undefined;
			return { recruit, name: recruit?.name.split(" ")[0] ?? "Boss" };
		};
		const middle = toLocal(SITES[homeSite(this.family.home)], { x: slate.middle.X, z: slate.middle.Z });
		const inHall = ({ x, z }: Flat): Point => ({ x: middle.x + x, z: middle.z + z });
		const personOf = ({ recruit }: Seat) => (recruit !== undefined ? this.people.get(recruit.id) : undefined);
		this.clearTable();
		this.poolTable = slate;
		this.tellBoss = tell;
		this.pool = new PoolGame(
			[seat(who[0]), seat(who[1])],
			slate,
			{
				act: (one, act) => {
					const person = personOf(one);
					if (person !== undefined) this.perform(person, act);
				},
				walk: (one, to, looks) => {
					const person = personOf(one);
					const at = inHall(to);
					const facing = facingTo(at, inHall(looks));
					if (person !== undefined) this.send(person, { at, facing, prop: "cue", stays: math.huge });
				},
				aims: (one, shot) => {
					const person = personOf(one);
					if (person !== undefined) this.bend(person, slate, shot);
				},
				touches: (one, ball) => {
					const person = personOf(one);
					const model = person !== undefined ? this.bodyOf(person) : undefined;
					if (model !== undefined) touchBall(model, ball);
				},
				bodyOf: (one) => {
					const person = personOf(one);
					if (person !== undefined) return this.bodyOf(person);
					return this.fighters.get(bossId(this.family.id))?.model;
				},
				isThere: (one) => personOf(one)?.stopsAt !== undefined,
				isFree: ({ recruit }, to) => {
					const at = inHall(to);
					const { guests } = this.room();
					// The other one is standing somewhere, too.
					const near = recruit !== undefined ? this.bossSpot() : undefined;
					const boss = near !== undefined ? { at: near } : undefined;
					return isClear(at) && hasRoom(at, recruit?.id ?? 0, { guests, boss });
				},
				tell,
				won: (one) => this.fittings.scored(one.name),
				remark: (good) => {
					const { recruit } = this.freeNear(middle) ?? {};
					if (recruit !== undefined) this.comment(recruit.id, good);
				},
			},
			this.rng,
			0,
			this.aisle(),
		);
	}

	private aisle(): number {
		const [a, b] = this.fittings.games.tables;
		return (a.middle.X + b.middle.X) / 2;
	}

	private tellBoss: ((view: PoolView | PoolEnd) => void) | undefined;

	private freeNear(at: Point): Person | undefined {
		for (const [, each] of this.people) {
			const free = !each.busy && !each.engaged && each.stopsAt !== undefined && each.gesture !== "dozing";
			if (free && distance(each.pastime.at, at) < 16) return each;
		}
		return undefined;
	}

	private playPool(now: number): void {
		const { playing, pool } = this;
		if (this.tidyAt !== 0 && now > this.tidyAt) {
			this.tidyAt = 0;
			for (const slate of this.fittings.games.tables) if (slate !== this.poolTable) slate.show(AT_REST);
		}
		if (pool === undefined || playing?.startedAt === undefined) return;
		if (pool.over) this.cut();
		else pool.step(now);
	}

	/** Cues back in the rack, balls where they always lie. */
	private clearTable(): void {
		if (this.pool === undefined) return;
		this.pool.stop();
		this.pool = undefined;
		this.poolTable?.show(AT_REST);
		this.poolTable = undefined;
		this.matchAt = undefined;
		this.tellBoss?.({ kind: "end" });
		this.tellBoss = undefined;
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

	// ── What the Boss does with the things in here ─────────────────────────

	private userOf(person: Person): User {
		const { id, name } = person.recruit;
		return { id, name: name.split(" ")[0], model: this.bodyOf(person), at: person.pastime.at };
	}

	/** Free to look up, as far as anybody can see. */
	private canAnswer({ busy, engaged, gesture, stopsAt }: Person): boolean {
		return !busy && !engaged && stopsAt !== undefined && gesture !== "dozing";
	}

	private nearby(at: Point, within: number, most: number): Array<Person> {
		const near = new Array<Person>();
		for (const [, each] of this.people)
			if (this.canAnswer(each) && distance(each.pastime.at, at) <= within) near.push(each);
		near.sort((a, b) => distance(a.pastime.at, at) < distance(b.pastime.at, at));
		return near.filter((_, index) => index < most);
	}

	/** People around something look up, and some of them have something to say about it. */
	public notice(at: Point, { most, says, within }: Audience): void {
		this.nearby(at, within, most).forEach((person, index) => {
			task.delay(0.3 + index * ANSWERS_APART, () => {
				if (!this.canAnswer(person) || this.people.get(person.recruit.id) !== person) return;
				this.face(person, at, false);
				const reply = says?.[person.recruit.trait];
				if (reply !== undefined) this.reply(person, reply);
			});
		});
	}

	private reply(person: Person, { gesture, hops, line }: Reply): void {
		const now = os.clock();
		const quiet = now < this.quietUntil || this.isSomber();
		this.perform(person, { seconds: 2, gesture, hops, line: quiet ? undefined : line });
		person.actsAt = now + 2.2;
	}

	/** Whether somebody of the family is there, or about to be. */
	public isTaken(at: Point, gap: number): boolean {
		for (const [id] of this.people) {
			const where = this.whereIs(id);
			if (where !== undefined && distance(where, at) < gap) return true;
		}
		return false;
	}

	/** Somebody within an arm's length or two, awake or not, whatever they are doing. */
	public nearestFor(at: Point): Recruit | undefined {
		let best: Recruit | undefined;
		let least = HANDS_OVER;
		for (const [, { engaged, pastime, recruit, stopsAt }] of this.people) {
			const far = distance(pastime.at, at);
			if (engaged || stopsAt === undefined || far >= least) continue;
			[best, least] = [recruit, far];
		}
		return best;
	}

	/** They take the cup, say what they think of it, and drink. */
	public bringCoffee(id: number, from: Point): void {
		const person = this.people.get(id);
		if (person === undefined) return;
		const had = this.cups.get(id) ?? 0;
		this.cups.set(id, had + 1);
		let wait = 0;
		for (const act of thanksFor(person.recruit.trait, had, this.rng)) {
			task.delay(wait, () => {
				if (this.people.get(id) !== person || person.engaged || person.stopsAt === undefined) return;
				this.face(person, this.bossAt ?? from, true);
				this.perform(person, { ...act, prop: "cup" });
			});
			wait += act.seconds;
		}
		// Whatever they were up to waits until the cup is empty.
		const now = os.clock();
		person.actsAt = now + wait + 0.5;
		if (person.stopsAt !== undefined) person.stopsAt = math.max(person.stopsAt, now + wait + 1);
	}

	/** The jukebox makes way for somebody who plays for real. */
	public hush(): void {
		this.fittings.stopSong();
	}

	/** Whoever is free comes over to listen. */
	public recital(rng: Rng): void {
		const room = this.room();
		const { playing } = this;
		if (room.somber === true || (playing !== undefined && isWithBoss(playing.scene.id))) return;
		const scene = recitalFor(room, rng);
		if (scene !== undefined) this.begin(scene, os.clock());
	}

	/** Something in the hall is worth a hand or two. */
	public cheer(at: Point): void {
		this.clapAlong(this.nearby(at, 40, 3), (person) => this.canAnswer(person));
	}

	/** One after the other, and only the first has something to say. */
	private clapAlong(people: ReadonlyArray<Person>, still: (person: Person) => boolean): void {
		people.forEach((person, index) => {
			task.delay(index * CLAPS_APART, () => {
				if (!still(person) || this.people.get(person.recruit.id) !== person) return;
				if (index === 0) this.react(person, "applause", os.clock());
				else this.perform(person, { seconds: 2, gesture: REACTIONS[person.recruit.trait].applause.gesture });
			});
		});
	}

	/** Somebody who has nothing to do goes there and does this. Returns whether there was anybody. */
	public errand(spotId: string, acts: ReadonlyArray<Act>): boolean {
		const spot = spotOf(spotId);
		if (spot === undefined || this.isTaken(spot, ERRAND_ROOM)) return false;
		const [person] = this.nearby(spot, math.huge, 1);
		if (person === undefined) return false;
		const { facing, x, z } = spot;
		this.send(person, { at: { x, z }, facing, spot: spotId, prop: "none", acts, stays: total(acts) + 1 });
		return true;
	}

	/** Everybody in front of the camera. `ready` is called once they are there. Returns whether anybody comes. */
	public linesUp(line: number, ready: () => void): boolean {
		const { playing } = this;
		if (playing !== undefined && isWithBoss(playing.scene.id)) return false;
		// Whatever some of them are doing together can wait for a picture.
		this.cut();
		const scene = sitting(this.room(), line);
		if (scene !== undefined) this.begin(scene, os.clock(), ready);
		return scene !== undefined;
	}

	/** Who is where the camera looks, and what they are doing with their face. */
	public posing(
		isSeen: (at: Point) => boolean,
	): Array<{ readonly id: number; readonly pose: string; readonly at: Point }> {
		const out = new Array<{ readonly id: number; readonly pose: string; readonly at: Point }>();
		for (const [id, { gesture, pastime, recruit, stopsAt }] of this.people)
			if (stopsAt !== undefined && isSeen(pastime.at))
				out.push({ id, pose: gesture ?? POSES[recruit.trait], at: pastime.at });
		return out;
	}

	public dismiss(id: WithBoss): void {
		if (this.playing?.scene.id === id) this.cut();
	}

	/** Everybody around the piano. */
	public applaud(): void {
		const { playing } = this;
		if (playing?.scene.id !== "recital") return;
		const listeners = new Array<Person>();
		for (const { id } of playing.scene.cast) {
			const person = this.people.get(id);
			if (person?.engaged === true) listeners.push(person);
		}
		this.clapAlong(listeners, (person) => person.engaged && this.playing === playing);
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
		this.clearTable();
		this.fittings.games.close();
		for (const [, { fighterId, resident }] of this.people) {
			resident?.leave();
			if (fighterId !== undefined) this.crew.wake(fighterId);
		}
		this.people.clear();
		this.folder.Destroy();
	}
}
