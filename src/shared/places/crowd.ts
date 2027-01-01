/**
 * People who belong to a place and mind their own business: they come in from
 * the bus, work, eat and go home. Where somebody is follows from the clock
 * alone, so the server and every screen agree without a word about it.
 */

import { High } from "shared/places/place";

/** What somebody does with their hands. */
export type Chore = "walk" | "shovel" | "hammer" | "lever" | "lean" | "eat" | "talk" | "carry" | "wave";

export interface Walker {
	/** Decides their face, build and clothes. */
	readonly look: number;
	/** They walk this again and again, and are nowhere for a moment between two rounds. */
	readonly way: ReadonlyArray<High>;
	readonly speed: number;
	/** Seconds after everybody else. */
	readonly late: number;
	readonly carries?: boolean;
}

export interface Worker {
	readonly look: number;
	readonly at: High;
	/** Degrees round y. 0 looks north, where z shrinks. */
	readonly turn: number;
	readonly chore: Chore;
	readonly seated?: boolean;
}

export interface Crowd {
	readonly walkers: ReadonlyArray<Walker>;
	readonly workers: ReadonlyArray<Worker>;
}

/** Nobody is seen for this long after the end of a round. */
const AWAY = 6;

export interface Whereabouts {
	readonly at: Vector3;
	/** Degrees round y. */
	readonly turn: number;
	/** How far they have come, for their legs. */
	readonly gone: number;
}

function spot({ x, y = 0, z }: High): Vector3 {
	return new Vector3(x, y, z);
}

export function lengthOf(way: ReadonlyArray<High>): number {
	let total = 0;
	for (let i = 1; i < way.size(); i++) total += spot(way[i]).sub(spot(way[i - 1])).Magnitude;
	return total;
}

/** Missing while they are away. */
export function whereIs({ way, speed, late }: Walker, seconds: number): Whereabouts | undefined {
	const long = lengthOf(way);
	const round = long / speed + AWAY;
	const gone = ((seconds + round * 1000 - late) % round) * speed;
	if (gone > long) return undefined;
	let left = gone;
	for (let i = 1; i < way.size(); i++) {
		const [from, to] = [spot(way[i - 1]), spot(way[i])];
		const leg = to.sub(from);
		if (left <= leg.Magnitude) {
			return { at: from.add(leg.Unit.mul(left)), turn: math.deg(math.atan2(-leg.X, -leg.Z)), gone };
		}
		left -= leg.Magnitude;
	}
	return undefined;
}

/** Whether somebody here is one of many: that many people within reach. */
export function companyAt(crowd: Crowd, here: High, seconds: number, within: number): number {
	const at = spot(here);
	let count = 0;
	for (const walker of crowd.walkers) {
		const where = whereIs(walker, seconds);
		if (where !== undefined && where.at.sub(at).Magnitude <= within) count += 1;
	}
	for (const worker of crowd.workers) if (spot(worker.at).sub(at).Magnitude <= within) count += 1;
	return count;
}

/** Where all of them are now. */
export function peopleAt({ walkers, workers }: Crowd, seconds: number): Array<High> {
	const out = workers.map(({ at }) => at);
	for (const walker of walkers) {
		const where = whereIs(walker, seconds);
		if (where !== undefined) out.push({ x: where.at.X, y: where.at.Y, z: where.at.Z });
	}
	return out;
}
