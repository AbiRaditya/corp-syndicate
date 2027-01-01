/**
 * What somebody does with a free afternoon at the pool hall. Who they are
 * decides where they go, how long they stay and what they get up to there.
 * It earns nothing, and it stops the moment the Boss needs them.
 */

import { distance, Point } from "shared/carry/carryRules";
import { TraitId } from "shared/family/familyTypes";
import {
	ahead,
	BESIDE,
	beside,
	BOSS_ROOM,
	facingTo,
	hasRoom,
	isClear,
	isInHall,
	nearestSpot,
	spotOf,
	whereTo,
} from "shared/family/home/hall";
import { pick } from "shared/family/home/reactions";
import { Act, habitOf, Solo, SOLOS, USUAL } from "shared/family/home/solo";
import { BENCH, HALL_SPOTS, HallSpot, LISTENERS, Prop, SpotKind } from "shared/family/home/spots";
import { PASTS } from "shared/family/people/pasts";
import { Rng } from "shared/rng";

/** Somebody in the hall, free or not. */
export interface Guest {
	readonly id: number;
	readonly trait: TraitId;
	/** Their life before the family, by story id. */
	readonly story: string;
	readonly at: Point;
	/** Which way they look, in degrees, as for a spot. */
	readonly facing: number;
	/** The spot they are at, or on their way to. */
	readonly spot?: string;
	/** Has to stay where they are: hurt, training or on duty. */
	readonly busy?: boolean;
	/** In the middle of something with others. */
	readonly engaged?: boolean;
	/** Asleep where they are. */
	readonly asleep?: boolean;
	/** Some bodies can only stand. */
	readonly sits: boolean;
	readonly friends: ReadonlyArray<number>;
	/** Who they have an argument with. */
	readonly quarrels: ReadonlyArray<number>;
	/** Who taught them, and who carried them out once. */
	readonly mentor?: number;
	readonly savedBy?: ReadonlyArray<number>;
	/** Who they had an argument with that is over. */
	readonly madeUp?: ReadonlyArray<number>;
}

export interface Room {
	readonly guests: ReadonlyArray<Guest>;
	/** Missing when the Boss is somewhere else. */
	readonly boss?: { readonly at: Point; readonly standing: boolean };
	/** The middle of a table where the Boss is playing. Whoever wants to watch keeps their distance. */
	readonly match?: Point;
	/** Somebody has fallen. People stay close and keep it down. */
	readonly somber?: boolean;
}

export interface Pastime {
	readonly at: Point;
	readonly facing: number;
	readonly spot?: string;
	readonly prop: Prop;
	readonly seated?: boolean;
	/** Seconds before they look for something else. */
	readonly stays: number;
	/** What they do there, one after the other, and again after a break. */
	readonly acts?: ReadonlyArray<Act>;
	/** Walks there on tiptoe. */
	readonly sneaks?: boolean;
	/** Who gets a fright when they arrive. */
	readonly startles?: number;
	/** Whose gestures they repeat. */
	readonly copies?: number;
	/** Where they go next, whatever else there is to do. */
	readonly then?: SpotKind;
}

interface Habit {
	/** Kinds of places they like, best first. */
	readonly likes: ReadonlyArray<SpotKind>;
	readonly stays: readonly [number, number];
	/** Never the same kind twice in a row. */
	readonly restless?: boolean;
}

