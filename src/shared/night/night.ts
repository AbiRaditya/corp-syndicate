/**
 * The rules of a night: pick a rival, do a few things on the way, and after
 * each of them go home with what is in the car, or go on. Nothing here knows
 * the engine. The night is saved whenever there is something to choose.
 */

import { Rescue } from "shared/family/home/settle";
import { Fired, Lineup, Practiced } from "shared/family/operations";
import { Heavy, Proof } from "shared/family/people/history";
import { Aftermath } from "shared/jobs/deeds";
import { TWISTS } from "shared/jobs/rotation";
import { haulOf, RIVALS, RivalId } from "shared/night/rivals";
import { DangerId, dangersAt, MOST_DANGERS, STOP_IDS, StopId, STOPS, takeOf } from "shared/night/stops";
import { MOST_TRICKS, TRICK_IDS, TrickId, TRICKS } from "shared/night/tricks";
import { Goods } from "shared/raid/raidRules";
import { Rng } from "shared/rng";

/** One thing that can be done next. */
export interface Offer {
	readonly stop: StopId;
	readonly dangers: Array<DangerId>;
	readonly take: Goods;
	/** Decides its details, so that it is the same stop after a lost connection. */
	readonly seed: number;
	readonly twist: number;
}

/** How somebody is doing in the middle of a night. */
export interface Condition {
	readonly health: number;
	readonly armor: number;
}

export interface DoneStop {
	readonly stop: StopId;
	readonly dangers: Array<DangerId>;
	/** They left with what they came for. */
	readonly paid: boolean;
	readonly aftermath?: Aftermath;
}

/** What people did along the way. It is only counted once they are home, and then as one night. */
export interface Notes {
	practiced: Array<Practiced>;
	proofs: Array<Proof>;
	heavy: Array<Heavy>;
	rescues: Array<Rescue>;
	/** Recruits who carried somebody out. */
	rescuers: Array<number>;
	fired?: Fired;
}

/** "choose": on the road, with a decision to make. The others are under way. */
export type NightPhase = "choose" | "stop" | "raid";

export interface Night {
	readonly id: string;
	readonly rival: RivalId;
	readonly seed: number;
	/** Who is along, and who ran the businesses meanwhile, as the night began. */
	readonly lineup: Lineup;
	/** The other Boss, on a night with a friend. */
	readonly friend?: number;
	phase: NightPhase;
	/** What can be done next. Empty once only the raid is left. */
	offers: Array<Offer>;
	/** What is being done. */
	now?: Offer;
	done: Array<DoneStop>;
	/** Not theirs until they are home. */
	car: { cash: number; crates: number };
	tricks: Array<TrickId>;
	/** One of these, before anything else. */
	found?: Array<TrickId>;
	/** By recruit, and "0" for the Boss. Whoever is missing is fine. */
	conditions: Record<string, Condition>;
	/** Carried out. Safe, and no use to anybody before morning. */
	out: Array<number>;
	/** Left behind. */
	lost: Array<number>;
	/** Those of them the Boss chose to leave. Nobody holds it against a Boss who lay there as well. */
	abandoned: Array<number>;
	/** Everybody has been picked up once. */
	pickedUp: boolean;
	notes: Notes;
	/** Times the connection was lost in the middle of something. */
	drops: number;
}

/** What is taken from somebody who is caught, of what is in the car. */
export const CAUGHT_COSTS = 0.5;
/** Losing the connection this often in one night ends it. */
export const MOST_DROPS = 2;
/** Whoever carries out this much of a rival's cash has beaten them. */
export const BEATEN_FROM = 0.5;
const SEEDS = 1e6;

/** Nobody arrives anywhere sooner than this, so that there is a drive to see. */
export const DRIVE_SECONDS = 4;
/** Where the Boss is written down among the conditions. */
export const BOSS_KEY = "0";

/** What a family has been through with each of them. */
export interface RivalRecord {
	tried: number;
	beaten: number;
}
export type RivalRecords = Partial<Record<RivalId, RivalRecord>>;

export function rivalLock(records: RivalRecords, rival: RivalId): string | undefined {
	const { after } = RIVALS[rival];
	return after !== undefined && (records[after]?.beaten ?? 0) === 0 ? `Beat ${RIVALS[after].title} first` : undefined;
}

/** Somebody who has never raided anybody finds them half asleep: fewer guards, and help only once. */
export function isFirstRaid(records: RivalRecords): boolean {
	for (const [, record] of pairs(records)) if (record.tried > 0) return false;
	return true;
}

