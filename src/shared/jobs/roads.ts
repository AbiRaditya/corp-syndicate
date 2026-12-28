/** Ways along the ground for anything on wheels, as plain spots. */

import { Spot } from "shared/world/districtLayout";

/** Smooth corners, so nothing on wheels turns on the spot. */
export function rounded(points: ReadonlyArray<Spot>, radius = 9): ReadonlyArray<Spot> {
	const out = [points[0]];
	for (let i = 1; i < points.size() - 1; i++) {
		const [from, corner, to] = [points[i - 1], points[i], points[i + 1]];
		const toward = (other: Spot): Spot => {
			const [dx, dz] = [other.x - corner.x, other.z - corner.z];
			const length = math.sqrt(dx * dx + dz * dz);
			const share = math.min(radius, length / 2) / length;
			return { x: corner.x + dx * share, z: corner.z + dz * share };
		};
		const [a, b] = [toward(from), toward(to)];
		for (const t of [0, 0.25, 0.5, 0.75, 1]) {
			const [p, q, r] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
			out.push({ x: a.x * p + corner.x * q + b.x * r, z: a.z * p + corner.z * q + b.z * r });
		}
	}
	out.push(points[points.size() - 1]);
	return out;
}

export function studsOf(route: ReadonlyArray<Spot>): number {
	let total = 0;
	for (let i = 1; i < route.size(); i++) {
		total += math.sqrt((route[i].x - route[i - 1].x) ** 2 + (route[i].z - route[i - 1].z) ** 2);
	}
	return total;
}

/** What is left of a route after this many studs. */
export function rest(route: ReadonlyArray<Spot>, studs: number): ReadonlyArray<Spot> {
	let left = studs;
	for (let i = 1; i < route.size(); i++) {
		const [from, to] = [route[i - 1], route[i]];
		const leg = math.sqrt((to.x - from.x) ** 2 + (to.z - from.z) ** 2);
		if (left < leg) {
			const share = math.max(0, left) / leg;
			const at = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
			return [at, ...route.filter((_, index) => index >= i)];
		}
		left -= leg;
	}
	const last = route[route.size() - 1];
	return [last, last];
}
