/** Where a guard likes to stand, close to the post their plan gave them. */

import { distance, Point } from "shared/carry/carryRules";

/** cover: hard to see. open: easy to see. The others are as near as they get to somebody or something, or as far. */
export type Stands = "post" | "cover" | "open" | "boss" | "goods" | "away";

/** How far from the post anybody stands because they prefer it there. */
export const STANDS_WITHIN = 8;

/** A place somebody could stand, and how many sides of it are closed off. */
export interface Probe {
	readonly at: Point;
	readonly shelter: number;
}

/** Eight ways round the post, near and a little farther. */
export function placesRound({ x, z }: Point): ReadonlyArray<Point> {
	const out = new Array<Point>();
	for (const far of [STANDS_WITHIN * 0.6, STANDS_WITHIN]) {
		for (let turn = 0; turn < 8; turn++) {
			const angle = (turn * math.pi) / 4;
			out.push({ x: x + math.cos(angle) * far, z: z + math.sin(angle) * far });
		}
	}
	return out;
}

/** `about` is the Boss, the valuables or the other guard. Without them the post itself will do. */
export function standAt(post: Probe, probes: ReadonlyArray<Probe>, stands: Stands, about?: Point): Point {
	if (stands === "post") return post.at;
	const known = stands === "cover" || stands === "open";
	if (!known && about === undefined) return post.at;
	const cost = ({ at, shelter }: Probe): number => {
		// Between two places that are as good, the one nearer to the post.
		const walk = distance(at, post.at) * 0.05;
		if (stands === "cover") return walk - shelter;
		if (stands === "open") return walk + shelter;
		return walk + (stands === "away" ? -1 : 1) * distance(at, about!);
	};
	let best = post;
	for (const probe of probes) if (cost(probe) < cost(best)) best = probe;
	return best.at;
}
