/**
 * Things that move along a route: belts, carts, trucks and cabs. Where they
 * are follows from the time alone, so the server and every screen agree
 * without sending positions.
 */

export interface Track {
	readonly points: ReadonlyArray<Vector3>;
	/** Studs per second. */
	readonly speed: number;
	/** Server time it left the first point. */
	readonly startedAt: number;
	/** There and back, for ever. */
	readonly shuttle?: boolean;
}

export interface OnTrack {
	readonly at: Vector3;
	/** Which way it is heading. */
	readonly ahead: Vector3;
	/** At the end, for good. */
	readonly arrived: boolean;
}

export function lengthOf(points: ReadonlyArray<Vector3>): number {
	let total = 0;
	for (let i = 1; i < points.size(); i++) total += points[i].sub(points[i - 1]).Magnitude;
	return total;
}

export function secondsFor({ points, speed }: Pick<Track, "points" | "speed">): number {
	return lengthOf(points) / speed;
}

export function onTrack(track: Track, now: number): OnTrack {
	const { points, speed, startedAt, shuttle } = track;
	const total = lengthOf(points);
	let travelled = math.max(0, (now - startedAt) * speed);
	const arrived = shuttle !== true && travelled >= total;
	let back = false;
	if (shuttle === true && total > 0) {
		travelled %= total * 2;
		back = travelled > total;
		if (back) travelled = total * 2 - travelled;
	}
	let ahead = new Vector3(0, 0, -1);
	for (let i = 1; i < points.size(); i++) {
		const leg = points[i].sub(points[i - 1]);
		if (leg.Magnitude < 1e-3) continue;
		ahead = leg.Unit;
		if (travelled <= leg.Magnitude) {
			return { at: points[i - 1].add(ahead.mul(travelled)), ahead: back ? ahead.mul(-1) : ahead, arrived };
		}
		travelled -= leg.Magnitude;
	}
	return { at: points[points.size() - 1], ahead, arrived };
}
