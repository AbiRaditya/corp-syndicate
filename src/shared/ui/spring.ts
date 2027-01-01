/** What a pointer hangs on: it overshoots a little and settles. Numbers never do, they are printed as they are. */

export interface Spring {
	at: number;
	speed: number;
}

/** How hard it pulls, and how soon it is tired. Less than twice the root of the pull swings past. */
const PULL = 220;
const TIRED = 17;
/** Long frames are cut up, or the pointer would fly off. */
const LONGEST = 1 / 60;
const STILL = { way: 0.0005, speed: 0.005 };

/** Move on by `dt` seconds. True while there is still something to see. */
export function swing(spring: Spring, to: number, dt: number): boolean {
	let left = math.min(dt, 0.25);
	while (left > 0) {
		const step = math.min(left, LONGEST);
		spring.speed += ((to - spring.at) * PULL - spring.speed * TIRED) * step;
		spring.at += spring.speed * step;
		left -= step;
	}
	if (math.abs(to - spring.at) > STILL.way || math.abs(spring.speed) > STILL.speed) return true;
	spring.at = to;
	spring.speed = 0;
	return false;
}
