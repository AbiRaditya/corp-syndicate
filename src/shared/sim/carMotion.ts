/** How a car turns, speeds up and brakes, as plain numbers. */

export const LAUNCH_SPEED = 30;
const SPEEDS_UP = 26;
const BRAKES = 46;
const ROLLS_OUT = 12;
const REVERSE = -13;
/** Radians a second, at speed and nearly standing. */
const TURNS = 2.5;
const TURNS_SLOW = 1.5;
/** Pointing further back than this means backing up. */
const BEHIND = math.rad(125);
export function wrapAngle(angle: number): number {
	return math.atan2(math.sin(angle), math.cos(angle));
}

/** The way this heading points. 0 is towards -z, as Roblox has it. */
export function headingOf(yaw: number): Vector3 {
	return new Vector3(-math.sin(yaw), 0, -math.cos(yaw));
}

export function yawTowards(way: Vector3): number {
	return math.atan2(-way.X, -way.Z);
}

export interface Motion {
	readonly yaw: number;
	readonly speed: number;
}

function towards(from: number, to: number, by: number): number {
	return from < to ? math.min(to, from + by) : math.max(to, from - by);
}

/** One step of driving. `push` is where the stick points, empty for hands off. */
export function drive({ yaw, speed }: Motion, push: Vector3, top: number, seconds: number): Motion {
	if (push.Magnitude < 0.1) return { yaw, speed: towards(speed, 0, ROLLS_OUT * seconds) };
	const off = wrapAngle(yawTowards(push) - yaw);
	const backing = math.abs(off) > BEHIND;
	const grip = TURNS_SLOW + (TURNS - TURNS_SLOW) * math.min(1, math.abs(speed) / 20);
	if (backing) {
		// Brake first, then back up with the tail towards the stick.
		if (speed > 0.5) return { yaw, speed: towards(speed, 0, BRAKES * seconds) };
		const tail = wrapAngle(off + math.pi);
		return {
			yaw: wrapAngle(yaw + math.clamp(tail, -grip * seconds, grip * seconds)),
			speed: towards(speed, REVERSE, SPEEDS_UP * seconds),
		};
	}
	// Slower through a corner than down a straight.
	const wanted = top * (1 - 0.5 * math.min(1, math.abs(off) / math.rad(90))) * math.min(1, push.Magnitude);
	const change = speed < wanted ? SPEEDS_UP : BRAKES;
	return {
		yaw: wrapAngle(yaw + math.clamp(off, -grip * seconds, grip * seconds)),
		speed: towards(speed, wanted, change * seconds),
	};
}
