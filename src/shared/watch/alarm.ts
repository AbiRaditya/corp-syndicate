/** Who is told, and how. One worried man is not an alarm yet: it takes him a moment, and he can be stopped. */

import { AlarmPoint } from "shared/watch/plan";
import { At, STOREY } from "shared/watch/senses";

/** They are startled first, then take a breath or run, and only then does anybody hear of it. */
export const GASP_SECONDS = 0.9;
export const SHOUT_SECONDS = 1.6;
export const RING_SECONDS = 1.1;
/** Who hears a shout at once, and how long until the whole place has. */
export const SHOUT_REACH = 48;
export const SPREADS_SECONDS = 2.5;
/** Nobody runs farther than this for a bell. */
const WORTH_RUNNING = 90;
/** A surprised man is not ready for a fight: this much of their health is all they have until somebody comes. */
export const SURPRISED = 0.3;

function gap(a: At, b: At): number {
	return math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2) + math.abs(a.y - b.y) * 2;
}

/** The bell to run to, or nothing when shouting is better. Somebody harmless never counts on their voice. */
export function bellFor(
	from: At,
	alarms: ReadonlyArray<AlarmPoint>,
	friends: ReadonlyArray<At>,
	harmless: boolean,
): AlarmPoint | undefined {
	const heard = friends.some(
		(friend) => gap(from, friend) <= SHOUT_REACH && math.abs(friend.y - from.y) < STOREY * 3,
	);
	if (heard && !harmless) return undefined;
	let best: AlarmPoint | undefined;
	let least = WORTH_RUNNING;
	for (const alarm of alarms) {
		const far = gap(from, { x: alarm.x, y: alarm.y ?? 0, z: alarm.z });
		if (far >= least) continue;
		best = alarm;
		least = far;
	}
	return best;
}
