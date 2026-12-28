/**
 * The Night Whistle, "Change the line": where the clerk's car goes with the
 * switches as they stand, what the button does at each point along the way,
 * and when the patrol can see it.
 */

import {
	APPROACH,
	BRANCH,
	FAST,
	LOOKED_AT,
	ROUND,
	RUN,
	TO_ONE,
	TO_TWO,
	WAGON_FROM,
	WAGON_TO,
} from "shared/jobs/railLayout";
import { join, reversed, Way } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export type FirstWay = "fast" | "branch";
export type Line = "one" | "two";

export interface PointsPlan {
	/** The face of the platform with the lamp on. */
	readonly lit: Line;
	/** How the second switch happens to stand. */
	readonly last: Line;
	/** Seconds into its round when the patrol's lamp is lit. */
	readonly phase: number;
}

export function planPoints(rng: Rng): PointsPlan {
	const line = (): Line => (rng.nextInteger(0, 1) === 0 ? "one" : "two");
	return { lit: line(), last: line(), phase: rng.nextInteger(0, 8) };
}

export function otherLine(line: Line): Line {
	return line === "one" ? "two" : "one";
}

// ── The patrol ─────────────────────────────────────────────────────────────
export const LOOKS_SECONDS = 4;
export const AWAY_SECONDS = 5.5;
/** The lamp comes up this long before anybody looks along it. */
export const WARNING_SECONDS = 1;
export type Gaze = "looking" | "turning" | "away";

export function gazeAt(phase: number, seconds: number): Gaze {
	const at = (seconds + phase) % (LOOKS_SECONDS + AWAY_SECONDS);
	if (at < LOOKS_SECONDS) return "looking";
	return at >= LOOKS_SECONDS + AWAY_SECONDS - WARNING_SECONDS ? "turning" : "away";
}

/** Half the length of the clerk's car. */
export const HALF_CAR = 7;
export function inLamplight(car: Spot): boolean {
	return (
		car.x > LOOKED_AT.x0 &&
		car.x < LOOKED_AT.x1 &&
		car.z - HALF_CAR < LOOKED_AT.z1 &&
		car.z + HALF_CAR > LOOKED_AT.z0
	);
}

export const WAGON_SPEED = 16;
export const WAGON_SECONDS = (WAGON_FROM.z - WAGON_TO.z) / WAGON_SPEED;

// ── The way ────────────────────────────────────────────────────────────────
const SPEEDS = { approach: 9, fast: 15, branch: 10, run: 11, last: 14 };
/** Studs before the first switch and the second one where they can be thrown from the running board. */
const LAST_REACH = 30;
/** The way round the end stops this far short of the platform's middle until the crossover is thrown. */
const CROSSOVER_SHORT = 44;
/** On the branch, from here on the wagon's lever is beside the car. */
const WAGON_LEVER = { from: 40, to: 112 };

export type Lever = "first" | "wagon" | "last" | "crossover";
export type CarOffer =
	| { readonly kind: "roll"; readonly label: string }
	| { readonly kind: "brake"; readonly label: string }
	| { readonly kind: "throw"; readonly lever: Lever; readonly label: string };

export class Journey {
	public first: FirstWay = "fast";
	public last: Line;
	public rolling = false;
	public aboard = false;
	public wagonSent = false;
	/** The patrol saw the clerk, and holds the second switch against him. */
	public seen = false;
	public docked = false;
	/** Set for the platform at the end of the loop. */
	public crossed = false;

	constructor(public readonly plan: PointsPlan) {
		this.last = plan.last;
	}

	/** All the way to the lit face of the platform, the short way or round the end. */
	public way(): Way {
		const { lit } = this.plan;
		const middle = this.first === "fast" ? FAST : BRANCH;
		const direct = this.last === "one" ? TO_ONE : TO_TWO;
		const round = this.last === "one" ? ROUND : reversed(ROUND);
		return this.last === lit ? join(APPROACH, middle, RUN, direct) : join(APPROACH, middle, RUN, direct, round);
	}

