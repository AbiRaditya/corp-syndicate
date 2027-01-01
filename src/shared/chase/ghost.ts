/**
 * A car somebody else drives, as this screen draws it. What the server sends is
 * always a little old, and your own car is already ahead of the server. So every
 * message is driven on from there to now, with the pedals it came with, and
 * whatever was wrong about the last guess fades away instead of jumping.
 */

import { CarState } from "shared/chase/wire";
import { AIR_GRAVITY, drive, Motion, PLAIN, wayOf, wrapAngle } from "shared/sim/carMotion";

/** Never guess further than this. */
export const MOST_GUESS = 0.45;
const STEP = 1 / 30;
/** How soon a wrong guess is put right, in seconds, and when it is too wrong to hide. */
const FADES = 0.16;
const JUMPS = 26;
const TOP = 54;
/** Against a wall the wheels turn and it goes nowhere. */
const HINDERED = 0.7;

export interface Pose {
	readonly at: Vector3;
	readonly yaw: number;
	readonly pitch: number;
	readonly motion: Motion;
}

/** Stops a guess at whatever solid stands in its way. */
export type Clip = (from: Vector3, to: Vector3) => Vector3;

interface Guess {
	readonly at: Vector3;
	readonly motion: Motion;
	readonly rising: number;
}

/** A car this long after it was seen. */
export function driveOn(state: CarState, seconds: number, clip?: Clip): Guess {
	let { at, motion } = state;
	let rising = 0;
	const hindered = math.abs(motion.speed) > 2 && state.real < math.abs(motion.speed) * HINDERED;
	let left = math.clamp(seconds, 0, MOST_GUESS);
	while (left > 1e-4) {
		const step = math.min(STEP, left);
		left -= step;
		if (state.grounded) motion = drive(motion, state.pedals, { top: TOP, feel: PLAIN }, step);
		else rising -= AIR_GRAVITY * step;
		const pace = hindered ? math.sign(motion.speed) * math.min(state.real, math.abs(motion.speed)) : motion.speed;
		at = at.add(wayOf(motion).mul(pace * step));
	}
	return { at: clip !== undefined && at !== state.at ? clip(state.at, at) : at, motion, rising };
}

export class Ghost {
	private state: CarState;
	private seenAt: number;
	private offAt = new Vector3();
	private offYaw = 0;
	private fadesFrom: number;
	/** The biggest jump it had to hide since the last look, in studs. */
	public worst = 0;

	constructor(state: CarState, seenAt: number, now: number) {
		this.state = state;
		this.seenAt = seenAt;
		this.fadesFrom = now;
	}

	public sign(): CarState {
		return this.state;
	}

	/** News, `seenAt` on the same clock as `now`. Old news is no news. */
	public push(state: CarState, seenAt: number, now: number, clip?: Clip): void {
		if (seenAt <= this.seenAt) return;
		const before = this.pose(now, clip);
		this.state = state;
		this.seenAt = seenAt;
		const after = driveOn(state, now - seenAt, clip);
		const off = before.at.sub(after.at);
		this.fadesFrom = now;
		if (off.Magnitude > JUMPS) {
			this.offAt = new Vector3();
			this.offYaw = 0;
			return;
		}
		this.worst = math.max(this.worst, off.Magnitude);
		this.offAt = off;
		this.offYaw = wrapAngle(before.yaw - after.motion.yaw);
	}

	public pose(now: number, clip?: Clip): Pose {
		const { at, motion } = driveOn(this.state, now - this.seenAt, clip);
		const wrong = math.exp(-(now - this.fadesFrom) / FADES);
		return {
			at: at.add(this.offAt.mul(wrong)),
			yaw: wrapAngle(motion.yaw + this.offYaw * wrong),
			pitch: this.state.pitch,
			motion,
		};
	}
}
