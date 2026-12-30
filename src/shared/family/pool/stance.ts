/**
 * How somebody stands at the table: beside the line of the shot, bent over it,
 * with the cue running over one hand and moved by the other. All of it follows
 * from where the white ball lies and which way it goes.
 */

import { along, Ball, dot, Flat, long, minus, OUTER, RADIUS, unit, WHITE } from "shared/family/pool/physics";
import { PLAIN, Style } from "shared/family/pool/style";
import { hasRoomFor } from "shared/family/pool/rules";

/** From the edge of the table to the middle of somebody who is about to lean over it. */
const STANDS_OFF = 1.6;
/** What a cue reaches with a hand at the end of it. */
const REACHES = 5.2;
const LEANS_ACROSS = 1.9;
/** A body leaning over the table comes this near to it. */
const HIP_ROOM = 0.6;
const BESIDE = 0.95;

export const rightOf = ({ x, z }: Flat): Flat => ({ x: -z, z: x });

/** Where to walk to for a shot: behind the white ball, or along the side when that is too far away. */
export function standFor(white: Flat, way: Flat, isFree: (at: Flat) => boolean = () => true): Flat {
	const wide = OUTER.x + STANDS_OFF;
	const deep = OUTER.z + STANDS_OFF;
	const back = { x: -way.x, z: -way.z };
	const toSide = math.abs(back.x) > 0.001 ? (wide * math.sign(back.x) - white.x) / back.x : math.huge;
	const toEnd = math.abs(back.z) > 0.001 ? (deep * math.sign(back.z) - white.z) / back.z : math.huge;
	const straight = along(white, back, math.min(toSide, toEnd));
	const grip = along(white, back, REACHES - 0.8);
	const right = rightOf(way);
	const costOf = (at: Flat) => {
		const from = minus(at, white);
		const beside = dot(from, right);
		const behind = -dot(from, way);
		// Behind the ball, near enough, and rather to the left of the cue than to the right of it.
		const far = math.max(0, behind - REACHES) * 1.6 + math.max(0, 2.6 - behind) * 1.5;
		const across = math.max(0, math.abs(beside) - LEANS_ACROSS) + (beside > 0.5 ? 0.8 : 0);
		return far + across + (isFree(at) ? 0 : 20);
	};
	const places = [straight];
	for (const x of [-wide, wide])
		for (const off of [0, -1.5, 1.5, -3, 3]) places.push({ x, z: math.clamp(grip.z + off, -deep, deep) });
	for (const z of [-deep, deep])
		for (const off of [0, -1.5, 1.5]) places.push({ x: math.clamp(grip.x + off, -wide, wide), z });
	return places.reduce((best, at) => (costOf(at) < costOf(best) ? at : best));
}

/** As near as somebody can get to a ball, without playing it. */
export function besideTable(ball: Flat, isFree: (at: Flat) => boolean = () => true): Flat {
	const wide = OUTER.x + STANDS_OFF;
	const deep = OUTER.z + STANDS_OFF;
	const places = [
		{ x: wide, z: ball.z },
		{ x: -wide, z: ball.z },
		{ x: ball.x, z: deep },
		{ x: ball.x, z: -deep },
	];
	const costOf = (at: Flat) => long(minus(at, ball)) + (isFree(at) ? 0 : 20);
	return places.reduce((best, at) => (costOf(at) < costOf(best) ? at : best));
}

export interface Stance {
	/** Where the hips go, and how far the body is turned away from the shot, in degrees to the right. */
	readonly at: Flat;
	readonly turned: number;
}

const inTable = ({ x, z }: Flat): boolean => math.abs(x) < OUTER.x + HIP_ROOM && math.abs(z) < OUTER.z + HIP_ROOM;

/** From where they have walked to, the last step is theirs: next to the cue, as far over as the table lets them. */
export function stanceFor(white: Flat, way: Flat, from: Flat): Stance {
	const right = rightOf(way);
	const behind = math.clamp(-dot(minus(from, white), way), 3.1, 4.9);
	const wanted = along(along(white, way, -behind), right, -BESIDE);
	let at = wanted;
	for (let share = 0; share <= 1 && inTable(at); share += 0.05)
		at = { x: wanted.x + (from.x - wanted.x) * share, z: wanted.z + (from.z - wanted.z) * share };
	const beside = -dot(minus(at, white), right);
	return { at, turned: 26 + math.clamp((beside - BESIDE) * 16, -78, 40) };
}

