/** Which way round to take when somebody dangerous can see part of it. */

import { distance, Point } from "shared/carry/carryRules";
import { Threat } from "shared/crew/tasks";

/** Closer than this to a rival is asking for trouble. */
const TOO_CLOSE = 14;
/** Nobody takes a way round that is much longer than this. */
const MOST_LONGER = 1.7;
/** What a careful person walks extra to stay out of sight for one step. */
const WORTH = 4;

export function lengthOf(steps: ReadonlyArray<Point>): number {
	let total = 0;
	for (let i = 1; i < steps.size(); i++) total += distance(steps[i - 1], steps[i]);
	return total;
}

/** How much of a way lies in somebody's sight, and how close to them. */
export function exposureOf(
	steps: ReadonlyArray<Point>,
	threats: ReadonlyArray<Threat>,
	sees: (threat: Threat, step: Point) => boolean,
): number {
	let total = 0;
	for (const step of steps) {
		for (const threat of threats) {
			if (distance(threat.at, step) <= TOO_CLOSE) total += 3;
			else if (sees(threat, step)) total += 1;
		}
	}
	return total;
}

/** The most sheltered of these ways, as long as it still gets there in good time. Returns its place in the list. */
export function sheltered(
	ways: ReadonlyArray<ReadonlyArray<Point>>,
	threats: ReadonlyArray<Threat>,
	sees: (threat: Threat, step: Point) => boolean,
): number {
	let shortest = math.huge;
	for (const way of ways) if (way.size() > 1) shortest = math.min(shortest, lengthOf(way));
	let best = 0;
	let least = math.huge;
	ways.forEach((way, index) => {
		if (way.size() < 2) return;
		const length = lengthOf(way);
		if (length > shortest * MOST_LONGER) return;
		const cost = length + exposureOf(way, threats, sees) * WORTH;
		if (cost < least) [best, least] = [index, cost];
	});
	return best;
}

/** The way that stays farthest from a partner, within the same limits. */
export function apart(ways: ReadonlyArray<ReadonlyArray<Point>>, partner: Point): number {
	let shortest = math.huge;
	for (const way of ways) if (way.size() > 1) shortest = math.min(shortest, lengthOf(way));
	let best = 0;
	let most = -1;
	ways.forEach((way, index) => {
		if (way.size() < 2 || lengthOf(way) > shortest * MOST_LONGER) return;
		let total = 0;
		for (const step of way) total += distance(step, partner);
		const mean = total / way.size();
		if (mean > most) [best, most] = [index, mean];
	});
	return best;
}