const ANYWHERE: ReadonlyArray<SpotKind> = ["table", "counter", "piano", "portraits", "coffee", "darts"];
const HABITS: Record<TraitId, Habit> = {
	cautious: { likes: ["bench", "watch"], stays: [25, 40] },
	quick: { likes: ["table", "speed bag", "darts"], stays: [8, 13], restless: true },
	steady: { likes: ANYWHERE, stays: [40, 60] },
	hothead: { likes: ["pace", "bag", "table"], stays: [2, 4], restless: true },
	loyal: { likes: ["counter", "table"], stays: [15, 25] },
	copycat: { likes: ANYWHERE, stays: [12, 20] },
	loner: { likes: ["corner", "darts"], stays: [30, 50] },
	grudge: { likes: ["watch", ...ANYWHERE], stays: [15, 25] },
	greedy: { likes: ["safe", "till"], stays: [14, 22], restless: true },
	showoff: { likes: ["portraits", "jukebox"], stays: [14, 22], restless: true },
	scaredy: { likes: ["bench", "coffee", "corner"], stays: [20, 32] },
	prankster: { likes: ANYWHERE, stays: [9, 14] },
	chatterbox: { likes: ANYWHERE, stays: [10, 15] },
	sleepyhead: { likes: ["bench", "corner"], stays: [50, 80] },
};
/** Asleep before they have sat down. */
const SLEEPS: ReadonlyArray<Act> = [{ seconds: 40, gesture: "dozing" }];
/** Kinds of places nobody only hangs around at. */
const ONLY_FOR_A_REASON: ReadonlyArray<SpotKind> = [
	"pace",
	"watch",
	"behind",
	"window",
	"front",
	"back",
	"phone",
	"board",
	"plant",
	"bag",
	"speed bag",
	"bin",
];

const GOSSIP: ReadonlyArray<string> = [
	"So THEN I said...",
	"You'll never guess who I saw.",
	"Did I tell you about the mop?",
	"Stop me if you've heard this one.",
];
const BOO: ReadonlyArray<string> = ["Boo!", "Behind you!", "Gotcha!"];

/** Farther than this from the Boss, a Loyal one comes along. */
export const FOLLOWS_BEYOND = 13;
/** Somebody they are not speaking to has to be at least this far away. */
const NOT_NEXT_TO = 14;
/** How often they do what is most like them, and how often something from their past. */
const LIKE_THEM = 0.42;
const FROM_BEFORE = 0.36;
const LIKE_THEIR_MENTOR = 0.4;

function lasting([least, most]: readonly [number, number], rng: Rng): number {
	return least + (most - least) * rng.nextNumber();
}

function goTo(spot: HallSpot, stays: number, acts: ReadonlyArray<Act> | undefined): Pastime {
	const { x, z, facing, seated, id } = spot;
	const first = acts?.[0];
	const asleep = first?.gesture === "dozing";
	return { at: { x, z }, facing, prop: asleep ? "none" : (first?.prop ?? spot.prop), seated, spot: id, acts, stays };
}

/** A Grudge Holder does not go anywhere near them, whatever there is to do. */
function avoids(me: Guest, at: Point, { guests }: Room): boolean {
	if (me.trait !== "grudge") return false;
	return guests.some((each) => me.quarrels.includes(each.id) && distance(whereTo(each), at) < NOT_NEXT_TO);
}

function free(me: Guest, room: Room): Array<HallSpot> {
	const taken = new Set<string>();
	for (const { id, spot } of room.guests) if (id !== me.id && spot !== undefined) taken.add(spot);
	return [...HALL_SPOTS, ...BENCH, ...LISTENERS].filter(
		(spot) =>
			(me.sits || spot.seated !== true) &&
			!taken.has(spot.id) &&
			hasRoom(spot, me.id, room) &&
			!avoids(me, spot, room) &&
			(room.match === undefined || distance(spot, room.match) > MATCH_ROOM),
	);
}

/** As much room as two people with cues need. */
const MATCH_ROOM = 8.5;
/** A corner with this many people in it already is full enough for anybody. */
const CROWD = 2;
const CORNER = 8;

/** Of all the places that will do, the ones where there is still some room to breathe. */
function roomy(me: Guest, room: Room, spots: Array<HallSpot>): Array<HallSpot> {
	const near = (spot: HallSpot) =>
		room.guests.filter((each) => each.id !== me.id && distance(whereTo(each), spot) < CORNER).size();
	const quiet = spots.filter((spot) => near(spot) < CROWD);
	return quiet.size() > 0 ? quiet : spots;
}

