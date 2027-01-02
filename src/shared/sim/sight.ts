/** What stands between a camera and what it is about, for things Roblox does not look for by itself. */

/** On everything that may turn to glass when it is in the way of a camera: cars, lamps, hoods, signs and props. Never on a wall. */
export const DECOR = "Decor";
/** On a solid that is not drawn itself, because a finished model hangs on it. Nobody sees through it, and so the camera stops there. */
export const DRAWN_OVER = "DrawnOver";
/** Too small to hide anything behind. */
export const HIDES = 1.2;

/** Nobody can hide behind a post this thin, so seeing through it gives nobody away. */
const THIN = 2.5;
const TALL = 3;
export function isPost({ X, Y, Z }: Vector3): boolean {
	return X <= THIN && Z <= THIN && Y >= TALL;
}

/** Whether scenery stands up far enough, and is small enough, to be in the way as one thing. */
const BIGGEST = 30;
export function isInTheWay(top: number, { X, Y, Z }: Vector3): boolean {
	const most = math.max(X, Y, Z);
	return top > 2 && most > HIDES && most <= BIGGEST;
}

/** Whether the line between two points, as the box itself sees them, runs through it. */
export function crossesBox(half: Vector3, from: Vector3, to: Vector3): boolean {
	let [first, last] = [0, 1];
	for (const [reach, start, stop] of [
		[half.X, from.X, to.X],
		[half.Y, from.Y, to.Y],
		[half.Z, from.Z, to.Z],
	]) {
		const way = stop - start;
		if (math.abs(way) < 1e-6) {
			if (math.abs(start) > reach) return false;
			continue;
		}
		const [a, b] = [(-reach - start) / way, (reach - start) / way];
		first = math.max(first, math.min(a, b));
		last = math.min(last, math.max(a, b));
		if (first > last) return false;
	}
	return true;
}
