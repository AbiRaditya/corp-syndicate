/**
 * The House Cut: what decides each of its three calls. A scramble for one
 * box, a trick with two, and a crowd that can close one way out. Nothing here
 * touches the world.
 */

import { otherWay, Table, Way, WAYS } from "shared/jobs/benefitLayout";
import { Rng } from "shared/rng";

export const CASHIER_NAME = "Nell, the cashier";

// ── Ringside scramble ──────────────────────────────────────────────────────
/** Whichever runner gets off the mark first. */
export function planRing(rng: Rng): Way {
	return WAYS[rng.nextInteger(0, 1)];
}

/** The bell goes when the Boss does, or after this long. */
export const BELL_AFTER = 9;
/** How long the runners take to get going after the bell. The second one is always a step behind. */
export const HEAD_START = 0.35;
export const EASY_HEAD_START = 1.6;
export const SECOND_STEP = 0.7;
/** A runner needs this long with his hands on the box, untouched. */
export const GRAB_SECONDS = 1;
/** And this long to get it into the car. */
export const RIVAL_LOAD_SECONDS = 3;
/** They run for a living. They don't fight for one. */
export const RUNNER_HEALTH = 60;

const LID_OPEN = 3;
const LID_SHUT = 1.6;
/** Letting go of the box takes a moment, so a lid that has only just shut still lets it through. */
const LID_GRACE = 0.6;
/** The lid over the chute swings open and shut. */
export function isLidOpen(seconds: number): boolean {
	return seconds % (LID_OPEN + LID_SHUT) < LID_OPEN;
}

export function countsAsOpen(seconds: number): boolean {
	return isLidOpen(seconds) || isLidOpen(seconds - LID_GRACE);
}

/** Who has the box, as far as the screen is concerned. */
export type Holder = "nobody" | "us" | "them" | "cashier" | "flying";

export function ringTask(holder: Holder, started: boolean, sameSide: boolean): string {
	if (holder === "cashier") return "Collect your share at the cashier's hatch";
	if (holder === "flying") return "It's in the chute. Get to the cashier";
	if (holder === "us") return "To the cashier, or the chute while it's green";
	if (holder === "them") return "Stop the runner before he reaches his car";
	if (!started) return "Get to the box first. Slide under the ropes";
	return sameSide ? "Grab the cashbox" : "Slide under the ropes and grab the box";
}

// ── The fake purse ─────────────────────────────────────────────────────────
export type Trick = "swap" | "hide";
export type PurseSpot = Table | "hidden";
export type PursePhase = "show" | "waiting" | "bell" | "race";
export type Find = "real" | "fake" | "nothing";

/** Everyone sits for a moment after the show, and then the bell gets them on their feet for this long. */
export const UNTIL_BELL = 2.5;
export const BELL_SECONDS = 7;
/** How long a runner needs to find out he has been had. */
export const FOOLED_SECONDS = 2.5;
export const TROLLEY_SPEED = 17;

export function otherTable(which: Table): Table {
	return which === "left" ? "right" : "left";
}

export function planPurse(rng: Rng): Table {
	return rng.nextInteger(0, 1) === 0 ? "left" : "right";
}

/**
 * Runners go to the place where they saw money, not to the box that had it.
 * Real money convinces both. The fake has one row of real notes on top, which
 * only fools the first: the second tries the other table.
 */
export class Purse {
	public phase: PursePhase = "show";
	public shown: Table | undefined;
	public trick: Trick | undefined;
	/** They were looking when it was played. */
	public seen = false;
	public realAt: PurseSpot;

	constructor(public readonly real: Table) {
		this.realAt = real;
	}

	public show(which: Table): boolean {
		if (this.phase !== "show") return false;
		this.shown = which;
		this.phase = "waiting";
		return true;
	}

	public ring(): boolean {
		if (this.phase !== "waiting") return false;
		this.phase = "bell";
		return true;
	}

	public canTrick(): boolean {
		return this.trick === undefined && (this.phase === "waiting" || this.phase === "bell");
	}

