/**
 * What is in the way of the camera, how see-through it gets, and when it comes
 * back. Nothing in here knows about parts: the screen measures, this decides.
 */

import { crossesBox } from "shared/sim/sight";

/** "self" is the player's own character, "target" the rival they are busy with. */
export type Who = "self" | "crew" | "other" | "rival" | "target";

/**
 * How much of somebody is taken away. People stay an outline. Rivals stay a
 * good deal more than that, so nobody is ever hit by somebody they could not see.
 */
export const GLASS: Record<Who, number> = { self: 0.85, crew: 0.8, other: 0.8, rival: 0.66, target: 0.45 };
/** Cars, posts, lamps and signs. */
export const THING_GLASS = 0.85;

/** Half as wide as somebody with a hat and a coat on. */
const BODY = 1.35;
/** Whoever is in the way already has to get this much further out of it. */
const SLACK = 0.55;
/** This near to the end of a look, they are not in front of it but next to it. */
const BESIDE = 1.6;
/** Somebody this close to the camera covers half the screen, wherever they stand in it. */
const CLOSE = 5.2;
const CLOSE_SLACK = 0.9;
const IN_VIEW = math.cos(math.rad(58));
/** A look runs past the edges of a thing by this much before the thing is in the way. */
const EDGE = 0.25;
/** The camera itself is never this near to a thing without it filling the screen. */
const AT_THE_LENS = 1;

/** Seconds something stays see-through after it is out of the way, in case it comes straight back. */
export const GRACE = 0.25;
/** How quickly it goes. */
const GOES = 16;
/**
 * How much comes back in a second, evenly. Nearly solid is the worst there is:
 * Roblox then draws a head over its own hair, so that part has to be short.
 */
const RETURNS = 2.4;
/** Nobody sees less than this. */
const DONE = 0.01;

/** How far apart two straight stretches are where they come closest, and how far along the first one that is. */
export function closest(a: Vector3, b: Vector3, c: Vector3, d: Vector3): [gap: number, along: number] {
	const first = b.sub(a);
	const second = d.sub(c);
	const between = a.sub(c);
	const [aa, bb, ab] = [first.Dot(first), second.Dot(second), first.Dot(second)];
	const [af, bf] = [first.Dot(between), second.Dot(between)];
	const spread = aa * bb - ab * ab;
	let s = spread > 1e-6 ? math.clamp((ab * bf - af * bb) / spread, 0, 1) : 0;
	const t = bb > 1e-6 ? math.clamp((ab * s + bf) / bb, 0, 1) : 0;
	// Where the second one ends, the first may still come closer.
	s = aa > 1e-6 ? math.clamp((ab * t - af) / aa, 0, 1) : 0;
	return [a.add(first.mul(s)).sub(c.add(second.mul(t))).Magnitude, s];
}

/** Somebody from head to feet, standing, bent or lying down. */
export interface Figure {
	readonly head: Vector3;
	readonly feet: Vector3;
}

/** Whether somebody hides what is at the end of this look. `already` is whether they are see-through now. */
export function hides({ feet, head }: Figure, eye: Vector3, spot: Vector3, already: boolean): boolean {
	const [gap, along] = closest(eye, spot, head, feet);
	return (1 - along) * spot.sub(eye).Magnitude > BESIDE && gap < BODY + (already ? SLACK : 0);
}

/** Whether somebody stands so close to the camera that they fill the screen. */
export function crowds({ feet, head }: Figure, eye: Vector3, look: Vector3, already: boolean): boolean {
	const body = feet.sub(head);
	const long = body.Dot(body);
	const share = long > 1e-6 ? math.clamp(eye.sub(head).Dot(body) / long, 0, 1) : 0;
	const way = head.add(body.mul(share)).sub(eye);
	const far = way.Magnitude;
	if (far > CLOSE + (already ? CLOSE_SLACK : 0)) return false;
	return far < BODY || way.div(far).Dot(look) > IN_VIEW;
}

/** From above, across a table: whoever stands anywhere near the line counts, however high the camera hangs. */
export function standsBetween(at: Vector3, eye: Vector3, spot: Vector3, wide: number, beside: number): boolean {
	const flat = new Vector3(1, 0, 1);
	const way = spot.sub(eye).mul(flat);
	const far = way.Magnitude;
	if (far === 0) return false;
	const from = at.sub(eye).mul(flat);
	const along = from.Dot(way.Unit);
	return along > 0 && along < far - beside && from.sub(way.Unit.mul(along)).Magnitude < wide;
}

/** Whether a box hides what is at the end of a look. All of it as the box itself sees it. */
export function blocks(half: Vector3, eye: Vector3, spot: Vector3, already: boolean): boolean {
	return crossesBox(half.add(Vector3.one.mul(EDGE + (already ? SLACK : 0))), eye, spot);
}

/** Whether the camera has its nose against a box, or is inside it. */
export function touchesLens(half: Vector3, eye: Vector3, already: boolean): boolean {
	const room = AT_THE_LENS + (already ? SLACK : 0);
	return math.abs(eye.X) < half.X + room && math.abs(eye.Y) < half.Y + room && math.abs(eye.Z) < half.Z + room;
}

/** Roblox's camera stops on the very face of a wall, or a hair behind it. */
const IN_THE_FACE = 0.5;

