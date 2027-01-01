/**
 * Somebody else at a wheel. They see a way ahead of them and press the same
 * pedals as a player: no car here is ever moved in any other way.
 */

import { distance } from "shared/carry/carryRules";
import { ahead, isOpen, seenFrom } from "shared/chase/boxes";
import { Feel, Motion, Pedals, PLAIN, turnRate } from "shared/sim/carMotion";
import { Rect, Spot } from "shared/world/districtLayout";

/** What sets one driver apart from another. */
export interface Manner {
	/** How fast they dare to take a square corner. */
	readonly corners: number;
	/** 1 brakes just in time. Less than that is too late, and they run wide. */
	readonly brakes: number;
	/** Studs they keep to one side of the middle of the road. */
	readonly side: number;
	/** Seconds without getting anywhere before they back out. Two with the same patience would wait for each other. */
	readonly patience: number;
}

/** Something in the road: a car, a barrel, a person. */
export interface Hazard {
	readonly at: Spot;
	readonly wide: number;
	/** How fast it goes, along the way of whoever looks. Left out when it stands. */
	readonly pace?: number;
}

export interface Errand {
	/** From here on, the first point first. */
	readonly way: ReadonlyArray<Spot>;
	/** No faster than this. */
	readonly most: number;
	/** Comes to rest at the end of the way, and not only past it. */
	readonly stops?: boolean;
}

export interface Trouble {
	/** How long the wheels have been turning without getting anywhere, and until when it backs out. */
	readonly since?: number;
	readonly until?: number;
	/** Which way the nose goes while it backs out. */
	readonly turn?: number;
}

export interface Hands {
	readonly pedals: Pedals;
	readonly trouble: Trouble;
}

const NEAREST_LOOK = 9;
const LOOKS = 0.36;
const FARTHEST_LOOK = 21;
/** A turn flatter than this is no corner. */
const FLAT = math.rad(18);
/** How far ahead they think about corners. */
const PLANS = 60;
/** From the middle of a car to its side, and some paint. */
const HALF = 3.1;
const ASIDES = [0, 3.5, -3.5, 6.5, -6.5];
/** They back out for this long. */
const BACKS = 1;
const STANDS = 2.2;

interface Aim {
	readonly at: Spot;
	/** How fast they want to be right now, for what comes. */
	readonly pace: number;
}

