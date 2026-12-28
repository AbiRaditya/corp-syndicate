/**
 * A Familiar Voice, "Dead channel": a cab crosses the town painted on the
 * floor while a message is read out, a piece on every corner. Two masts carry
 * it, and houses get in the way of one or the other. Switch in time to catch
 * the pieces one by one, or mark the one corner that both masts reach, and the
 * cab stops there to take the whole of it.
 */

import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export type Mast = "west" | "east";
export const MASTS: ReadonlyArray<Mast> = ["west", "east"];
export const MAST_NAMES: Record<Mast, string> = { west: "left", east: "right" };

export interface Corner {
	readonly name: string;
	readonly color: readonly [number, number, number];
}
/** In the order the cab comes to them, from the left. */
export const CORNERS: ReadonlyArray<Corner> = [
	{ name: "red", color: [206, 62, 58] },
	{ name: "yellow", color: [236, 182, 44] },
	{ name: "white", color: [232, 224, 204] },
	{ name: "green", color: [92, 176, 96] },
	{ name: "blue", color: [78, 128, 196] },
];
export const PIECES = CORNERS.size();

const MESSAGES: ReadonlyArray<ReadonlyArray<string>> = [
	["Tell the driver", "to wait", "behind the fish market", "with his lights off", "until ten."],
	["The parcel goes", "under the bench", "at the clock yard,", "not the station,", "like last week."],
	["Two of ours", "will be standing", "by the noodle shop", "in borrowed coats", "at closing time."],
];

/** Bars of signal, 0 to 5. */
export type Signal = Record<Mast, number>;
export const FULL_SIGNAL = 5;
/** Enough to understand what is said. */
export const CLEAR = 4;

export interface DeadPlan {
	readonly message: ReadonlyArray<string>;
	/** At each corner. */
	readonly signals: ReadonlyArray<Signal>;
	/** The corner that both masts reach. */
	readonly best: number;
}

export function planDead(rng: Rng): DeadPlan {
	// Never at the very edge of town, where nobody would think of looking.
	const best = rng.nextInteger(1, PIECES - 2);
	const flips = rng.nextInteger(0, 1);
	let turn = 0;
	const signals = new Array<Signal>();
	for (let corner = 0; corner < PIECES; corner++) {
		if (corner === best) {
			signals.push({ west: FULL_SIGNAL, east: FULL_SIGNAL });
			continue;
		}
		// The two take turns more or less, so nobody gets it all from one mast.
		const strong: Mast = (turn + flips) % 2 === 0 ? "west" : "east";
		turn += turn === 1 && rng.nextInteger(0, 1) === 0 ? 2 : 1;
		const weak = rng.nextInteger(0, 2);
		signals.push(strong === "west" ? { west: CLEAR, east: weak } : { west: weak, east: CLEAR });
	}
	return { message: MESSAGES[rng.nextInteger(0, MESSAGES.size() - 1)], signals, best };
}

// ── The way through town ───────────────────────────────────────────────────
export const ROUTE: ReadonlyArray<Spot> = [
	{ x: -26, z: -52 },
	{ x: -8, z: -52 },
	{ x: -8, z: -74 },
	{ x: 8, z: -74 },
	{ x: 8, z: -52 },
	{ x: 26, z: -52 },
];
function legLength(i: number): number {
	const [a, b] = [ROUTE[i - 1], ROUTE[i]];
	return math.abs(a.x - b.x) + math.abs(a.z - b.z);
}
export const ROUTE_LENGTH = (() => {
	let total = 0;
	for (let i = 1; i < ROUTE.size(); i++) total += legLength(i);
	return total;
})();
export const BLOCK_LENGTH = ROUTE_LENGTH / PIECES;

export function alongRoute(studs: number): Spot {
	let left = math.clamp(studs, 0, ROUTE_LENGTH);
	for (let i = 1; i < ROUTE.size(); i++) {
		const length = legLength(i);
		if (left <= length) {
			const [a, b] = [ROUTE[i - 1], ROUTE[i]];
			const share = left / length;
			return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
		}
		left -= length;
	}
	return ROUTE[ROUTE.size() - 1];
}

