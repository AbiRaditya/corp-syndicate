/** How a car turns, speeds up, brakes and slides, as plain numbers. */

export const LAUNCH_SPEED = 30;
const SPEEDS_UP = 26;
const BRAKES = 46;
const HANDBRAKES = 20;
const ROLLS_OUT = 9;
const REVERSE = -13;
/** Below this it stands, and a fresh press on the brake backs up. */
export const AT_REST = 1.2;
/** Radius of the tightest turn, and how much wider every bit of speed makes it. */
const TIGHTEST = 7;
const WIDENS = 0.012;
/** How quickly the wheels follow a key or a thumb, and straighten again. */
const WHEEL_TURNS = 7;
const WHEEL_RETURNS = 11;
/** The back only steps out above this speed, this fast and this far. */
export const SLIDE_SPEED = 13;
const STEPS_OUT = 1.5;
const MOST_SLIDE = 0.62;
/** What is left of a slide after a second, with the handbrake off. The grip comes back bit by bit. */
const GRIP = 4.5;
/** Sideways tires cost speed. */
const SCRUBS = 16;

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

export interface Pedals {
	/** -1 is hard left, 1 hard right. */
	readonly steer: number;
	readonly gas: boolean;
	readonly brake: boolean;
	readonly hand: boolean;
}

export interface Motion {
	readonly yaw: number;
	/** Along the way it goes. Negative is backing up. */
	readonly speed: number;
	/** How far the way it goes has turned away from its nose, in radians. */
	readonly slide: number;
	readonly wheel: number;
	/** The brake was already down a moment ago, so it has to be let go before it can back up. */
	readonly braking: boolean;
	/** It was pressed at rest, so for as long as it is held the car backs up. */
	readonly backing: boolean;
	/** Nothing moves it until the brake has been pressed and let go. */
	readonly parked: boolean;
}

export const STANDING_CAR: Omit<Motion, "yaw"> = {
	speed: 0,
	slide: 0,
	wheel: 0,
	braking: false,
	backing: false,
	parked: false,
};

export interface Tune {
	readonly top: number;
	/** Without an engine only the floor moves it: this much, along its nose. */
	readonly slope?: number;
}

function towards(from: number, to: number, by: number): number {
	return from < to ? math.min(to, from + by) : math.max(to, from - by);
}

/** Radians a second at this speed with the wheel hard over. Tight when slow, steadier when fast. */
export function turnRate(speed: number): number {
	return speed / (TIGHTEST + WIDENS * speed * speed);
}

function nextSpeed(motion: Motion, pedals: Pedals, backing: boolean, { top, slope }: Tune, seconds: number): number {
	const { speed, slide } = motion;
	const rolls = slope !== undefined;
	if (backing) return towards(speed, REVERSE, SPEEDS_UP * seconds);
	if (pedals.brake) return towards(speed, 0, BRAKES * seconds);
	if (pedals.hand) return towards(speed, 0, HANDBRAKES * seconds);
	const scrubbed = towards(speed, 0, math.abs(slide) * SCRUBS * seconds);
	if (rolls) return math.min(top, scrubbed + slope * seconds);
	if (!pedals.gas) return towards(scrubbed, 0, ROLLS_OUT * seconds);
	// Decisive from a standstill, and gentler near the top.
	if (scrubbed < 0) return towards(scrubbed, 0, BRAKES * seconds);
	return towards(scrubbed, top, SPEEDS_UP * (1 - 0.45 * math.clamp(scrubbed / top, 0, 1)) * seconds);
}

/** One step of driving. */
export function drive(motion: Motion, pedals: Pedals, tune: Tune, seconds: number): Motion {
	const powered = tune.slope === undefined;
	const pressed = pedals.brake && !motion.braking;
	const parked = motion.parked && !(motion.braking && !pedals.brake);
	const resting = math.abs(motion.speed) < AT_REST;
	const backing = powered && pedals.brake && (motion.backing || (pressed && (resting || motion.speed < 0)));
	const easing = math.abs(pedals.steer) < math.abs(motion.wheel) ? WHEEL_RETURNS : WHEEL_TURNS;
	const wheel = towards(motion.wheel, math.clamp(pedals.steer, -1, 1), easing * seconds);
	if (parked) return { ...motion, speed: 0, slide: 0, wheel, braking: pedals.brake, backing: false, parked };
	const speed = nextSpeed(motion, pedals, backing, tune, seconds);
	let turn = -wheel * turnRate(speed) * seconds;
	let { slide } = motion;
	if (pedals.hand && speed > SLIDE_SPEED && math.abs(wheel) > 0.2) {
		// The nose swings in while the car keeps going the way it went.
		const out = math.clamp(slide + wheel * STEPS_OUT * seconds, -MOST_SLIDE, MOST_SLIDE);
		turn -= out - slide;
		slide = out;
	} else if (slide !== 0) {
		slide *= math.exp(-GRIP * seconds);
		if (math.abs(slide) < 0.01 || speed <= 0) slide = 0;
	}
	return { yaw: wrapAngle(motion.yaw + turn), speed, slide, wheel, braking: pedals.brake, backing, parked };
}

/** The way it really goes, slide and all. */
export function wayOf({ yaw, slide }: Motion): Vector3 {
	return headingOf(yaw + slide);
}
