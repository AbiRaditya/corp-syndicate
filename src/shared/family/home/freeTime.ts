/**
 * What somebody does with a free afternoon at the pool hall. Who they are
 * decides where they go, how long they stay and what they get up to there.
 * It earns nothing, and it stops the moment the Boss needs them.
 */

import { distance, Point } from "shared/carry/carryRules";
import { Mood } from "shared/combat/moods";
import { TraitId } from "shared/family/familyTypes";
import { BENCH, ENTRANCE, HALL, HALL_SPOTS, HallSpot, Prop, SpotKind } from "shared/family/home/spots";
import { Rng } from "shared/rng";

/** Somebody in the hall, free or not. */
export interface Guest {
	readonly id: number;
	readonly trait: TraitId;
	readonly at: Point;
	/** Which way they look, in degrees, as for a spot. */
	readonly facing: number;
	/** The spot they are at, or on their way to. */
	readonly spot?: string;
	/** Has to stay where they are: hurt, training or on duty. */
	readonly busy?: boolean;
	/** Some bodies can only stand. */
	readonly sits: boolean;
	readonly friends: ReadonlyArray<number>;
	/** Who they have an argument with. */
	readonly quarrels: ReadonlyArray<number>;
}

export interface Room {
	readonly guests: ReadonlyArray<Guest>;
	/** Missing when the Boss is somewhere else. */
	readonly boss?: { readonly at: Point; readonly standing: boolean };
}

export interface Pastime {
	readonly at: Point;
	readonly facing: number;
	readonly spot?: string;
	readonly prop: Prop;
	readonly seated?: boolean;
	/** Seconds before they look for something else. */
	readonly stays: number;
	readonly mood?: Mood;
	/** Walks there on tiptoe. */
	readonly sneaks?: boolean;
	/** Said on arrival. */
	readonly line?: string;
	/** Who gets a fright when they arrive. */
	readonly startles?: number;
}

interface Habit {
	/** Kinds of places they like, best first. */
	readonly likes: ReadonlyArray<SpotKind>;
	readonly stays: readonly [number, number];
	readonly mood?: Mood;
	/** Never the same kind twice in a row. */
	readonly restless?: boolean;
}

const ANYWHERE: ReadonlyArray<SpotKind> = ["table", "counter", "arcade", "portraits"];
const HABITS: Record<TraitId, Habit> = {
	cautious: { likes: ["bench", "watch"], stays: [45, 70] },
	quick: { likes: ["table", "arcade"], stays: [8, 13], restless: true },
	steady: { likes: ANYWHERE, stays: [600, 600] },
	hothead: { likes: ["pace", "table"], stays: [2, 4], restless: true },
	loyal: { likes: ["counter", "table"], stays: [15, 25] },
	copycat: { likes: ANYWHERE, stays: [12, 20] },
	loner: { likes: ["corner", "arcade"], stays: [50, 80] },
	grudge: { likes: ANYWHERE, stays: [20, 35] },
	greedy: { likes: ["safe", "till"], stays: [18, 30], restless: true },
	showoff: { likes: ["portraits"], stays: [14, 22], mood: "posing", restless: true },
	scaredy: { likes: ["bench", "counter", "corner"], stays: [25, 40] },
	prankster: { likes: ANYWHERE, stays: [9, 14] },
	chatterbox: { likes: ANYWHERE, stays: [10, 15] },
	sleepyhead: { likes: ["bench", "corner"], stays: [80, 120], mood: "dozing" },
};

const REMATCH: ReadonlyArray<string> = ["Rematch. Now.", "Best of five!", "You got lucky. Again!"];
const GOSSIP: ReadonlyArray<string> = [
	"So THEN I said...",
	"You'll never guess who I saw.",
	"Did I tell you about the mop?",
	"Stop me if you've heard this one.",
];
const BOO: ReadonlyArray<string> = ["Boo!", "Behind you!", "Gotcha!"];

/** Elbow to elbow, but not on anybody's toes. */
export const BESIDE = 3.4;
/** Nobody stands closer than this to somebody else. */
export const ELBOWS = 2.3;
/** The Boss gets a little more room. */
const BOSS_ROOM = 5.5;
/** Farther than this from the Boss, a Loyal one comes along. */
export const FOLLOWS_BEYOND = 13;
/** Somebody they are not speaking to has to be at least this far away. */
const NOT_NEXT_TO = 14;