	public play(trick: Trick): boolean {
		if (!this.canTrick()) return false;
		this.trick = trick;
		this.seen = this.phase === "waiting";
		this.realAt = trick === "hide" ? "hidden" : otherTable(this.real);
		return true;
	}

	/** Everyone sits down again, and off they go. */
	public commit(): boolean {
		if (this.phase !== "bell") return false;
		this.phase = "race";
		return true;
	}

	public fakeAt(): Table {
		return this.trick === "swap" ? this.real : otherTable(this.real);
	}

	/** Where the first and the second runner look. */
	public targets(): readonly [PurseSpot, PurseSpot] {
		const { real, realAt, seen } = this;
		const shown = this.shown ?? real;
		if (shown === real) {
			const spot = seen ? realAt : real;
			return [spot, spot];
		}
		return seen ? [this.fakeAt(), realAt] : [shown, real];
	}

	public finds(spot: PurseSpot): Find {
		if (spot === this.realAt) return "real";
		return spot === this.fakeAt() ? "fake" : "nothing";
	}

	/** Nobody goes anywhere near the real one. */
	public isFooled(): boolean {
		return this.targets().every((spot) => this.finds(spot) !== "real");
	}
}

export function purseTask(purse: Purse, holder: Holder): string {
	if (holder === "cashier") return "Collect your share at the cashier's hatch";
	const { phase } = purse;
	if (phase === "show") return "Open one box, so the runners see the money";
	if (phase === "waiting") return "Wait for the bell. They're still watching";
	if (phase === "bell") {
		return purse.trick === undefined ? "They can't see! Swap the boxes or hide ours" : "Get ready to grab our box";
	}
	if (holder === "us") return "Run it to the cashier";
	return holder === "them" ? "Stop the runner before he reaches his car" : "Now! Take the box with the red ribbon";
}

export const SHOW_LABELS: Record<"real" | "fake", string> = {
	real: "Open the real box for them",
	fake: "Open the fake box for them",
};
export const TRICK_LABELS: Record<Trick, string> = {
	swap: "Swap the two boxes",
	hide: "Wheel ours behind the crowd",
};

/** What the runners make of it, so the plan can be judged before the bell. */
export function purseVerdict(purse: Purse): string {
	return purse.shown === purse.real
		? "Real money! They both have their eye on that table."
		: "One of them likes it. The other isn't so sure, and keeps looking at the other table.";
}

export function seenLine(purse: Purse): string {
	return purse.trick === "swap" ? "They swapped them! I saw that." : "They're hiding it behind those people!";
}

// ── Corner team ────────────────────────────────────────────────────────────
export interface CornerPlan {
	/** The champion minds this aisle, so that is where the runner wants to go. */
	readonly champ: Way;
}

export function planCorner(rng: Rng): CornerPlan {
	return { champ: WAYS[rng.nextInteger(0, 1)] };
}

/** Time to look at both aisles before he sets off. */
export const RUNNER_WAITS = 8;

/** Which way the runner leaves the ring. */
export function runnerWay({ champ }: CornerPlan, closed: Way | undefined): Way {
	return closed === champ ? otherWay(champ) : champ;
}

export function cornerTask(
	holder: Holder,
	closed: Way | undefined,
	champ: Way,
	started: boolean,
	sameSide: boolean,
): string {
	if (holder === "cashier") return "Collect your share at the cashier's hatch";
	const open = closed !== undefined ? otherWay(closed) : undefined;
	if (holder === "us") {
		return open !== undefined
			? `Out by the ${open} gate, then to the cashier`
			: "Out by a gate, then to the cashier";
	}
	if (holder === "them") {
		if (closed === undefined && !started) return `He'll go ${champ}. Close an aisle, or wait for him`;
		if (closed === undefined) return "Close the aisle on him, or stop him yourself";
		return `Stop the runner. He has to go ${open}`;
	}
	return sameSide ? "Grab the cashbox" : "It's back in the ring. Slide under the ropes";
}

export function callLabel(way: Way): string {
	return `Send the crowd into the ${way} aisle`;
}
