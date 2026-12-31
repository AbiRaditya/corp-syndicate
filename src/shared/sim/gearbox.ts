/**
 * What an automatic does by itself, worked out from how fast the car goes. It
 * changes nothing about the driving: it is there to be heard and read.
 */

export const IDLE_REVS = 650;
export const RED_REVS = 3900;
/** The share of its top speed at which each gear would run out of breath. */
const REACH = [0.32, 0.58, 0.86, 1.22];
/** It changes up here, and back down well below that, or it would keep changing its mind. */
const UP = [0.28, 0.53, 0.8];
const DOWN = [0.16, 0.39, 0.66];
/** Off the gas it is lazy and picks a high gear. So stepping on it again kicks it down a gear. */
const UP_LAZY = [0.2, 0.4, 0.6];
const DOWN_LAZY = [0.1, 0.27, 0.46];
/** Standing on the gas the engine runs ahead of the wheels. */
const FLARE = 850;
const SHIFTS_FOR = 0.28;
const REVS_UP = 5200;
const REVS_DOWN = 3400;

export interface Gearbox {
	/** From 1 to 4. Backing up is always 1. */
	readonly gear: number;
	readonly revs: number;
	/** Seconds left of the change it is in the middle of. */
	readonly shifting: number;
}

export const IDLING: Gearbox = { gear: 1, revs: IDLE_REVS, shifting: 0 };

/** `share` is how much of its top speed it does. */
export function runGearbox({ gear, revs, shifting }: Gearbox, share: number, gas: boolean, seconds: number): Gearbox {
	const pace = math.abs(share);
	let chosen = gear;
	let left = math.max(0, shifting - seconds);
	const [up, down] = gas ? [UP, DOWN] : [UP_LAZY, DOWN_LAZY];
	if (share < 0) chosen = 1;
	else if (left === 0) {
		if (gear < REACH.size() && pace > up[gear - 1]) chosen = gear + 1;
		else if (gear > 1 && pace < down[gear - 2]) chosen = gear - 1;
	}
	if (chosen > gear) left = SHIFTS_FOR;
	const slips = gas ? FLARE * (1 - math.clamp(pace / REACH[0], 0, 1)) : 0;
	const wanted = math.clamp((pace / REACH[chosen - 1]) * RED_REVS, IDLE_REVS, RED_REVS) + slips;
	const by = (wanted > revs ? REVS_UP : REVS_DOWN) * seconds;
	return {
		gear: chosen,
		revs: wanted > revs ? math.min(wanted, revs + by) : math.max(wanted, revs - by),
		shifting: left,
	};
}

/** The recorded speeds of the engine, and how loud each of them is at these revs. They always add up to one. */
export const LOOPS = [650, 1400, 2300, 3600];

export function blend(revs: number): ReadonlyArray<number> {
	const shares = LOOPS.map(() => 0);
	const last = LOOPS.size() - 1;
	if (revs <= LOOPS[0]) shares[0] = 1;
	else if (revs >= LOOPS[last]) shares[last] = 1;
	else {
		const above = LOOPS.findIndex((each) => each > revs);
		const over = (revs - LOOPS[above - 1]) / (LOOPS[above] - LOOPS[above - 1]);
		shares[above - 1] = 1 - over;
		shares[above] = over;
	}
	return shares;
}