	/** Studs from the start to the first switch, the join and the second switch. */
	public marks(): { readonly first: number; readonly joined: number; readonly last: number } {
		const first = lengthOf(APPROACH);
		const joined = first + lengthOf(this.first === "fast" ? FAST : BRANCH);
		return { first, joined, last: joined + lengthOf(RUN) };
	}

	/** Studs to where the car waits at the crossover, on the long way round. */
	public waitsAt(): number | undefined {
		return this.last === this.plan.lit || this.crossed ? undefined : lengthOf(this.way()) - CROSSOVER_SHORT;
	}

	public speedAt(travelled: number): number {
		const { first, joined, last } = this.marks();
		if (travelled < first) return SPEEDS.approach;
		if (travelled < joined) return SPEEDS[this.first];
		if (travelled >= last) return SPEEDS.last;
		// Quickly past the patrol, and then slowly enough to read the second switch.
		return travelled < last - LAST_REACH ? SPEEDS.fast : SPEEDS.run;
	}

	/** The lever within reach of the running board, if any. */
	public leverAt(travelled: number): Lever | undefined {
		const { first, joined, last } = this.marks();
		if (travelled < first) return "first";
		if (this.first === "branch" && !this.wagonSent && travelled < joined) {
			const along = travelled - first;
			return along >= WAGON_LEVER.from && along <= WAGON_LEVER.to ? "wagon" : undefined;
		}
		// Beside the car from the moment it leaves the dark side of the platform.
		const waits = this.waitsAt();
		if (waits !== undefined && travelled >= last + lengthOf(TO_ONE)) return "crossover";
		return !this.seen && travelled >= last - LAST_REACH && travelled < last ? "last" : undefined;
	}

	public offer(travelled: number): CarOffer | undefined {
		if (!this.aboard || this.docked) return undefined;
		const lever = this.leverAt(travelled);
		if (lever === "crossover") return { kind: "throw", lever, label: "Throw the crossover to the platform" };
		if (!this.rolling) return { kind: "roll", label: "Let it roll" };
		if (lever === undefined) return { kind: "brake", label: "Brake" };
		const label =
			lever === "wagon"
				? "Send the empty wagon across"
				: lever === "first"
					? `Throw the switch: ${this.first === "fast" ? "branch" : "fast"} line`
					: `Throw the switch: line ${otherLine(this.last)}`;
		return { kind: "throw", lever, label };
	}

	/** Returns whether anything moved. Levers behind the car are out of reach. */
	public pull(lever: Lever, travelled: number): boolean {
		if (this.leverAt(travelled) !== lever) return false;
		if (lever === "first") this.first = this.first === "fast" ? "branch" : "fast";
		else if (lever === "wagon") this.wagonSent = true;
		else if (lever === "crossover") {
			this.crossed = true;
			// It may have been standing there, waiting for this.
			this.rolling = true;
		} else this.last = otherLine(this.last);
		return true;
	}

	/** They blow a whistle and set the second switch for the dark side. */
	public spot(): void {
		this.seen = true;
		this.last = otherLine(this.plan.lit);
	}

	public task(travelled: number): string {
		if (this.docked) return "Take the freight book from the clerk";
		if (!this.aboard) return "Step aboard beside the clerk";
		const { first, joined, last } = this.marks();
		const side = `line ${this.plan.lit}`;
		if (travelled < first) return "Pick a line: fast past the lamp, or the branch";
		if (travelled < joined) {
			if (this.first === "fast") return "Brake before the red light. Go when it's dark";
			return this.wagonSent ? "The wagon hides you. Carry on" : "Send the empty wagon to block their view";
		}
		if (travelled < last) {
			if (this.seen) return "They saw you! It goes the long way round now";
			return this.last === this.plan.lit
				? `Set for ${side}, the lit one. Hold on`
				: `The lamp is on ${side}. Throw the switch`;
		}
		if (this.last === this.plan.lit) return "Pulling in under the lamp";
		return this.crossed ? "Round the end and back to the lamp" : "Dark side! Throw the crossover to come back";
	}
}