function towards(from: Spot, to: Spot, studs: number): Spot {
	const far = distance(from, to);
	const share = far > 0.01 ? math.min(1, studs / far) : 1;
	return { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
}

/** How sharply a way turns at this point. */
function bend(before: Spot, at: Spot, after: Spot): number {
	const [ax, az, bx, bz] = [at.x - before.x, at.z - before.z, after.x - at.x, after.z - at.z];
	return math.abs(math.atan2(ax * bz - az * bx, ax * bx + az * bz));
}

/** What is left of the way, from the nearest spot on it. */
export function restOfWay(way: ReadonlyArray<Spot>, here: Spot): ReadonlyArray<Spot> {
	let best = math.huge;
	let on = way[0];
	let leg = 1;
	for (let i = 1; i < way.size(); i++) {
		const [a, b] = [way[i - 1], way[i]];
		const [dx, dz] = [b.x - a.x, b.z - a.z];
		const length = dx * dx + dz * dz;
		const share = length > 0.01 ? math.clamp(((here.x - a.x) * dx + (here.z - a.z) * dz) / length, 0, 1) : 1;
		const spot = { x: a.x + dx * share, z: a.z + dz * share };
		const off = distance(spot, here);
		if (off >= best - 0.01) continue;
		best = off;
		on = spot;
		leg = i;
	}
	const out = [on];
	for (let i = leg; i < way.size(); i++) out.push(way[i]);
	return out;
}

function aimAlong(rest: ReadonlyArray<Spot>, speed: number, { most, stops }: Errand, feel: Feel, manner: Manner): Aim {
	const look = math.clamp(NEAREST_LOOK + LOOKS * math.abs(speed), NEAREST_LOOK, FARTHEST_LOOK);
	let at: Spot | undefined;
	let pace = most;
	let gone = 0;
	for (let i = 1; i < rest.size(); i++) {
		const leg = distance(rest[i - 1], rest[i]);
		if (at === undefined && gone + leg >= look) at = towards(rest[i - 1], rest[i], look - gone);
		gone += leg;
		if (gone > PLANS) break;
		const ends = i === rest.size() - 1;
		const turn = ends ? 0 : bend(rest[i - 1], rest[i], rest[i + 1]);
		if (!ends && turn < FLAT) continue;
		if (ends && stops !== true) break;
		const corner = ends ? 0 : math.max(9, manner.corners * (1.5 - turn / math.pi));
		// The corner begins before the spot where the two streets meet.
		const room = math.max(0, gone - (ends ? 1 : NEAREST_LOOK));
		pace = math.min(pace, math.sqrt(corner * corner + 2 * feel.brakes * manner.brakes * room));
	}
	return { at: at ?? rest[rest.size() - 1], pace };
}

/** A little to one side when something is in the way, as long as there is road there. */
function around(
	here: Spot,
	yaw: number,
	aim: Spot,
	side: number,
	hazards: ReadonlyArray<Hazard>,
	walls: ReadonlyArray<Rect>,
): Spot {
	const far = math.max(1, distance(here, aim));
	const [rx, rz] = [-(aim.z - here.z) / far, (aim.x - here.x) / far];
	const way = ahead(yaw);
	let first: Spot | undefined;
	for (const aside of ASIDES) {
		const by = side + aside;
		const to = { x: aim.x + rx * by, z: aim.z + rz * by };
		if (!isOpen(here, to, walls, HALF)) continue;
		first ??= to;
		const turn = math.atan2(-(to.x - here.x), -(to.z - here.z));
		const blocked = hazards.some(({ at, wide }) => {
			const seen = seenFrom(here, turn, at);
			const nose = (at.x - here.x) * way.x + (at.z - here.z) * way.z;
			return nose > 0 && seen.front > 0 && seen.front < far + 8 && math.abs(seen.right) < HALF + wide;
		});
		if (!blocked) return to;
	}
	return first ?? aim;
}

/** Nobody is ever driven into from behind, and nobody on foot at all. */
function heldBack(here: Spot, yaw: number, pace: number, hazards: ReadonlyArray<Hazard>, feel: Feel): number {
	let most = pace;
	for (const { at, wide, pace: theirs = 0 } of hazards) {
		const { front, right } = seenFrom(here, yaw, at);
		if (front <= 0 || front > 50 || math.abs(right) > HALF + wide) continue;
		const room = math.max(0, front - 7 - wide);
		most = math.min(most, math.max(0, theirs) + math.sqrt(2 * feel.brakes * 0.7 * room));
	}
	return most;
}

export interface Sight {
	readonly now: number;
	readonly at: Spot;
	readonly motion: Motion;
	/** How fast it really goes: pushing a wall, the wheels turn and it does not. */
	readonly real: number;
	readonly hazards: ReadonlyArray<Hazard>;
	readonly walls: ReadonlyArray<Rect>;
}

const NOTHING: Pedals = { steer: 0, gas: false, brake: false, hand: false };

/** Backing up starts with a fresh press, as for everybody. */
function back(motion: Motion, steer: number): Pedals {
	const fresh = motion.backing || !motion.braking || motion.speed > 1;
	return { ...NOTHING, steer, brake: fresh };
}

export function takeWheel(sight: Sight, errand: Errand, manner: Manner, before: Trouble, feel = PLAIN): Hands {
	const { now, at, motion, real, hazards, walls } = sight;
	const { yaw, speed } = motion;
	if (before.until !== undefined && now < before.until)
		return { pedals: back(motion, before.turn ?? 0), trouble: before };
	const rest = restOfWay(errand.way, at);
	const aim = aimAlong(rest, speed, errand, feel, manner);
	const to = around(at, yaw, aim.at, errand.stops === true ? 0 : manner.side, hazards, walls);
	const { front, right } = seenFrom(at, yaw, to);
	const far = math.max(3, math.sqrt(front * front + right * right));
	const off = math.atan2(right, front);
	// The arc that leads through the spot they look at, and how much wheel that takes at this speed.
	const bends = (2 * math.sin(math.clamp(off, -math.pi / 2, math.pi / 2))) / far;
	const rolling = math.max(4, math.abs(speed));
	const steer = math.clamp((bends * rolling) / turnRate(rolling, feel), -1, 1);
	let pace = heldBack(at, yaw, aim.pace, hazards, feel);
	// Too fast for the arc they need: slower until the wheel can do it.
	const needs = math.abs(bends);
	if (needs * (feel.tightest + feel.widens * speed * speed) > 1.05) {
		const holds = (1 / math.max(needs, 1e-3) - feel.tightest) / feel.widens;
		pace = math.min(pace, math.max(10, math.sqrt(math.max(0, holds)) * 1.08));
	}
	const arrived = errand.stops === true && distance(at, errand.way[errand.way.size() - 1]) < STANDS;
	if (arrived) pace = 0;
	const gas = speed < pace - 0.4;
	const brake = speed > pace + 1.6 || (pace < 0.5 && speed > 0);
	// Nose against a wall, or waiting for somebody who waits for them.
	const pushes = !arrived && errand.most > 6 && real < 1.6;
	if (!pushes) return { pedals: { steer, gas, brake, hand: false }, trouble: {} };
	const since = before.since ?? now;
	if (now - since < manner.patience) return { pedals: { steer, gas, brake, hand: false }, trouble: { since } };
	// Nose against something: out backwards, with the wheel the other way.
	const turn = right > 0 ? -1 : 1;
	return { pedals: back(motion, turn), trouble: { until: now + BACKS, turn } };
}
