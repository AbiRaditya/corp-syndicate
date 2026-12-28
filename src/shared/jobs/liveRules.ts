/**
 * Paid in Full, "Live correction": read the proof out over Bell Street's own
 * call boxes, half on the market line and half on the yard line. They send
 * bursts of noise down both wires. Every burst can be seen coming, so talk
 * while the wire is empty.
 */

import { SHOP_Z } from "shared/jobs/paperLayout";
import { Half, HALVES, Side, SIDES, SIGN } from "shared/jobs/pressRules";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export const LINE_NAMES: Record<Side, string> = { west: "market", east: "yard" };

/** Holding the button this long gets one half across. */
export const TALK_SECONDS = 3;
/** A burst fills the line for this long when it arrives. */
export const JAM_SECONDS = 0.6;
/** Talked over, the line squeals for longer. */
export const SQUEAL_SECONDS = 2.4;
/** From the far end of the wire to the box. */
export const TRAVEL_SECONDS = 5;

/** Seconds between bursts: two that are too short to use, one that will do, and one for anybody. */
const SHORT = 2;
const LONG = 4.8;
const LONGEST = 6.4;
const GAPS: ReadonlyArray<number> = [SHORT, SHORT, LONG, LONGEST];
export const CYCLE = SHORT + SHORT + LONG + LONGEST;

export interface Burst {
	/** Seconds after everything starts. */
	readonly at: number;
	/** Follows close on another. A Fixer can filter these out. */
	readonly weak: boolean;
}

export interface LivePlan {
	readonly gaps: Record<Side, ReadonlyArray<number>>;
	/** When the first burst arrives. */
	readonly first: Record<Side, number>;
}

function shuffled(rng: Rng): ReadonlyArray<number> {
	const left = [...GAPS];
	const out = new Array<number>();
	const count = left.size();
	for (let i = 0; i < count; i++) out.push(left.remove(rng.nextInteger(0, left.size() - 1))!);
	return out;
}

export function planLive(rng: Rng): LivePlan {
	const first = () => TRAVEL_SECONDS + 0.5 + rng.nextInteger(0, 4) * 0.5;
	return {
		gaps: { west: shuffled(rng), east: shuffled(rng) },
		first: { west: first(), east: first() },
	};
}

export class Broadcast {
	/** Which half went out on which line. */
	public readonly sent = new Map<Side, Half>();
	/** Lines a Fixer keeps clean. */
	private readonly filtered = new Set<Side>();
	private readonly squealsUntil: Record<Side, number> = { west: 0, east: 0 };

	constructor(public readonly plan: LivePlan) {}

	public burst(line: Side, index: number): Burst {
		const gaps = this.plan.gaps[line];
		const size = gaps.size();
		let at = this.plan.first[line] + math.floor(index / size) * CYCLE;
		for (let i = 0; i < index % size; i++) at += gaps[i];
		return { at, weak: index > 0 && gaps[(index - 1) % size] === SHORT };
	}

	/** Whether this burst makes it down the wire. */
	public counts(line: Side, index: number): boolean {
		return !(this.burst(line, index).weak && this.filtered.has(line));
	}

	public filter(line: Side): void {
		this.filtered.add(line);
	}
	public isFiltered(line: Side): boolean {
		return this.filtered.has(line);
	}

	/** The number of the last burst that has arrived by now, or -1. */
	public lastBurst(line: Side, now: number): number {
		let last = -1;
		// From the cycle before, because the first bursts of this one may be filtered out.
		let index = math.max(0, math.floor((now - this.plan.first[line]) / CYCLE) - 1) * GAPS.size();
		while (this.burst(line, index).at <= now) {
			if (this.counts(line, index)) last = index;
			index += 1;
		}
		return last;
	}

	public isClear(line: Side, now: number): boolean {
		if (now < this.squealsUntil[line]) return false;
		const last = this.lastBurst(line, now);
		return last < 0 || now - this.burst(line, last).at >= JAM_SECONDS;
	}

	/** A burst came in on top of somebody talking. */
	public talkedOver(line: Side, now: number): void {
		this.squealsUntil[line] = now + SQUEAL_SECONDS;
	}

	/** Each line has its own listeners, so each needs a half. */
	public canTalk(line: Side): boolean {
		return !this.sent.has(line) && !this.isDone();
	}

	/** The half that goes out next, on either line. */
	public nextHalf(): Half | undefined {
		return HALVES[this.sent.size()];
	}

	public send(line: Side): Half | undefined {
		const half = this.nextHalf();
		if (!this.canTalk(line) || half === undefined) return undefined;
		this.sent.set(line, half);
		return half;
	}

	public isDone(): boolean {
		return this.sent.size() === SIDES.size();
	}
}

// ── Where things are ───────────────────────────────────────────────────────
export const LIVE_START: Spot = { x: 0, z: -110 };
const BOX_X = 18.5;
export function boxOf(line: Side): Spot {
	return { x: SIGN[line] * BOX_X, z: SHOP_Z + 1.6 };
}
export function micSpot(line: Side): Spot {
	return { x: SIGN[line] * BOX_X, z: SHOP_Z + 6 };
}
export const MIC_REACH = 6;
export const WIRE_Y = 10.6;
const WIRE_END = 82;
/** From the end of the street to the box, and down into it. */
export function wire(line: Side): ReadonlyArray<Vector3> {
	const { x, z } = boxOf(line);
	return [new Vector3(SIGN[line] * WIRE_END, WIRE_Y, z), new Vector3(x, WIRE_Y, z), new Vector3(x, 6.4, z)];
}

// ── What is said ───────────────────────────────────────────────────────────
export const PROOF_LINES: Record<Half, string> = {
	left: "Every shop on this street paid once. Here are the dates.",
	right: "Whoever collects a second time works for Bell Street.",
};
export const ANSWERS: Record<Side, string> = {
	west: "The whole market heard that!",
	east: "Loud and clear down at the yard!",
};

export function liveTask(live: Broadcast): string {
	if (live.isDone()) return "Both halves are out. Hang up at Sal's hatch";
	const [first] = [...live.sent];
	if (first === undefined) return "Hold to talk while a wire is empty";
	return `Now the ${LINE_NAMES[first[0] === "west" ? "east" : "west"]} line. Wait for an empty wire`;
}
