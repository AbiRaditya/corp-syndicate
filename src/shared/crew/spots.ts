/** Where everyone stands, so nobody stands in somebody else. */

import { distance, Point } from "shared/carry/carryRules";
import { Place } from "shared/crew/traits";

/** Shoulder to shoulder, with room to swing. */
export const ELBOW_ROOM = 2.5;
/** Two people going for the same rival come from sides at least this far apart. */
const SIDES = math.rad(75);

function angleTo(from: Point, to: Point): number {
	return math.atan2(to.z - from.z, to.x - from.x);
}

function apart(a: number, b: number): number {
	return math.abs(math.atan2(math.sin(a - b), math.cos(a - b)));
}

/**
 * A place at this distance around a target, on their own side if that is free.
 * `others` are the places friends already have around the same target.
 */
export function aroundTarget(target: Point, me: Point, range: number, others: ReadonlyArray<Point>, turn = 0): Point {
	const mine = angleTo(target, me) + turn;
	const theirs = others.map((other) => angleTo(target, other));
	let best = mine;
	let bestScore = math.huge;
	for (let step = 0; step <= 6; step++) {
		for (const way of step === 0 ? [0] : [1, -1]) {
			const angle = mine + way * step * math.rad(30);
			const crowded = theirs.filter((other) => apart(angle, other) < SIDES).size();
			const score = crowded * 10 + step;
			if (score < bestScore) [best, bestScore] = [angle, score];
		}
		if (bestScore < 10) break;
	}
	return { x: target.x + math.cos(best) * range, z: target.z + math.sin(best) * range };
}

/** Move a place out of the way of people who stand there. */
export function keepApart(spot: Point, me: Point, others: ReadonlyArray<Point>, room = ELBOW_ROOM): Point {
	let { x, z } = spot;
	for (const other of others) {
		const gap = distance({ x, z }, other);
		if (gap >= room) continue;
		// Straight away from them, or towards where they came from when the two fall together.
		const angle = gap > 0.05 ? angleTo(other, { x, z }) : angleTo(other, me);
		x = other.x + math.cos(angle) * room;
		z = other.z + math.sin(angle) * room;
	}
	return { x, z };
}

export interface Facing {
	readonly at: Point;
	/** Which way they look, as a flat unit vector. */
	readonly way: Point;
}

/** Beside and a little behind the Boss, one on each side, the second one farther back. Never in front of the camera. */
const FOLLOW: ReadonlyArray<{ readonly aside: number; readonly behind: number }> = [
	{ aside: -4.6, behind: 2.2 },
	{ aside: 5, behind: 4.4 },
];
const CLOSE_BY = 0.68;
const FAR_OFF = 2.2;
const HIDES_BEHIND = 4.5;
/** A Lookout keeps some distance, for the view. */
const LOOKS_FROM = { aside: 6.5, behind: 8 };

export function followSpots(boss: Facing, lookout = false): ReadonlyArray<Point> {
	const { at, way } = boss;
	const right = { x: -way.z, z: way.x };
	return FOLLOW.map((place, index) => {
		const { aside, behind } = lookout && index === 1 ? LOOKS_FROM : place;
		return {
			x: at.x + right.x * aside - way.x * behind,
			z: at.z + right.z * aside - way.z * behind,
		};
	});
}

/** Some people like it closer, farther away, or with the Boss between them and trouble. */
export function likedSpot(spot: Point, { at, way }: Facing, place: Place, trouble?: Point): Point {
	if (place === "beside") return spot;
	const [dx, dz] = [spot.x - at.x, spot.z - at.z];
	if (place === "close") return { x: at.x + dx * CLOSE_BY, z: at.z + dz * CLOSE_BY };
	if (place === "far") return { x: at.x + dx * FAR_OFF - way.x * 3, z: at.z + dz * FAR_OFF - way.z * 3 };
	if (trouble === undefined || distance(trouble, at) < 0.5)
		return { x: at.x + dx * 0.4 - way.x * HIDES_BEHIND, z: at.z + dz * 0.4 - way.z * HIDES_BEHIND };
	const angle = angleTo(trouble, at);
	return { x: at.x + math.cos(angle) * HIDES_BEHIND, z: at.z + math.sin(angle) * HIDES_BEHIND };
}

/** Which of the two places each takes: whatever saves the most steps, so nobody crosses over. */
export function shareSpots(people: ReadonlyArray<Point>, spots: ReadonlyArray<Point>): ReadonlyArray<number> {
	if (people.size() < 2) {
		const [alone] = people;
		if (alone === undefined) return [];
		return [distance(alone, spots[0]) <= distance(alone, spots[1]) ? 0 : 1];
	}
	const straight = distance(people[0], spots[0]) + distance(people[1], spots[1]);
	const crossed = distance(people[0], spots[1]) + distance(people[1], spots[0]);
	return straight <= crossed ? [0, 1] : [1, 0];
}
