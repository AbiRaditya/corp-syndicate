/**
 * What somebody on watch sees and hears, and how fast it adds up. Attention
 * goes from 0 to 1, and everything here is a part of that, or a part a second.
 * Heights count: nobody sees through a floor or straight down their own front.
 */

import { Point } from "shared/carry/carryRules";

export interface At extends Point {
	readonly y: number;
}

/** How far they see in good light, and in the dark. */
export const SIGHT = 42;
export const DARK_SIGHT = 15;
/** Half of what is in front of them: 110 degrees in all. */
export const FRONT = math.rad(55);
/** To the sides they only notice what is this near. */
export const SIDES = math.rad(95);
export const SIDE_SIGHT = 7;
/** Up and down. Somebody who is looking for you lifts their head. */
export const STEEP = math.rad(40);
export const STEEP_SEARCHING = math.rad(58);
/** Seconds until they are sure, right in front of them and at the far end. */
const SURE_NEAR = 1;
const SURE_FAR = 6.5;
/** Nearer than this it makes no more difference. */
const RIGHT_THERE = 6;
const IN_THE_DARK = 0.45;
/** Out of the corner of an eye. */
const ASIDE = 0.5;
/** Somebody who stands still is easier to miss. */
const STILL = 0.7;
/** Less of somebody than this, over the top of something, is a hat on a crate. */
export const LEAST_SHOWN = 0.3;

export interface Eyes {
	readonly at: At;
	/** The way they face, of any length. */
	readonly facing: Point;
	readonly searching: boolean;
	/** How much of the usual distance can be seen tonight. All of it when missing. */
	readonly clear?: number;
}

/** In the rain: how much of the usual distance anybody sees, and how far a noise carries. */
export const RAIN_SIGHT = 0.75;
export const RAIN_SOUND = 0.55;

export interface Sighted {
	readonly at: At;
	readonly dark: boolean;
	readonly still: boolean;
}

/** How far off straight ahead something is, and how far away, all three ways. */
function bearing({ at, facing }: Eyes, to: At): { readonly off: number; readonly tilt: number; readonly gap: number } {
	const [dx, dy, dz] = [to.x - at.x, to.y - at.y, to.z - at.z];
	const flat = math.sqrt(dx * dx + dz * dz);
	const size = math.sqrt(facing.x ** 2 + facing.z ** 2);
	const dot = flat > 0.01 && size > 0 ? (dx * facing.x + dz * facing.z) / (flat * size) : 1;
	return {
		off: math.acos(math.clamp(dot, -1, 1)),
		tilt: math.abs(math.atan2(dy, flat)),
		gap: math.sqrt(flat * flat + dy * dy),
	};
}

/** Whether it is worth checking what is in between. Cheap, so it comes first. */
export function mightSee(eyes: Eyes, { at, dark }: Sighted): boolean {
	const { off, tilt, gap } = bearing(eyes, at);
	if (gap > (dark ? DARK_SIGHT : SIGHT) * (eyes.clear ?? 1)) return false;
	if (tilt > (eyes.searching ? STEEP_SEARCHING : STEEP)) return false;
	return off <= FRONT || (off <= SIDES && gap <= SIDE_SIGHT);
}

/** With a torch in their hand: this far, and this much to either side, it is never dark. */
const BEAM = 26;
const BEAM_WIDE = math.rad(32);
export function inBeam(eyes: Eyes, at: At): boolean {
	const { off, gap } = bearing(eyes, at);
	return gap <= BEAM && off <= BEAM_WIDE;
}

/** How much surer they get in a second of looking. `shown` is how much of somebody can be seen past everything else. */
export function seeing(eyes: Eyes, target: Sighted, shown: number): number {
	if (shown < LEAST_SHOWN || !mightSee(eyes, target)) return 0;
	const { gap, off } = bearing(eyes, target.at);
	const far = math.clamp((gap - RIGHT_THERE) / (SIGHT - RIGHT_THERE), 0, 1);
	const light = (target.dark ? IN_THE_DARK : 1) * (off > FRONT ? ASIDE : 1);
	return (shown * light * (target.still ? STILL : 1)) / (SURE_NEAR + (SURE_FAR - SURE_NEAR) * far);
}

export type NoiseKind = "steps" | "run" | "toss" | "door" | "break" | "swing" | "fight" | "shot" | "phone" | "hiss";

interface Noise {
	readonly reach: number;
	/** What it adds: at once, or in a second of it when it goes on. */
	readonly adds: number;
	readonly goesOn?: boolean;
	/** Nobody has to go and look what that was. */
	readonly sure?: boolean;
}

export const NOISES: Record<NoiseKind, Noise> = {
	/** Walking is silent, except right behind somebody for too long. */
	steps: { reach: 5, adds: 0.3, goesOn: true },
	run: { reach: 28, adds: 1.1, goesOn: true },
	toss: { reach: 30, adds: 0.5 },
	door: { reach: 20, adds: 0.4 },
	break: { reach: 42, adds: 0.6 },
	swing: { reach: 14, adds: 0.4 },
	fight: { reach: 36, adds: 0.7 },
	shot: { reach: 110, adds: 1, sure: true },
	phone: { reach: 46, adds: 0.5 },
	hiss: { reach: 34, adds: 0.5 },
};

/** A wall takes this much off how far it carries, and another floor this much. */
const THROUGH_WALL = 0.65;
const OTHER_FLOOR = 0.75;
/** Farther up or down than this is another floor. */
export const STOREY = 8;
/** At the end of its reach a single noise still counts for this share. */
const FAINT = 0.72;

/** `carried` is how far noises go tonight, as a share of the usual. */
export function hearing(kind: NoiseKind, ears: At, from: At, walled: boolean, carried = 1): number {
	const { reach, adds, goesOn } = NOISES[kind];
	const [dx, dy, dz] = [from.x - ears.x, from.y - ears.y, from.z - ears.z];
	const carries = reach * carried * (walled ? THROUGH_WALL : 1) * (math.abs(dy) > STOREY ? OTHER_FLOOR : 1);
	const share = math.sqrt(dx * dx + dy * dy + dz * dz) / carries;
	if (share > 1) return 0;
	// What goes on fades with the distance. A single noise is there or it isn't, so a toss can be relied on.
	return adds * (goesOn === true ? 1 - share * share : 1 - (1 - FAINT) * share);
}

/** Further up or down than this is another storey. */
const SAME_FLOOR = 10;

/** A lamp, by the spot it shines on. */
export interface Shine {
	readonly at: At;
	readonly reach: number;
	readonly on: boolean;
}

/** On a night when half of them are off: whatever is nearest decides, and where none reaches it is dark. */
export function isUnlit(at: At, lamps: ReadonlyArray<Shine>): boolean {
	let [best, lit] = [math.huge, false];
	for (const lamp of lamps) {
		const gap = math.sqrt((lamp.at.x - at.x) ** 2 + (lamp.at.z - at.z) ** 2);
		const between = math.abs((lamp.at.y ?? 0) - (at.y ?? 0));
		if (between > SAME_FLOOR || gap > lamp.reach || gap >= best) continue;
		best = gap;
		lit = lamp.on;
	}
	return !lit;
}