export interface NewNight {
	readonly id: string;
	readonly rival: RivalId;
	readonly seed: number;
	readonly lineup: Lineup;
	/** The first one ever: one easy stop that everybody can do. */
	readonly first: boolean;
	readonly friend?: number;
}

export function beginNight({ id, rival, seed, lineup, first, friend }: NewNight): Night {
	const night: Night = {
		id,
		rival,
		seed,
		lineup,
		friend,
		phase: "choose",
		offers: [],
		done: [],
		car: { cash: 0, crates: 0 },
		tricks: [],
		conditions: {},
		out: [],
		lost: [],
		abandoned: [],
		pickedUp: false,
		notes: { practiced: [], proofs: [], heavy: [], rescues: [], rescuers: [] },
		drops: 0,
	};
	night.offers = first ? [offer(night, "payroll", [], new Rng(seed))] : offersFor(night);
	return night;
}

function offer(night: Night, stop: StopId, dangers: Array<DangerId>, rng: Rng): Offer {
	return {
		stop,
		dangers,
		take: takeOf(stop, dangers, night.done.size()),
		seed: rng.nextInteger(1, SEEDS),
		twist: rng.nextInteger(0, TWISTS - 1),
	};
}

function pick<T extends defined>(from: ReadonlyArray<T>, count: number, rng: Rng): Array<T> {
	const pool = [...from];
	const out = new Array<T>();
	while (out.size() < count && pool.size() > 0) out.push(pool.remove(rng.nextInteger(0, pool.size() - 1))!);
	return out;
}

/**
 * Two things to choose from: one calmer, one rougher and better paid. Two places while there are two left, and
 * afterwards the same place in two ways. Never the rival's own, and never one they have been to tonight.
 */
export function offersFor(night: Night): Array<Offer> {
	const before = night.done.size();
	// The same every time it is asked, so leaving and coming back changes nothing.
	const rng = new Rng(night.seed + before * 101);
	const left = STOP_IDS.filter(
		(id) => id !== RIVALS[night.rival].stop && night.done.every((each) => each.stop !== id),
	);
	if (left.size() === 0) return [];
	const places = pick(left, 2, rng);
	const calm = math.min(before, 1);
	const rough = math.min(before + 2, MOST_DANGERS);
	return [calm, rough].map((dangers, index) => {
		const stop = places[index] ?? places[0];
		return offer(night, stop, pick(dangersAt(stop), dangers, rng), rng);
	});
}

/** They are off to one of the offers. */
export function setOut(night: Night, index: number): Offer | undefined {
	if (night.phase !== "choose" || night.found !== undefined) return undefined;
	const chosen = night.offers[index] as Offer | undefined;
	if (chosen === undefined) return undefined;
	night.phase = "stop";
	night.now = chosen;
	return chosen;
}

export interface StopEnd {
	/** Times over that it pays. 0 when they left with nothing. */
	readonly units: number;
	readonly conditions: Record<string, Condition>;
	/** Carried to the car. */
	readonly saved: ReadonlyArray<number>;
	/** Down, and not in the car. */
	readonly left: ReadonlyArray<number>;
	/** The Boss went down as well, so it was nobody's choice. */
	readonly caught?: boolean;
	readonly pickedUp: boolean;
	readonly notes?: Notes;
	readonly aftermath?: Aftermath;
}

function takeStock(
	night: Night,
	{ caught, conditions, saved, left, pickedUp, notes }: Omit<StopEnd, "units" | "aftermath">,
): void {
	night.conditions = conditions;
	for (const id of saved) if (!night.out.includes(id)) night.out.push(id);
	for (const id of left) {
		if (night.lost.includes(id)) continue;
		night.lost.push(id);
		if (caught !== true) night.abandoned.push(id);
	}
	night.pickedUp = pickedUp;
	if (notes === undefined) return;
	const all = night.notes;
	for (const each of notes.practiced) all.practiced.push(each);
	for (const each of notes.proofs) all.proofs.push(each);
	for (const each of notes.heavy) all.heavy.push(each);
	for (const each of notes.rescues) all.rescues.push(each);
	for (const id of notes.rescuers) if (!all.rescuers.includes(id)) all.rescuers.push(id);
	const { fired } = notes;
	if (fired !== undefined) all.fired = { gun: fired.gun, rounds: fired.rounds + (all.fired?.rounds ?? 0) };
}

export interface RaidEnd extends Omit<StopEnd, "units"> {
	/** What was carried to the car. */
	readonly taken: Goods;
}