/**
 * Around the table from one side to another, and never across it. Both ends
 * are where somebody stands, and the way is the shorter one of the two.
 */
export function wayAround(from: Flat, to: Flat): Array<Flat> {
	const wide = OUTER.x + STANDS_OFF;
	const deep = OUTER.z + STANDS_OFF;
	const round = (wide + deep) * 4;
	// Every place on the edge as one number, clockwise from the far left corner.
	const placeOf = ({ x, z }: Flat): number => {
		const gaps = [math.abs(z + deep), math.abs(x - wide), math.abs(z - deep), math.abs(x + wide)];
		const side = gaps.indexOf(math.min(...gaps));
		const [across, down] = [math.clamp(x, -wide, wide), math.clamp(z, -deep, deep)];
		if (side === 0) return across + wide;
		if (side === 1) return wide * 2 + down + deep;
		if (side === 2) return wide * 2 + deep * 2 + (wide - across);
		return wide * 4 + deep * 2 + (deep - down);
	};
	const corners = [
		{ far: 0, at: { x: -wide, z: -deep } },
		{ far: wide * 2, at: { x: wide, z: -deep } },
		{ far: wide * 2 + deep * 2, at: { x: wide, z: deep } },
		{ far: wide * 4 + deep * 2, at: { x: -wide, z: deep } },
	];
	const start = placeOf(from);
	const ahead = (placeOf(to) - start + round) % round;
	const clockwise = ahead <= round / 2;
	const goes = clockwise ? ahead : round - ahead;
	const past = corners
		.map(({ at, far }) => ({ at, far: (clockwise ? far - start + round : start - far + round) % round }))
		.filter(({ far }) => far > 0.05 && far < goes - 0.05);
	past.sort((a, b) => a.far < b.far);
	return [...past.map(({ at }) => at), to];
}

// ── The cue ────────────────────────────────────────────────────────────────

/** Six feet of it at rest, and as long as it takes over the table. */
export const CUE_LONG = 5.6;
/** The tip meets the ball this long after somebody begins to strike. */
export const STRIKES_AFTER = 0.45;
const THROUGH = 0.6;

/** How far the tip is from the white ball. Below nothing it has gone through where the ball was. */
export function gapAt(strikes: boolean, since: number, { drawn, pace, swing }: Style = PLAIN): number {
	if (!strikes) return 0.1 + swing * (1 - math.cos((since / pace) * math.pi * 2));
	const back = STRIKES_AFTER * 0.55;
	if (since < back) return 0.1 + (drawn - 0.1) * math.sin((since / back) * (math.pi / 2));
	if (since < STRIKES_AFTER) {
		const share = (since - back) / (STRIKES_AFTER - back);
		return drawn * (1 - share * share);
	}
	return -THROUGH * math.min(1, (since - STRIKES_AFTER) / 0.1);
}

/** How steep a cue has to be held to clear the wood behind the white ball, in studs up for every stud back. */
export function slopeFor(white: Flat, way: Flat): number {
	const toSide = way.x !== 0 ? (OUTER.x - 0.75 + math.sign(way.x) * white.x) / math.abs(way.x) : math.huge;
	const toEnd = way.z !== 0 ? (OUTER.z - 0.55 + math.sign(way.z) * white.z) / math.abs(way.z) : math.huge;
	return math.clamp((RADIUS + 0.05) / math.max(0.3, math.min(toSide, toEnd)), 0.08, 0.42);
}

/** A comfortable distance for somebody who may put the white ball where they like. */
const COMFORTABLE = 3.9;

/** All by themselves: the white ball right in front of them, and something behind it to play at. */
export function practiceShot(
	balls: ReadonlyArray<Ball>,
	from: Flat,
): { readonly white: Flat; readonly way: Flat } | undefined {
	const others = balls.filter(({ id }) => id !== WHITE);
	let best: { readonly white: Flat; readonly way: Flat } | undefined;
	let least = math.huge;
	for (const target of others) {
		const way = unit(minus(target, from));
		const white = along(from, way, COMFORTABLE);
		const far = long(minus(target, white));
		if (long(minus(target, from)) < COMFORTABLE + 0.6 || !hasRoomFor(white, others) || far > least) continue;
		[best, least] = [{ white, way }, far];
	}
	return best;
}