/** Every bend between two places on the way, and both ends. */
export function wayBetween(from: number, to: number): ReadonlyArray<Spot> {
	const bends = new Array<number>();
	let at = 0;
	for (let i = 1; i < ROUTE.size() - 1; i++) {
		at += legLength(i);
		if (at > math.min(from, to) && at < math.max(from, to)) bends.push(at);
	}
	if (from > to) bends.sort((a, b) => a > b);
	return [from, ...bends, to].map(alongRoute);
}

export function cornerAt(studs: number): number {
	return math.clamp(math.floor(studs / BLOCK_LENGTH), 0, PIECES - 1);
}
/** How far along the middle of a corner is. */
export function middleOf(corner: number): number {
	return (corner + 0.5) * BLOCK_LENGTH;
}
export const CORNER_SPOTS: ReadonlyArray<Spot> = CORNERS.map((_, corner) => alongRoute(middleOf(corner)));

/** The corner somebody standing here means. */
export function cornerNear(here: Spot, reach = 7): number | undefined {
	let best: number | undefined;
	let gap = reach;
	CORNER_SPOTS.forEach((spot, corner) => {
		const away = math.sqrt((spot.x - here.x) ** 2 + (spot.z - here.z) ** 2);
		if (away > gap) return;
		best = corner;
		gap = away;
	});
	return best;
}

export const CAB_SPEED = 4;
/** A mast has to be clear for this long to bring a piece across. */
export const CATCH_SECONDS = 1.4;
/** At a marker, and before turning round at the edge of town. */
export const STOP_SECONDS = 2;
export const TURN_SECONDS = 1.2;
export const HEAD_START = 3;

// ── How it goes ────────────────────────────────────────────────────────────
export class DeadChannel {
	public active: Mast = "west";
	public marker: number | undefined;
	public readonly heard = new Set<number>();
	private corner: number | undefined;
	private clearFor = 0;

	constructor(public readonly plan: DeadPlan) {}

	public isDone(): boolean {
		return this.heard.size() === PIECES;
	}

	public flip(): void {
		this.active = this.active === "west" ? "east" : "west";
	}

	/** The cab spends a moment at this corner. Returns the piece that just came through, if one did. */
	public listen(corner: number, seconds: number): number | undefined {
		if (this.corner !== corner) {
			this.corner = corner;
			this.clearFor = 0;
		}
		if (this.heard.has(corner)) return undefined;
		this.clearFor = this.plan.signals[corner][this.active] >= CLEAR ? this.clearFor + seconds : 0;
		if (this.clearFor < CATCH_SECONDS) return undefined;
		this.heard.add(corner);
		return corner;
	}

	public mark(corner: number): boolean {
		if (this.isDone() || this.marker === corner) return false;
		this.marker = corner;
		return true;
	}

	/** The cab has pulled up at the marker. She has time to try both masts there, so it is never for nothing. */
	public stopAtMarker(): "whole" | "piece" | undefined {
		const { marker, plan } = this;
		if (marker === undefined) return undefined;
		this.marker = undefined;
		if (marker !== plan.best) {
			this.heard.add(marker);
			return "piece";
		}
		for (let piece = 0; piece < PIECES; piece++) this.heard.add(piece);
		return "whole";
	}

	/** The message so far, with gaps. */
	public transcript(): string {
		return this.plan.message.map((piece, i) => (this.heard.has(i) ? piece : "...")).join(" ");
	}
}

// ── Where things are ───────────────────────────────────────────────────────
/** At the edge of town, with the whole of it in view. */
export const SWITCH_SPOT: Spot = { x: 0, z: -41 };
export const SWITCH_REACH = 6;

// ── What is said ───────────────────────────────────────────────────────────
export function deadTask(channel: DeadChannel): string {
	if (channel.isDone()) return "Give Mrs. Vega the message";
	if (channel.marker !== undefined) return `Wait for the cab on the ${CORNERS[channel.marker].name} corner`;
	return "Switch to the mast with most bars, or mark a spot";
}

/** What a Lookout sees from the edge of the map. */
export function clearView({ plan }: DeadChannel): string {
	return `Both masts reach the ${CORNERS[plan.best].name} corner`;
}