/** Out of the rival's place, one way or another. Returns whether they have been beaten. */
export function endRaid(night: Night, ending: RaidEnd): boolean {
	if (night.phase !== "raid") return false;
	takeStock(night, ending);
	const { taken } = ending;
	night.car.cash += taken.cash;
	night.car.crates += taken.crates;
	return taken.cash >= haulOf(night.rival).cash * BEATEN_FROM;
}

/** Back in the car. What it paid is in the trunk, and somebody has found something. */
export function endStop(night: Night, ending: StopEnd): void {
	const { now } = night;
	if (night.phase !== "stop" || now === undefined) return;
	takeStock(night, ending);
	const { units, aftermath } = ending;
	night.car.cash += now.take.cash * units;
	night.car.crates += now.take.crates * units;
	if (units > 0) night.found = findTricks(night, now);
	const paid = units > 0;
	night.done.push({ stop: now.stop, dangers: now.dangers, paid, aftermath: paid ? aftermath : undefined });
	night.now = undefined;
	night.phase = "choose";
	night.offers = offersFor(night);
}

/** Two that turn up there, are of use against tonight's rival, and are not in the trunk yet. */
function findTricks(night: Night, { stop, seed }: Offer): Array<TrickId> | undefined {
	const { soft } = RIVALS[night.rival];
	const pool = TRICK_IDS.filter(
		(id) => TRICKS[id].from.includes(stop) && soft[id] !== undefined && !night.tricks.includes(id),
	);
	const found = pick(pool, 2, new Rng(seed + 7));
	return found.size() > 0 && night.tricks.size() < MOST_TRICKS ? found : undefined;
}

/** Returns false when that is not one of the two. */
export function takeTrick(night: Night, trick: TrickId): boolean {
	if (night.found?.includes(trick) !== true) return false;
	night.tricks.push(trick);
	night.found = undefined;
	return true;
}

export function startRaid(night: Night): boolean {
	if (night.phase !== "choose" || night.found !== undefined || night.done.size() === 0) return false;
	night.phase = "raid";
	return true;
}

/** Who can still come along. */
export function ableCrew({ lineup, out, lost }: Night): ReadonlyArray<number> {
	return lineup.crew.filter((id) => !out.includes(id) && !lost.includes(id));
}

/** What is left in the car once somebody has gone through it. Never less than half, so one crate stays. */
export function afterCaught({ cash, crates }: Goods): Goods {
	return {
		cash: cash - math.floor(cash * CAUGHT_COSTS),
		crates: crates - math.floor(crates * CAUGHT_COSTS),
	};
}

/** The connection is gone in the middle of something. Returns whether the night goes on when they are back. */
export function dropOut(night: Night): boolean {
	night.drops += 1;
	return night.drops < MOST_DROPS;
}

/** Nothing that happened in it counts. They stand before the same stop, or the same gate, as before. */
export function stepBack(night: Night): void {
	if (night.phase === "choose") return;
	night.phase = "choose";
	night.now = undefined;
}

/** For the title over a stop, and for the map. */
export function placesOf({ rival, done, now }: Night): ReadonlyArray<string> {
	const way = done.map((each) => STOPS[each.stop].place as string);
	if (now !== undefined) way.push(STOPS[now.stop].place);
	way.push(RIVALS[rival].place);
	return way;
}

/** They are back after a lost connection, or after the server has stopped. "on" when they were only choosing. */
export function comeBack(night: Night): "on" | "again" | "caught" {
	if (night.phase === "choose") return "on";
	const goesOn = dropOut(night);
	stepBack(night);
	return goesOn ? "again" : "caught";
}

/** In the very first stop of a new family nobody is lost. Whoever lies there is only hurt, and not for good. */
export function spareAll(ending: StopEnd): StopEnd {
	const { left, notes, saved } = ending;
	return {
		...ending,
		left: [],
		saved: [...saved, ...left.filter((id) => !saved.includes(id))],
		notes: notes !== undefined ? { ...notes, heavy: [] } : undefined,
	};
}

/** What a screen gets to see: everything but what is going to happen, and what is only counted at home. */
export function seenNight(night: Night): Night {
	const blind = (each: Offer): Offer => ({ ...each, seed: 0, twist: 0 });
	return {
		...night,
		seed: 0,
		offers: night.offers.map(blind),
		now: night.now !== undefined ? blind(night.now) : undefined,
		notes: { practiced: [], proofs: [], heavy: [], rescues: [], rescuers: [] },
	};
}
