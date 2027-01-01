/** A ball of paper and a bin in the corner. The farther away, the better it is when it goes in. */

import { Point } from "shared/carry/carryRules";

export const BIN: Point = { x: 33.9, z: -131.6 };
export const BIN_TOP = 2.1;
export const NEAREST = 4.5;
export const FARTHEST = 12.5;
/** In front of them, more or less. */
const LOOKS_AT = 0.82;

/** From here, looking this way, somebody could throw one. */
export function canToss(from: Point, look: Point): boolean {
	const [dx, dz] = [BIN.x - from.x, BIN.z - from.z];
	const far = math.sqrt(dx * dx + dz * dz);
	if (far < NEAREST || far > FARTHEST) return false;
	return (dx * look.x + dz * look.z) / far > LOOKS_AT;
}

/** How often it goes in. */
export function chanceFrom(far: number): number {
	return math.clamp(1.02 - far * 0.073, 0.12, 0.8);
}

/** Over the top and down again. */
export function arc(from: Vector3, to: Vector3, points = 12): Array<Vector3> {
	const out = new Array<Vector3>();
	const high = 1.2 + to.sub(from).Magnitude * 0.16;
	for (let i = 0; i <= points; i++) {
		const t = i / points;
		out.push(from.Lerp(to, t).add(new Vector3(0, 4 * high * t * (1 - t), 0)));
	}
	return out;
}

export const WENT_IN: ReadonlyArray<string> = ["In.", "Nothing but bin.", "In. Did anybody see?", "In. Of course."];
export const MISSED: ReadonlyArray<string> = [
	"Off the rim.",
	"The bin moved.",
	"Close. To the wall.",
	"It's the paper. Cheap paper.",
];
/** This many in a row, and people begin to look. */
export const ON_A_ROLL = 3;
