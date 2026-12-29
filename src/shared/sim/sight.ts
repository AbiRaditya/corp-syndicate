/** What stands between a camera and a car, for things Roblox does not look for by itself. */

/** Painted on scenery nobody can touch: lamps, hoods and signs block a view just as well as walls. */
export const DECOR = "Decor";
/** Too small to hide anything behind. */
export const HIDES = 1.2;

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