function pick<T extends defined>(list: ReadonlyArray<T>, rng: Rng): T {
	return list[math.min(list.size() - 1, math.floor(rng.nextNumber() * list.size()))];
}

export function facingTo(from: Point, to: Point): number {
	return math.deg(math.atan2(to.x - from.x, from.z - to.z));
}

/** In the direction they look, or behind them when it is negative. */
export function ahead({ at, facing }: { readonly at: Point; readonly facing: number }, far: number): Point {
	const angle = math.rad(facing);
	return { x: at.x + math.sin(angle) * far, z: at.z - math.cos(angle) * far };
}

export function isInHall({ x, z }: Point): boolean {
	return x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1;
}

/** Tables, the counter and the bench, with room for somebody's hips. */
const FURNITURE: ReadonlyArray<readonly [number, number, number, number]> = [
	[44, 50, -94, -84],
	[58, 64, -94, -84],
	[36, 54, -135, -132],
	[34, 41, -81, -78],
	[66, 82, -80, -78],
	[80.5, 84, -111, -103],
];
const HIPS = 1.1;

export function isClear({ x, z }: Point): boolean {
	const { x0, x1, z0, z1 } = HALL;
	if (x < x0 + HIPS || x > x1 - HIPS || z < z0 + HIPS || z > z1 - HIPS) return false;
	// Both doors stay open, whoever feels like leaning there.
	if (distance({ x, z }, ENTRANCE) < 8 || (z < -128 && x > 57 && x < 75)) return false;
	return !FURNITURE.some(([a, b, c, d]) => x > a - HIPS && x < b + HIPS && z > c - HIPS && z < d + HIPS);
}

/** A free place next to somebody, looking at them, or nothing when they are hemmed in. */
function beside(me: Guest, to: Point, room: Room, far: number): Point | undefined {
	const start = math.atan2(me.at.z - to.z, me.at.x - to.x);
	for (let i = 0; i < 12; i++) {
		// Their own side first, and then farther and farther round.
		const turn = math.ceil(i / 2) * (i % 2 === 0 ? 1 : -1) * math.rad(30);
		const at = { x: to.x + math.cos(start + turn) * far, z: to.z + math.sin(start + turn) * far };
		if (isClear(at) && hasRoom(at, me, room)) return at;
	}
	return undefined;
}

function hasRoom(at: Point, me: Guest, { guests, boss }: Room): boolean {
	if (boss !== undefined && distance(boss.at, at) < BOSS_ROOM - 1.5) return false;
	return guests.every((each) => each.id === me.id || distance(whereTo(each), at) >= ELBOWS);
}

/** Where somebody is going to be, when they are on their way. */
function whereTo({ at, spot }: Guest): Point {
	return spotOf(spot) ?? at;
}

export function spotOf(id: string | undefined): HallSpot | undefined {
	if (id === undefined) return undefined;
	return HALL_SPOTS.find((each) => each.id === id) ?? BENCH.find((each) => each.id === id);
}

function goTo(spot: HallSpot, habit: Habit, rng: Rng, extra: Partial<Pastime> = {}): Pastime {
	const [least, most] = habit.stays;
	const { x, z, facing, prop, seated, id } = spot;
	return {
		at: { x, z },
		facing,
		prop: habit.mood === "dozing" ? "none" : prop,
		seated,
		spot: id,
		mood: habit.mood,
		stays: least + (most - least) * rng.nextNumber(),
		...extra,
	};
}

