/** Longer ways for things that follow a track: rounded corners, and what is left of a way from any point on it. */

import { lengthOf } from "shared/jobs/track";

export type Way = ReadonlyArray<Vector3>;

/** Points this far apart in a bend look round on a screen. */
const BEND_DEGREES = 15;
/** Flatter than this is a change of slope, not a corner. */
const STRAIGHT = 165;

/** Round every corner off, so nothing on rails turns on the spot. Leave room for the radius on both sides of a corner. */
export function rounded(corners: Way, radius: number, degrees = BEND_DEGREES): Way {
	const out = [corners[0]];
	const last = corners.size() - 1;
	for (let i = 1; i < last; i++) {
		const corner = corners[i];
		const [before, after] = [corners[i - 1].sub(corner), corners[i + 1].sub(corner)];
		const angle = math.acos(math.clamp(before.Unit.Dot(after.Unit), -1, 1));
		if (math.deg(angle) > STRAIGHT) {
			out.push(corner);
			continue;
		}
		const cut = math.min(radius / math.tan(angle / 2), before.Magnitude, after.Magnitude);
		const [from, to] = [corner.add(before.Unit.mul(cut)), corner.add(after.Unit.mul(cut))];
		const steps = math.max(1, math.ceil((180 - math.deg(angle)) / degrees - 0.01));
		for (let step = 0; step <= steps; step++) {
			const t = step / steps;
			// Through both ends, pulled towards the corner in between.
			out.push(
				from
					.mul((1 - t) * (1 - t))
					.add(corner.mul(2 * t * (1 - t)))
					.add(to.mul(t * t)),
			);
		}
	}
	out.push(corners[last]);
	return join(out);
}

/** One way after another. Where one ends is where the next begins. */
export function join(...ways: ReadonlyArray<Way>): Way {
	const out = new Array<Vector3>();
	for (const way of ways) {
		for (const point of way) {
			if (out.size() === 0 || out[out.size() - 1].sub(point).Magnitude > 0.01) out.push(point);
		}
	}
	return out;
}

export function reversed(way: Way): Way {
	const out = new Array<Vector3>();
	for (const point of way) out.unshift(point);
	return out;
}

/** The point this many studs along. */
export function pointAt(way: Way, travelled: number): Vector3 {
	return restOf(way, travelled)[0];
}

/** What is left of a way after this many studs. Always at least its last point. */
export function restOf(way: Way, travelled: number): Way {
	let left = math.max(0, travelled);
	const last = way.size() - 1;
	for (let i = 1; i <= last; i++) {
		const leg = way[i].sub(way[i - 1]);
		if (left < leg.Magnitude) {
			const out = [way[i - 1].add(leg.Unit.mul(left))];
			for (let j = i; j <= last; j++) out.push(way[j]);
			return out;
		}
		left -= leg.Magnitude;
	}
	return [way[last]];
}

/** The part of a way between two distances along it. */
export function between(way: Way, from: number, to: number): Way {
	return reversed(restOf(reversed(restOf(way, from)), math.max(0, lengthOf(way) - to)));
}
