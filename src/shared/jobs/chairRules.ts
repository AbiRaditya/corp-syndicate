/** Where the bookkeeper hides, when he dares to come out, and who is watching. */

import { DeckId, DECKS, LEVELS, middleOfDeck, Ramp, RAMPS } from "shared/jobs/chairLayout";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export const LANDMARKS = ["CLOCK", "ANCHOR", "ROSE"] as const;
export type Landmark = (typeof LANDMARKS)[number];

function shuffled<T extends defined>(list: ReadonlyArray<T>, rng: Rng): Array<T> {
	const out = [...list];
	for (let i = out.size() - 1; i > 0; i--) {
		const j = rng.nextInteger(0, i);
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

// ── Rolling pickup ─────────────────────────────────────────────────────────
export interface PickupPlan {
	readonly deck: DeckId;
	/** How many lamps burn over each curb: one, two and three, in some order. */
	readonly lamps: ReadonlyArray<number>;
	readonly signs: ReadonlyArray<Landmark>;
}
export function planPickup(rng: Rng): PickupPlan {
	return {
		deck: DECKS[rng.nextInteger(0, 2)],
		lamps: shuffled([1, 2, 3], rng),
		signs: shuffled(LANDMARKS, rng),
	};
}

/** Slow enough to open a door and step in. */
export const HOP_SPEED = 21;
export const HOP_REACH = 10;
/** He gets cold feet when nobody comes. */
export const DARES_FOR = 11;
export const DUCKS_FOR = 1.5;

export type PickupPhase = "hiding" | "at curb" | "aboard";

export class Pickup {
	public phase: PickupPhase = "hiding";
	/** Wrong decks he has been called on. */
	public readonly wrong = new Set<DeckId>();
	private changesAt = 0;

	constructor(public readonly plan: PickupPlan) {}

	/** On the pager in the car. It says more after a wrong deck. */
	public pager(): string {
		const { deck, lamps, signs } = this.plan;
		const count = lamps[deck];
		const clue = `${count} ${count === 1 ? "LAMP" : "LAMPS"} OVER THE CURB`;
		return this.wrong.size() > 0 ? `${clue}, BY THE ${signs[deck]}` : clue;
	}

	/** Flash the headlights here. */
	public flash(deck: DeckId, now: number): "comes" | "wrong deck" | "not yet" {
		if (this.phase !== "hiding" || now < this.changesAt) return "not yet";
		if (deck !== this.plan.deck) {
			this.wrong.add(deck);
			return "wrong deck";
		}
		this.phase = "at curb";
		this.changesAt = now + DARES_FOR;
		return "comes";
	}

	/** A car goes by the curb this near and this fast. */
	public pass(far: number, speed: number, now: number): "in" | "too fast" | "cold feet" | undefined {
		if (this.phase !== "at curb") return undefined;
		if (far <= HOP_REACH) {
			if (math.abs(speed) <= HOP_SPEED) {
				this.phase = "aboard";
				return "in";
			}
			this.duck(now);
			return "too fast";
		}
		if (now < this.changesAt) return undefined;
		this.duck(now);
		return "cold feet";
	}

	private duck(now: number): void {
		this.phase = "hiding";
		this.changesAt = now + DUCKS_FOR;
	}
}

// ── Body double ────────────────────────────────────────────────────────────
export interface DoublePlan {
	readonly deck: DeckId;
	/** The way out that stays open if they catch on. */
	readonly open: Ramp;
}
export function planDouble(rng: Rng): DoublePlan {
	return { deck: DECKS[rng.nextInteger(0, 2)], open: RAMPS[rng.nextInteger(0, 1)] };
}
export const TWIN_SPEED = 20;
export const WATCH_REACH = 34;
/** The empty car rolls down the east side, past the watchers, and stops in the far west corner. */
export function twinRoute(from: Spot, deck: DeckId): ReadonlyArray<Spot> {
	const z = middleOfDeck(deck);
	const last = deck === 2 ? middleOfDeck(1) : middleOfDeck(2);
	return [from, { x: 68, z: from.z }, { x: 68, z }, { x: -68, z }, { x: -68, z: last }, { x: -52, z: last }];
}
/** Where their car stands, across from the curb. */
export function watchersAt(deck: DeckId): Spot {
	return { x: -10, z: middleOfDeck(deck) - 12 };
}

// ── The lift ───────────────────────────────────────────────────────────────
export interface LiftPlan {
	/** The level where the cab waits. 0 is the street. */
	readonly cab: number;
	/** Seconds the patrol is already on its round. */
	readonly head: number;
}
export function planLift(rng: Rng): LiftPlan {
	return { cab: rng.nextInteger(0, 1), head: rng.nextInteger(0, 9) };
}
export const RIDE_SECONDS = 1.3;
/** How long the patrol stays on each level of its round. */
export const PATROL_SECONDS = 2.6;
const ROUND: ReadonlyArray<number> = [1, 2, 3, 2];

export function patrolLevel({ head }: LiftPlan, seconds: number): number {
	return ROUND[math.floor((seconds + head) / PATROL_SECONDS) % ROUND.size()];
}

export type LiftPhase = "waiting" | "moving" | "held" | "done";

export class Lift {
	public phase: LiftPhase = "waiting";
	public level = LEVELS - 1;
	/** Levels where the doors opened on nobody. */
	public readonly tried = new Set<number>();
	private going = 0;
	private since = 0;

	constructor(public readonly plan: LiftPlan) {}

	public canGo(by: -1 | 1): boolean {
		const to = this.level + by;
		return this.phase === "waiting" && to >= 0 && to < LEVELS;
	}

	public go(by: -1 | 1, now: number): boolean {
		if (!this.canGo(by)) return false;
		this.going = by;
		this.since = now;
		this.phase = "moving";
		return true;
	}

	/** Where the cabin hangs, in levels. */
	public height(now: number): number {
		if (this.phase !== "moving") return this.level;
		return this.level + this.going * math.min(1, (now - this.since) / RIDE_SECONDS);
	}

	/** Says when something happened: it got there, or it ran into the patrol. */
	public step(now: number): "there" | "caught" | "again" | undefined {
		if (this.phase === "moving" && now - this.since >= RIDE_SECONDS) {
			this.level += this.going;
			this.phase = "waiting";
			if (patrolLevel(this.plan, now) !== this.level) return "there";
			this.phase = "held";
			this.since = now;
			return "caught";
		}
		// They look, they see a man with a hat, and send him back up.
		if (this.phase === "held" && now - this.since >= 2.4) {
			this.level = LEVELS - 1;
			this.phase = "waiting";
			return "again";
		}
		// Standing still where they come by is no better.
		if (this.phase === "waiting" && patrolLevel(this.plan, now) === this.level) {
			this.phase = "held";
			this.since = now;
			return "caught";
		}
		return undefined;
	}

	public open(): "in the cab" | "nobody" | undefined {
		if (this.phase !== "waiting") return undefined;
		if (this.level !== this.plan.cab) {
			this.tried.add(this.level);
			return "nobody";
		}
		this.phase = "done";
		return "in the cab";
	}
}