/** The best free spot for them: the kind they like, near friends and away from an argument. */
function choose(me: Guest, room: Room, habit: Habit, rng: Rng): HallSpot | undefined {
	const taken = new Set<string>();
	for (const { id, spot } of room.guests) if (id !== me.id && spot !== undefined) taken.add(spot);
	const now = spotOf(me.spot)?.kind;
	const places = [...HALL_SPOTS, ...(me.sits ? BENCH : [])].filter(
		(spot) => !taken.has(spot.id) && hasRoom(spot, me, room),
	);
	const others = room.guests.filter((each) => each.id !== me.id);
	const score = (spot: HallSpot): number => {
		const rank = habit.likes.indexOf(spot.kind);
		let total = rank < 0 ? 90 : rank * (habit.restless === true ? 1 : 12);
		if (rank < 0 && (spot.kind === "pace" || spot.kind === "watch")) total += 40;
		if (habit.restless === true && spot.kind === now) total += habit.likes.size() > 1 ? 40 : 0;
		if (spot.id === me.spot) total += habit.restless === true ? 30 : -3;
		for (const other of others) {
			const gap = distance(whereTo(other), spot);
			if (me.friends.includes(other.id) && gap < 14) total -= 8;
			if (me.trait === "loner") total -= math.min(gap, 25) * 0.2;
			if (me.quarrels.includes(other.id) && gap < NOT_NEXT_TO) total += me.trait === "grudge" ? 200 : 6;
		}
		return total + rng.nextNumber() * 4;
	};
	let best: HallSpot | undefined;
	let least = math.huge;
	for (const spot of places) {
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

function nearestSpot(at: Point): HallSpot | undefined {
	let best: HallSpot | undefined;
	for (const spot of HALL_SPOTS) {
		if (distance(spot, at) > 9 || spot.kind === "pace") continue;
		if (best === undefined || distance(spot, at) < distance(best, at)) best = spot;
	}
	return best;
}

export function nextPastime(me: Guest, room: Room, rng: Rng): Pastime | undefined {
	const habit = HABITS[me.trait];
	const others = room.guests.filter((each) => each.id !== me.id && isInHall(each.at));
	const { boss } = room;
	const here = boss !== undefined && boss.standing && isInHall(boss.at) ? boss : undefined;
	const by = (to: Point, far: number, extra: Partial<Pastime>): Pastime | undefined => {
		const at = beside(me, to, room, far);
		if (at === undefined) return undefined;
		const [least, most] = habit.stays;
		const stays = least + (most - least) * rng.nextNumber();
		return { at, facing: facingTo(at, to), prop: "none", stays, ...extra };
	};

	if (me.trait === "steady") {
		const spot = usualSpot(me, room);
		if (spot !== undefined) return goTo(spot, habit, rng);
	} else if (me.trait === "loyal" && here !== undefined) {
		const near = by(here.at, BOSS_ROOM, {});
		if (near !== undefined) return near;
	} else if (me.trait === "copycat") {
		// The same thing right beside them, or the next best: whatever somebody else is up to.
		const near = here !== undefined ? nearestSpot(here.at) : undefined;
		const model = near ?? spotOf(others.find((each) => each.spot !== undefined)?.spot);
		if (model !== undefined) {
			const spot = choose(me, room, { ...habit, likes: [model.kind] }, rng);
			if (spot !== undefined && spot.kind === model.kind) return goTo(spot, habit, rng);
			const instead = by(here?.at ?? model, here !== undefined ? BOSS_ROOM : BESIDE, {});
			if (instead !== undefined) return { ...instead, facing: model.facing, prop: model.prop };
		}
	} else if (me.trait === "chatterbox") {
		const listeners = others.filter((each) => distance(each.at, me.at) > BESIDE + 1.5);
		if (listeners.size() > 0) {
			const listener = pick(listeners, rng);
			const chat = by(whereTo(listener), BESIDE, { mood: "chatting", line: pick(GOSSIP, rng) });
			if (chat !== undefined) return chat;
		}
	} else if (me.trait === "prankster" && rng.nextNumber() < 0.6) {
		const awake = others.filter((each) => each.busy !== true && spotOf(each.spot)?.seated !== true);
		if (awake.size() > 0) {
			const victim = pick(awake, rng);
			const { facing } = spotOf(victim.spot) ?? victim;
			const at = ahead({ at: whereTo(victim), facing }, -BESIDE + 0.6);
			if (isClear(at) && hasRoom(at, me, room))
				return {
					at,
					facing,
					prop: "none",
					stays: 4,
					sneaks: true,
					mood: "sneaking",
					line: pick(BOO, rng),
					startles: victim.id,
				};
		}
	}
	const spot = choose(me, room, habit, rng);
	if (spot === undefined) return undefined;
	const against = spot.kind === "table" && others.some((each) => spotOf(each.spot)?.kind === "table");
	const dares = me.trait === "hothead" && spot.kind === "table";
	const extra: Partial<Pastime> = dares ? { stays: 9, line: against ? pick(REMATCH, rng) : undefined } : {};
	return goTo(spot, habit, rng, extra);
}