/** The best free spot for them: the kind they like, near friends and away from an argument. */
function choose(me: Guest, room: Room, habit: Habit, rng: Rng): HallSpot | undefined {
	const now = spotOf(me.spot)?.kind;
	const others = room.guests.filter((each) => each.id !== me.id);
	const score = (spot: HallSpot): number => {
		const rank = habit.likes.indexOf(spot.kind);
		let total = rank < 0 ? 90 : rank * (habit.restless === true ? 1 : 12);
		if (rank < 0 && ONLY_FOR_A_REASON.includes(spot.kind)) total += 40;
		if (habit.restless === true && spot.kind === now) total += habit.likes.size() > 1 ? 40 : 0;
		if (spot.id === me.spot) total += habit.restless === true ? 30 : -3;
		for (const other of others) {
			const gap = distance(whereTo(other), spot);
			if (gap < CORNER) total += 5;
			if (me.friends.includes(other.id) && gap < 14) total -= 8;
			if (me.trait === "loner") total -= math.min(gap, 25) * 0.2;
			if (me.quarrels.includes(other.id) && gap < NOT_NEXT_TO) total += me.trait === "grudge" ? 200 : 6;
		}
		return total + rng.nextNumber() * 4;
	};
	let best: HallSpot | undefined;
	let least = math.huge;
	for (const spot of free(me, room)) {
		const cost = score(spot);
		if (cost < least) [best, least] = [spot, cost];
	}
	return best;
}

/** Always the same place for the same person, unless somebody is standing in it. */
function usualSpot(me: Guest, room: Room): HallSpot | undefined {
	const liked = HALL_SPOTS.filter(({ kind }) => ANYWHERE.includes(kind));
	for (let i = 0; i < liked.size(); i++) {
		const spot = liked[(me.id * 3 + i) % liked.size()];
		if (!room.guests.some((each) => each.id !== me.id && each.spot === spot.id)) return spot;
	}
	return undefined;
}

/** Whether something in the room makes them get up before their time. */
export function isDrawnAway(me: Guest, { boss }: Room, going: Point): boolean {
	if (boss === undefined || !boss.standing || !isInHall(boss.at)) return false;
	if (me.trait === "loyal") return distance(boss.at, going) > FOLLOWS_BEYOND;
	if (me.trait !== "copycat") return false;
	const theirs = nearestSpot(boss.at);
	return theirs !== undefined && spotOf(me.spot)?.kind !== theirs.kind && distance(boss.at, going) > FOLLOWS_BEYOND;
}

export function total(acts: ReadonlyArray<Act> | undefined): number {
	return acts?.reduce((sum, each) => sum + each.seconds, 0) ?? 0;
}

function solo(me: Guest, room: Room, { where, acts, round }: Solo, rng: Rng, at?: SpotKind): Pastime | undefined {
	const kinds = at !== undefined ? [at] : where;
	const spots = roomy(
		me,
		room,
		free(me, room).filter((spot) => kinds.includes(spot.kind) && spot.id !== me.spot),
	);
	if (spots.size() === 0) return undefined;
	const doing = acts(rng);
	const spot = pick(spots, rng);
	const place = round?.indexOf(spot.kind) ?? -1;
	return { ...goTo(spot, total(doing) + 1, doing), then: place >= 0 ? round![place + 1] : undefined };
}

/** What they did before they ever came here. */
function fromBefore(me: Guest, room: Room, rng: Rng): Pastime | undefined {
	// Whoever was taught well has picked up more than the work.
	const mentor = me.mentor !== undefined ? room.guests.find((each) => each.id === me.mentor) : undefined;
	const story = mentor !== undefined && rng.nextNumber() < LIKE_THEIR_MENTOR ? mentor.story : me.story;
	const past = PASTS[story] as (typeof PASTS)[string] | undefined;
	if (past === undefined) return undefined;
	const acts = habitOf(story, me.trait, rng);
	const { where } = past;
	if (where !== "somebody") {
		const spots = free(me, room).filter(({ kind }) => kind === where);
		return spots.size() > 0 ? goTo(pick(spots, rng), total(acts) + 1, acts) : undefined;
	}
	const people = room.guests.filter(
		(each) => each.id !== me.id && isInHall(each.at) && !me.quarrels.includes(each.id) && each.engaged !== true,
	);
	if (people.size() === 0) return undefined;
	const other = pick(people, rng);
	const to = whereTo(other);
	const at = beside(me, to, room, BESIDE);
	if (at === undefined || avoids(me, at, room)) return undefined;
	const doing = acts.map((each) => ({ ...each, eyes: each.eyes ?? other.id }));
	return { at, facing: facingTo(at, to), prop: "none", stays: total(doing) + 1, acts: doing };
}