/** The way out to where a wall is this far away, seen as the wall itself sees it. Nothing when it is that far already. */
export function awayFrom(half: Vector3, eye: Vector3, gap: number): Vector3 {
	const edge = eye.Max(half.mul(-1)).Min(half);
	const out = eye.sub(edge);
	const far = out.Magnitude;
	if (far > 0) return far < gap ? out.mul(gap / far - 1) : Vector3.zero;
	const [x, z] = [half.X - math.abs(eye.X), half.Z - math.abs(eye.Z)];
	const deep = math.min(x, z);
	if (deep > IN_THE_FACE) return Vector3.zero;
	return x < z
		? new Vector3((gap + deep) * (eye.X < 0 ? -1 : 1), 0, 0)
		: new Vector3(0, 0, (gap + deep) * (eye.Z < 0 ? -1 : 1));
}

/** How far back the camera is right now, and whether it is on its way out again after a wall. */
export interface Leash {
	far: number;
	/** How much there was behind it a frame ago. */
	room: number;
	freeAt: number;
	eases: boolean;
}

export function newLeash(room: number): Leash {
	return { far: room, room, freeAt: 0, eases: false };
}

/** More than this in one frame is a wall that came or went, and not somebody who zooms. */
const SUDDEN = 1;
/** After a wall it waits this long: past a fence, the next post is not far. */
const HOLDS = 0.35;
/** And then goes back out at this rate. */
const OUT_RATE = 4;
const THERE = 0.1;

/** How far back the camera goes this frame, with this much room behind it. In front of a wall at once, and away from it gently. */
export function letOut(leash: Leash, room: number, now: number, dt: number): number {
	if (math.abs(room - leash.room) > SUDDEN) {
		leash.freeAt = now + HOLDS;
		leash.eases = true;
	}
	leash.room = room;
	const more = room - leash.far;
	if (more <= 0 || !leash.eases) leash.far = room;
	else if (now >= leash.freeAt) leash.far += more * (1 - math.exp(-OUT_RATE * dt));
	if (now >= leash.freeAt && room - leash.far < THERE) {
		leash.far = room;
		leash.eases = false;
	}
	return leash.far;
}

/** Whether somebody stands in or on it: a lift, a stage. What carries them stays as it is. */
export function carries(half: Vector3, at: Vector3): boolean {
	return math.abs(at.X) < half.X && math.abs(at.Z) < half.Z && at.Y > -half.Y - 1 && at.Y < half.Y + 4;
}

/** How see-through one thing is, and when it was last in the way. */
export interface Veil {
	share: number;
	goal: number;
	until: number;
}

export function newVeil(): Veil {
	return { share: 0, goal: 0, until: 0 };
}

/**
 * One frame further. `wanted` is missing while it is not in the way. `cut` is
 * for a camera that is suddenly somewhere else: there is nothing to ease then.
 * Returns whether it is still worth keeping.
 */
export function easeVeil(veil: Veil, wanted: number | undefined, now: number, dt: number, cut = false): boolean {
	if (wanted !== undefined) {
		veil.goal = wanted;
		veil.until = now + GRACE;
	} else if (cut || now >= veil.until) veil.goal = 0;
	const gap = veil.goal - veil.share;
	if (cut) veil.share = veil.goal;
	else veil.share += gap > 0 ? gap * (1 - math.exp(-GOES * dt)) : math.max(gap, -RETURNS * dt);
	if (math.abs(veil.goal - veil.share) < DONE) veil.share = veil.goal;
	return veil.share > 0 || veil.goal > 0;
}

/** The rival to keep in sight: the nearest, but never back and forth between two who are about as near. */
export function keepInSight(
	rivals: ReadonlyArray<{ readonly id: string; readonly far: number }>,
	now: string | undefined,
	within: number,
): string | undefined {
	let best: string | undefined;
	let least = within;
	for (const { far, id } of rivals) {
		const counts = id === now ? far - STICKS : far;
		if (counts >= least) continue;
		best = id;
		least = counts;
	}
	return best;
}
const STICKS = 2;

/** The space something takes up, along the axes of the world. */
export interface Bounds {
	readonly low: Vector3;
	readonly high: Vector3;
}

/** Nothing longer than this goes along with something else. */
const LONGEST = 25;
const TOUCHING = 0.15;
const MOST_TOGETHER = 24;

function touch(a: Bounds, b: Bounds): boolean {
	return (["X", "Y", "Z"] as const).every(
		(axis) => a.low[axis] - TOUCHING <= b.high[axis] && b.low[axis] - TOUCHING <= a.high[axis],
	);
}

/**
 * Everything that hangs together with the first one, by touching it or
 * something else that does: the arm of a lamp post, the crown of a tree.
 * Returns their places in the list, the first one's included.
 */
export function together(first: number, all: ReadonlyArray<Bounds>): Array<number> {
	const found = [first];
	const sizeOf = ({ high, low }: Bounds) => high.sub(low);
	const fits = (each: Bounds) => {
		const { X, Y, Z } = sizeOf(each);
		return math.max(X, Y, Z) <= LONGEST;
	};
	if (!fits(all[first])) return found;
	for (let i = 0; i < found.size() && found.size() < MOST_TOGETHER; i++) {
		const from = all[found[i]];
		all.forEach((each, index) => {
			if (found.size() < MOST_TOGETHER && !found.includes(index) && fits(each) && touch(from, each))
				found.push(index);
		});
	}
	return found;
}
