/** What a knock from another car does to yours. It costs speed and a little line, never the wheel. */

import { Motion } from "shared/sim/carMotion";

export interface Shove {
	/** Which way it pushes, as the driver sees it: -1 left, 1 right, 0 straight from behind. */
	readonly side: number;
	/** The share of its speed that is gone. */
	readonly takes: number;
}

/** In radians. Well short of where a car would come round. */
const MOST_ASIDE = 0.34;
/** Two knocks in a row never add up to more than this. */
const MOST_SLIDE = 0.45;
const MOST_TAKEN = 0.35;

/** The nose stays where the driver points it. Only the way it goes is knocked aside, and the tires bring that back. */
export function shoved(motion: Motion, { side, takes }: Shove): Motion {
	const aside = -math.clamp(side, -1, 1) * MOST_ASIDE;
	const most = math.max(MOST_SLIDE, math.abs(motion.slide));
	return {
		...motion,
		speed: motion.speed * (1 - math.clamp(takes, 0, MOST_TAKEN)),
		slide: motion.speed > 0 ? math.clamp(motion.slide + aside, -most, most) : motion.slide,
	};
}
