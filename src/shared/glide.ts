/**
 * Small things that move by themselves: a ball, a dart, a domino. The server
 * decides the whole way at once, and every screen draws it as smoothly as it can.
 */

/** One thing, one stretch of its way. */
export interface Glide {
	readonly thing: PVInstance;
	readonly after: number;
	readonly seconds: number;
	readonly way: ReadonlyArray<CFrame>;
	/** Comes to rest instead of stopping dead. */
	readonly slows: boolean;
}

/** Where it is, this share of the way through its time. */
export function glideAt({ way, slows }: Glide, share: number): CFrame {
	const done = math.clamp(share, 0, 1);
	const eased = slows ? 1 - (1 - done) * (1 - done) : done;
	let far = 0;
	for (let i = 1; i < way.size(); i++) far += way[i].Position.sub(way[i - 1].Position).Magnitude;
	let left = far * eased;
	for (let i = 1; i < way.size(); i++) {
		const step = way[i].Position.sub(way[i - 1].Position).Magnitude;
		if (left <= step && step > 0) return way[i - 1].Lerp(way[i], left / step);
		left -= step;
	}
	// Something that only turns goes nowhere.
	return far > 0 ? way[way.size() - 1] : way[0].Lerp(way[way.size() - 1], eased);
}

export function endOf(glides: ReadonlyArray<Glide>): number {
	return glides.reduce((last, { after, seconds }) => math.max(last, after + seconds), 0);
}
