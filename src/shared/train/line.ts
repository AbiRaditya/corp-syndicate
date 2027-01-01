/**
 * A train that stands still while the world goes past. Where everything along
 * the track is follows from the time alone, so the server knows when a bridge
 * comes and every screen draws it there, without a word between them. The train
 * lies along z and travels towards -z: what comes is ahead, at smaller z.
 */

import { Rng } from "shared/rng";

/** Studs a second. Much more, and the sleepers begin to run backwards on a phone. */
export const LINE_SPEED = 62;

export type Passing = "bridge" | "tunnel" | "signal";
export interface Thing {
	readonly kind: Passing;
	/** Studs along the track from where the ride began. */
	readonly at: number;
	/** How long it is. */
	readonly long: number;
}

export interface Line {
	readonly startedAt: number;
	readonly things: ReadonlyArray<Thing>;
}

/** Nothing happens before this, so there is time to get aboard. */
const FIRST = 14;
const BRIDGE_LONG = 5;
export const TUNNEL_LONG = 416;
/** Between two things on the way, in seconds. */
const LEAST_PAUSE = 8;
const MOST_PAUSE = 12.5;

/** What comes along the track. The same seed always makes the same ride. */
export function planLine(seed: number, seconds: number): ReadonlyArray<Thing> {
	const rng = new Rng(seed);
	const out = new Array<Thing>();
	let when = FIRST;
	let count = 0;
	while (when < seconds) {
		count += 1;
		const tunnel = count % 4 === 3;
		const long = tunnel ? TUNNEL_LONG : BRIDGE_LONG;
		out.push({ kind: tunnel ? "tunnel" : "bridge", at: when * LINE_SPEED, long });
		out.push({ kind: "signal", at: (when - 2.6) * LINE_SPEED, long: 1 });
		when += long / LINE_SPEED + LEAST_PAUSE + rng.nextNumber() * (MOST_PAUSE - LEAST_PAUSE);
	}
	return out;
}

export function travelled({ startedAt }: Line, now: number): number {
	return (now - startedAt) * LINE_SPEED;
}

/** Where the near end of it is now, along the train. */
export function placeOf(line: Line, at: number, now: number): number {
	return travelled(line, now) - at;
}

/** In how many seconds its near end is over this spot. Negative once it has passed. */
export function secondsTo(line: Line, thing: Thing, z: number, now: number): number {
	return (z - placeOf(line, thing.at, now)) / LINE_SPEED;
}

/** The next low bridge for somebody at this spot, as long as it comes within `within` seconds. */
export function nextBridge(
	line: Line,
	z: number,
	now: number,
	within: number,
): { readonly seconds: number; readonly which: number } | undefined {
	let best: { readonly seconds: number; readonly which: number } | undefined;
	line.things.forEach((thing, which) => {
		if (thing.kind !== "bridge") return;
		const seconds = secondsTo(line, thing, z, now);
		if (seconds > -thing.long / LINE_SPEED && seconds < (best?.seconds ?? within)) best = { seconds, which };
	});
	return best;
}

/** Whether a bridge is over this spot right now. */
export function underBridge(line: Line, z: number, now: number): number | undefined {
	for (let i = 0; i < line.things.size(); i++) {
		const { kind, at, long } = line.things[i];
		if (kind !== "bridge") continue;
		const near = placeOf(line, at, now);
		if (z <= near + 1 && z >= near - long - 1) return i;
	}
	return undefined;
}

/** How deep in a tunnel this spot is: 0 outside, 1 well inside. */
export function darkness(line: Line, z: number, now: number): number {
	let most = 0;
	for (const { kind, at, long } of line.things) {
		if (kind !== "tunnel") continue;
		const near = placeOf(line, at, now);
		most = math.max(most, math.min(near - z, z - (near - long)) / 45);
	}
	return math.clamp(most, 0, 1);
}

// ── Curves ─────────────────────────────────────────────────────────────────
/** How sharp the sharpest curve is, and how far it is from one to the next. */
const SHARPEST = 1 / 950;
const SWINGS = (2 * math.pi) / 2900;

/** How far aside the track is, this far from the train, and which way it turns there. Positive is ahead. */
export function bendAt(gone: number, ahead: number): { readonly x: number; readonly turn: number } {
	const [a, w] = [SHARPEST, SWINGS];
	const heading = (s: number) => (-a / w) * math.cos(w * s);
	const aside = (s: number) => (-a / (w * w)) * math.sin(w * s);
	return {
		x: aside(gone + ahead) - aside(gone) - heading(gone) * ahead,
		turn: heading(gone + ahead) - heading(gone),
	};
}

/** How hard the curve is right here, from -1 to 1. Everything leans with it. */
export function leanAt(gone: number): number {
	return math.sin(SWINGS * gone);
}
