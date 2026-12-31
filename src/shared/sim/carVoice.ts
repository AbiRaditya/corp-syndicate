/** How loud and how fast each recording of a car plays, worked out from what the car does. */

import { blend, Gearbox, IDLE_REVS, LOOPS, RED_REVS } from "shared/sim/gearbox";

export interface Layer {
	readonly gain: number;
	readonly speed: number;
}

export interface CarVoice {
	/** For every speed the engine was recorded at: pulling, and with the foot off the gas. */
	readonly pulling: ReadonlyArray<Layer>;
	readonly coasting: ReadonlyArray<Layer>;
	readonly road: Layer;
	readonly squeal: Layer;
}

/** Between two gears the engine lets go for a moment. */
const SHIFT_DIP = 0.45;
/** Tires complain from this much slide on. */
const SQUEALS = 0.1;
/** Pedals answer at once and an engine does not: it opens up faster than it calms down. */
const OPENS = 9;
const CLOSES = 4;

/** `load` is how hard the engine works, from 0 to 1. */
export function easeLoad(load: number, gas: boolean, seconds: number): number {
	return gas ? math.min(1, load + OPENS * seconds) : math.max(0, load - CLOSES * seconds);
}

export interface Doing {
	readonly box: Gearbox;
	readonly load: number;
	/** How much of its top speed it does, how far it slides in radians, and whether it brakes hard. */
	readonly share: number;
	readonly slide: number;
	readonly stopping: boolean;
}

export function voiceFor({ box, load, share, slide, stopping }: Doing): CarVoice {
	const loud = (box.shifting > 0 ? SHIFT_DIP : 1) * (0.5 + 0.5 * math.clamp(box.revs / RED_REVS, 0, 1));
	const shares = blend(box.revs);
	const pace = math.clamp(math.abs(share), 0, 1);
	const engine = (part: number, strength: number, at: number): Layer => ({
		// Two recordings at once keep the same loudness this way.
		gain: math.sqrt(part) * strength * loud,
		speed: math.clamp(box.revs / LOOPS[at], 0.7, 1.35),
	});
	const slips = math.clamp((math.abs(slide) - SQUEALS) * 1.7, 0, 0.75);
	return {
		pulling: shares.map((part, at) => engine(part, math.sqrt(load), at)),
		coasting: shares.map((part, at) => engine(part, math.sqrt(1 - load) * 0.7, at)),
		road: { gain: 0.35 * pace * pace, speed: 0.8 + 0.4 * pace },
		squeal: {
			gain: math.max(slips * math.min(1, pace * 2), stopping ? 0.3 * pace : 0),
			speed: 0.92 + 0.16 * pace,
		},
	};
}

/** The same revs on a single recording that was made at a standstill. */
export function oneLoopSpeed(revs: number): number {
	return 0.8 + (1.35 * (revs - IDLE_REVS)) / (RED_REVS - IDLE_REVS);
}
