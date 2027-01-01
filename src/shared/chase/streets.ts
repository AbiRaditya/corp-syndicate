/** The streets a chase goes through, as corners and what joins them, and the shortest way between two spots. */

import { distance } from "shared/carry/carryRules";
import { Spot } from "shared/world/districtLayout";

export interface Street {
	readonly id: string;
	readonly from: string;
	readonly to: string;
	readonly width: number;
	/** Only for whoever dares. The ones who hunt never come this way. */
	readonly dare?: boolean;
}

export interface StreetMap {
	readonly corners: Readonly<Record<string, Spot>>;
	readonly streets: ReadonlyArray<Street>;
}

export interface OnStreet {
	readonly street: Street;
	/** The nearest spot in the middle of it, how far along that is, and how far away. */
	readonly at: Spot;
	readonly along: number;
	readonly off: number;
}

/** Turning round in a narrow street takes about as long as driving this far. */
const TURNING_ROUND = 55;

function project({ corners }: StreetMap, street: Street, spot: Spot): OnStreet {
	const [a, b] = [corners[street.from], corners[street.to]];
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	const length = math.sqrt(dx * dx + dz * dz);
	const along = math.clamp(((spot.x - a.x) * dx + (spot.z - a.z) * dz) / length, 0, length);
	const at = { x: a.x + (dx / length) * along, z: a.z + (dz / length) * along };
	return { street, at, along, off: distance(at, spot) };
}

export function nearestStreet(map: StreetMap, spot: Spot, shut?: ReadonlySet<string>): OnStreet {
	let best: OnStreet | undefined;
	for (const street of map.streets) {
		if (shut?.has(street.id) === true) continue;
		const here = project(map, street, spot);
		if (best === undefined || here.off < best.off) best = here;
	}
	return best!;
}

export function lengthOf(way: ReadonlyArray<Spot>): number {
	let total = 0;
	for (let i = 1; i < way.size(); i++) total += distance(way[i - 1], way[i]);
	return total;
}

/**
 * From one spot to another along the streets, both ends included. `heading` is
 * the way the car points now, so it does not turn round for a few studs.
 */
export function wayTo(
	map: StreetMap,
	from: Spot,
	to: Spot,
	shut?: ReadonlySet<string>,
	heading?: Spot,
): ReadonlyArray<Spot> {
	const [start, goal] = [nearestStreet(map, from, shut), nearestStreet(map, to, shut)];
	const against = (spot: Spot) => {
		if (heading === undefined) return 0;
		const [dx, dz] = [spot.x - from.x, spot.z - from.z];
		return dx * heading.x + dz * heading.z < 0 && dx * dx + dz * dz > 16 ? TURNING_ROUND : 0;
	};
	const far = new Map<string, number>();
	const via = new Map<string, string>();
	for (const corner of [start.street.from, start.street.to]) {
		far.set(corner, distance(from, map.corners[corner]) + against(map.corners[corner]));
	}
	const done = new Set<string>();
	for (;;) {
		let corner: string | undefined;
		for (const [each, studs] of far) {
			if (!done.has(each) && (corner === undefined || studs < far.get(corner)!)) corner = each;
		}
		if (corner === undefined) break;
		done.add(corner);
		for (const street of map.streets) {
			if (shut?.has(street.id) === true) continue;
			const other = street.from === corner ? street.to : street.to === corner ? street.from : undefined;
			if (other === undefined) continue;
			const studs = far.get(corner)! + distance(map.corners[corner], map.corners[other]);
			if (studs >= (far.get(other) ?? math.huge)) continue;
			far.set(other, studs);
			via.set(other, corner);
		}
	}
	const round = (corner: string) => (far.get(corner) ?? math.huge) + distance(map.corners[corner], to);
	const { from: a, to: b } = goal.street;
	let last = round(a) < round(b) ? a : b;
	const straight = start.street === goal.street ? distance(from, to) + against(to) : math.huge;
	if (straight <= round(last) || round(last) === math.huge) return [from, to];
	const way = [to, map.corners[last]];
	while (via.has(last)) {
		last = via.get(last)!;
		way.push(map.corners[last]);
	}
	way.push(from);
	const out = new Array<Spot>();
	for (let i = way.size() - 1; i >= 0; i--) {
		if (i > 0 && i < way.size() - 1 && distance(way[i], to) < 0.5) continue;
		out.push(way[i]);
	}
	return out;
}

/** The corner somebody on a street is driving towards. */
export function cornerAhead(map: StreetMap, at: Spot, heading: Spot, shut?: ReadonlySet<string>): string {
	const { street } = nearestStreet(map, at, shut);
	const [a, b] = [map.corners[street.from], map.corners[street.to]];
	return (b.x - a.x) * heading.x + (b.z - a.z) * heading.z >= 0 ? street.to : street.from;
}

/** Where somebody may turn to from a corner, apart from the street they come from. */
export function exitsOf(
	{ streets }: StreetMap,
	corner: string,
	from: string,
	shut?: ReadonlySet<string>,
): Array<Street> {
	return streets.filter(
		(street) =>
			(street.from === corner || street.to === corner) && street.id !== from && shut?.has(street.id) !== true,
	);
}
