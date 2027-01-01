/** Where the water goes when somebody opens the hydrant, and who gets wet feet. */

import { Point } from "shared/carry/carryRules";

export const SPRAYS_FOR = 25;
/** The mouth looks at the road. The water comes down in a puddle that is wide enough to jump into. */
export const SPRAY = {
	at: { x: 21.4, z: -70.65 },
	puddle: { x: 9.5, z: -70.65, wide: 11, long: 9 },
};

export function isInPuddle({ x, z }: Point): boolean {
	const { puddle } = SPRAY;
	const [dx, dz] = [x - puddle.x, z - puddle.z];
	return math.sqrt(dx * dx + dz * dz) < puddle.wide / 2;
}

/** One splash for this many studs of running through it, and a big one for coming down with both feet. */
export const SPLASH_EVERY = 2.4;
export const LANDS_HARD = -14;