/** Where they go next. `then` is the next stop of a round they have begun. */
export function nextPastime(me: Guest, room: Room, rng: Rng, last?: Pastime): Pastime | undefined {
	const habit = HABITS[me.trait];
	const others = room.guests.filter((each) => each.id !== me.id && isInHall(each.at));
	const { boss } = room;
	const here = boss !== undefined && boss.standing && isInHall(boss.at) ? boss : undefined;
	const by = (to: Point, far: number, extra: Partial<Pastime>): Pastime | undefined => {
		const at = beside(me, to, room, far);
		if (at === undefined) return undefined;
		return { at, facing: facingTo(at, to), prop: "none", stays: lasting(habit.stays, rng), ...extra };
	};

	// Halfway round the house nobody stops.
	if (last?.then !== undefined) {
		for (const each of SOLOS[me.trait]) {
			const onward = each.round !== undefined ? solo(me, room, each, rng, last.then) : undefined;
			if (onward !== undefined) return onward;
		}
	}
	const mood = room.somber === true ? 1 : rng.nextNumber();
	const follows = me.trait === "loyal" && here !== undefined && distance(here.at, me.at) > FOLLOWS_BEYOND;
	if (!follows && mood < LIKE_THEM) {
		const doing = solo(me, room, pick(SOLOS[me.trait], rng), rng);
		if (doing !== undefined) return doing;
	}
	if (!follows && mood < LIKE_THEM + FROM_BEFORE) {
		const doing = fromBefore(me, room, rng);
		if (doing !== undefined) return doing;
	}

	if (me.trait === "steady") {
		const spot = usualSpot(me, room);
		if (spot !== undefined) return goTo(spot, lasting(habit.stays, rng), USUAL[spot.kind]?.(rng));
	} else if (me.trait === "loyal" && here !== undefined) {
		const near = by(here.at, BOSS_ROOM, { acts: [{ seconds: 6, eyes: "boss" }] });
		if (near !== undefined) return near;
	} else if (me.trait === "copycat" && others.size() > 0) {
		// Whoever is nearest is good enough to learn from.
		let model = others[0];
		for (const each of others) if (distance(whereTo(each), me.at) < distance(whereTo(model), me.at)) model = each;
		const to = here?.at ?? whereTo(model);
		const near = by(to, here !== undefined ? BOSS_ROOM : BESIDE, {
			copies: here !== undefined ? undefined : model.id,
		});
		if (near !== undefined) return { ...near, facing: here !== undefined ? near.facing : model.facing };
	} else if (me.trait === "chatterbox" && room.somber !== true) {
		const listeners = others.filter((each) => distance(each.at, me.at) > BESIDE + 1.5 && each.engaged !== true);
		if (listeners.size() > 0) {
			const listener = pick(listeners, rng);
			const chat = by(whereTo(listener), BESIDE, {
				acts: [{ seconds: 9, gesture: "chatting", line: pick(GOSSIP, rng), eyes: listener.id }],
			});
			if (chat !== undefined) return chat;
		}
	} else if (me.trait === "prankster" && room.somber !== true && rng.nextNumber() < 0.7) {
		const awake = others.filter(
			(each) => each.busy !== true && each.engaged !== true && spotOf(each.spot)?.seated !== true,
		);
		if (awake.size() > 0) {
			const victim = pick(awake, rng);
			const { facing } = spotOf(victim.spot) ?? victim;
			const at = ahead({ at: whereTo(victim), facing }, -BESIDE + 0.6);
			if (isClear(at) && hasRoom(at, me.id, room))
				return {
					at,
					facing,
					prop: "none",
					stays: 4,
					sneaks: true,
					acts: [
						{ seconds: 0.8, gesture: "sneaking", line: pick(BOO, rng) },
						{ seconds: 1.4, gesture: "laugh" },
					],
					startles: victim.id,
				};
		}
	}
	const spot = choose(me, room, habit, rng);
	if (spot === undefined) return undefined;
	const sleeps = me.trait === "sleepyhead" && (spot.seated === true || spot.kind === "corner");
	return goTo(spot, lasting(habit.stays, rng), sleeps ? SLEEPS : USUAL[spot.kind]?.(rng));
}
