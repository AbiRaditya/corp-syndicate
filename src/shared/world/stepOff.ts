/** Somebody stands where no way begins, up on a rail or right against a barrel: first onto firm ground, and on from there. */

type Finds = (from: Vector3, to: Vector3) => ReadonlyArray<Vector3> | undefined;

const WAYS = 8;
/** Further than what walking skips as already reached, and no further than a step or two. */
const RINGS = [3, 4.5];
/** Looking for a way takes time, so not every spot is asked about. */
const MOST = 4;

/** Where a step could go, the near ones first, and of those the ones towards the goal. */
export function stepsAround(from: Vector3, to: Vector3): Array<Vector3> {
	const ahead = math.atan2(to.Z - from.Z, to.X - from.X);
	const out = new Array<Vector3>();
	for (const far of RINGS) {
		for (let i = 0; i < WAYS; i++) {
			// Ahead, a little left, a little right, and so on round to the back.
			const turn = math.ceil(i / 2) * (i % 2 === 0 ? 1 : -1) * ((2 * math.pi) / WAYS);
			out.push(from.add(new Vector3(math.cos(ahead + turn) * far, 0, math.sin(ahead + turn) * far)));
		}
	}
	return out;
}

/** The way from there by the first of these spots that has one. Undefined when it is the goal that nobody can get to. */
export function wayBy(
	from: Vector3,
	to: Vector3,
	firm: ReadonlyArray<Vector3>,
	finds: Finds,
): Array<Vector3> | undefined {
	for (let i = 0; i < math.min(MOST, firm.size()); i++) {
		const spot = firm[i];
		// They can walk from where they are, so stepping aside would not help.
		if (i === 0 && finds(from, spot) !== undefined) return undefined;
		const way = finds(spot, to);
		if (way !== undefined) return [from, spot, ...way];
	}
	return undefined;
}
