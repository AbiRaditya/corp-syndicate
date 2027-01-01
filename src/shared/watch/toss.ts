/** A bolt or a coin, thrown where somebody should look instead. The same arc on every screen and on the server. */

export const FARTHEST_TOSS = 42;
export const NEAREST_TOSS = 5;
/** Seconds between two of them. */
export const TOSS_AGAIN = 2.5;
const SPEED = 46;
const LEAST_SECONDS = 0.35;
const LIFT = 0.22;

/** Where it comes down, flat distance only. Too near or too far is brought within reach. */
export function within(from: Vector3, aim: Vector3): Vector3 {
	const way = aim.sub(from).mul(new Vector3(1, 0, 1));
	if (way.Magnitude < 0.1) return from;
	const far = math.clamp(way.Magnitude, NEAREST_TOSS, FARTHEST_TOSS);
	const at = from.add(way.Unit.mul(far));
	return new Vector3(at.X, aim.Y, at.Z);
}

export function flightSeconds(from: Vector3, to: Vector3): number {
	return math.max(LEAST_SECONDS, to.sub(from).Magnitude / SPEED);
}

/** How high over the straight line it is, this far along. */
export function liftAt(length: number, share: number): number {
	return length * LIFT * 4 * share * (1 - share);
}

export function arcAt(from: Vector3, to: Vector3, share: number): Vector3 {
	return from.Lerp(to, share).add(new Vector3(0, liftAt(to.sub(from).Magnitude, share), 0));
}
