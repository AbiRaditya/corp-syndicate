/**
 * Twice on Tuesday, "Behind the counter": who stamps two receipts, where the
 * marked bill goes when it reaches a corner, and what follows. A bill that
 * ends up in the wrong place can always be sent again.
 */

import { COATS, Seat, SEATS } from "shared/jobs/sting";
import { Rng } from "shared/rng";

/** Each counter turns a corner. Round it is the long arm, and straight on is a short end by the wall. */
export type Stop = "arm" | "tail";
/** What the honest man does when he has stamped his one receipt. */
export type Habit = "sip" | "wave";

export interface CounterPlan {
	readonly guilty: Seat;
	readonly habit: Habit;
}

export function planCounter(rng: Rng): CounterPlan {
	return { guilty: SEATS[rng.nextInteger(0, 1)], habit: rng.nextInteger(0, 1) === 0 ? "sip" : "wave" };
}

// ── What each man does, over and over ──────────────────────────────────────

export type Gesture = "rest" | "stamp" | Habit | "pocket";
/** Seconds until he starts again. */
export const ROUND = 6;
const FIRST_STAMP = 1;
/** Everything the guilty man does twice is over by now, so a bill in front of him is stamped soon. */
export const SECOND_STAMP = 2.4;
const STAMP_SECONDS = 0.5;
const [AFTER, AFTER_ENDS] = [3.2, 4.8];

/** `since` is how long he has been at it. Only one of them ever stamps twice. */
export function gestureOf({ guilty, habit }: CounterPlan, seat: Seat, since: number): Gesture {
	const at = since % ROUND;
	const during = (from: number) => at >= from && at < from + STAMP_SECONDS;
	if (during(FIRST_STAMP) || (seat === guilty && during(SECOND_STAMP))) return "stamp";
	if (at < AFTER || at >= AFTER_ENDS) return "rest";
	return seat === guilty ? "pocket" : habit;
}

/** They take turns, so both can be watched. */
export const HEAD_START: Record<Seat, number> = { west: 0, east: ROUND / 2 };

// ── The bill ───────────────────────────────────────────────────────────────

/**
 * "ready": in your hand. "sliding": on its way. "refused": the honest man
 * pushes it back. "lying": it stopped where nobody wants it. "waiting": it is
 * under the guilty man's stamp. "stamped": there is the proof. "done": yours.
 */
export type CounterPhase = "ready" | "sliding" | "refused" | "lying" | "waiting" | "stamped" | "done";
export type Landing = "caught" | "refused" | "missed";

export class CounterGame {
	public phase: CounterPhase = "ready";
	/** The counter the bill was last sent down. */
	public side: Seat = "west";
	/** Where it ended up, once it is past the corner. */
	public stop: Stop | undefined;
	/** Where the guilty man stands. He moves once, when he smells a trap. */
	public guiltyAt: Stop = "arm";
	private readonly plates: Record<Seat, Stop> = { west: "tail", east: "tail" };

	constructor(public readonly plan: CounterPlan) {}

	/** Which way the plate in this corner points. */
	public plateOf(side: Seat): Stop {
		return this.plates[side];
	}

	public slide(side: Seat): boolean {
		if (this.phase !== "ready") return false;
		this.phase = "sliding";
		this.side = side;
		this.stop = undefined;
		return true;
	}

	/** Not once the bill is past it. */
	public canTurn(side: Seat): boolean {
		if (this.phase === "ready") return true;
		return this.phase === "sliding" && this.side === side && this.stop === undefined;
	}

	public turn(side: Seat): boolean {
		if (!this.canTurn(side)) return false;
		this.plates[side] = this.plates[side] === "arm" ? "tail" : "arm";
		return true;
	}

	/** The bill is at the corner and goes the way the plate points. */
	public passCorner(): Stop {
		this.stop = this.plates[this.side];
		return this.stop;
	}

	/** Who stands at this end of this counter. */
	public manAt(side: Seat, stop: Stop): Seat | undefined {
		if (side === this.plan.guilty) return stop === this.guiltyAt ? side : undefined;
		return stop === "arm" ? side : undefined;
	}

	public land(): Landing | undefined {
		if (this.phase !== "sliding" || this.stop === undefined) return undefined;
		const man = this.manAt(this.side, this.stop);
		if (man === undefined) {
			this.phase = "lying";
			return "missed";
		}
		if (man === this.plan.guilty) {
			this.phase = "waiting";
			return "caught";
		}
		this.phase = "refused";
		return "refused";
	}

	/** The guilty man hears his friend turn it down and moves up to the wall. True the first time. */
	public takeFright(): boolean {
		if (this.guiltyAt === "tail") return false;
		this.guiltyAt = "tail";
		return true;
	}

	/** Pushed all the way back to you. */
	public comeBack(): void {
		if (this.phase === "refused") this.phase = "ready";
	}

	public stamp(): boolean {
		if (this.phase !== "waiting") return false;
		this.phase = "stamped";
		return true;
	}

	/** Take it off the counter: to send it again, or because it is proof. */
	public pickUp(): boolean {
		if (this.phase === "lying") this.phase = "ready";
		else if (this.phase === "stamped") this.phase = "done";
		else return false;
		return true;
	}
}

// ── What is said ───────────────────────────────────────────────────────────

/** From behind the counter, looking into the room. */
export const HANDS: Record<Seat, string> = { west: "right", east: "left" };

export function slideLabel(side: Seat): string {
	return `Slide the bill to the ${HANDS[side]}`;
}

export function turnLabel(now: Stop): string {
	return now === "tail" ? "Turn it round the corner" : "Let it run straight on";
}

export const OPENING =
	"One receipt per customer, that's the rule. One of those two stamps a second copy. Slide him my marked bill.";

export function soundsOf({ guilty, habit }: CounterPlan, seat: Seat): string {
	if (seat === guilty) return `${COATS[seat]}: thump. Then thump again, and that copy goes in his coat.`;
	return `${COATS[seat]}: thump. Then he ${habit === "sip" ? "drinks his coffee" : "waves for the bill"}.`;
}

/** What a recruit says about the man they are pointed at. */
export function countStamps({ guilty }: CounterPlan, seat: Seat, sharp: boolean): string {
	if (seat === guilty) return sharp ? "Two stamps, one customer. That's him" : "Thump, thump. I heard two";
	return sharp ? "One stamp each time. He's honest" : "Thump. Just the one";
}

export function taskFor(play: CounterGame): string {
	const { phase, plan, side, stop, guiltyAt } = play;
	if (phase === "ready") {
		return guiltyAt === "tail"
			? "He moved to the wall. Straight on this time"
			: "Who stamps twice? Slide him the bill";
	}
	if (phase === "sliding") {
		if (stop !== undefined) return "There it goes";
		if (play.manAt(side, play.plateOf(side)) !== undefined) return "The corner is set. Watch it go";
		return play.plateOf(side) === "tail" ? "Get to the corner and turn it!" : "Get to the corner, let it run on!";
	}
	if (phase === "refused") return "Not him. It's coming back to you";
	if (phase === "lying") return "Nobody there. Pick the bill up and try again";
	if (phase === "waiting") return `Watch the ${COATS[plan.guilty].lower()}'s stamp`;
	return phase === "stamped" ? "He stamped it! Take the bill" : "Show Sal the stamp";
}
