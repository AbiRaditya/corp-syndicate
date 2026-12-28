/**
 * The Double Cross: what decides each of its three calls. A race for a second
 * case, two car lifts that have to land together, and a swap that can go
 * three ways. Nothing here touches the world.
 */

import { UPSTAIRS } from "shared/jobs/crossLayout";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export const BROKER = "The broker";
export const NICO = "Nico";
export const VINCE = "Vince";

/** Where a case is, as far as the screen is concerned. "trunk" is their car, until it gives everything back. */
export type CaseAt = "free" | "us" | "them" | "ours" | "trunk" | "away";

// ── What the other crew needs ──────────────────────────────────────────────
/** They carry for a living. They don't fight for one. */
export const RIVAL_HEALTH = 60;
export const GRAB_SECONDS = 1.2;
export const RIVAL_LOAD_SECONDS = 2;
/** From the last case in the boot until the car moves. */
export const CAR_WAITS = 2.5;
export const CAR_SPEED = 14;
/** What it costs them to understand that something is gone. */
export const STUNNED_SECONDS = 1.6;

/** A few numbers that are kinder to a Boss who is alone. */
export interface Pace {
	/** He counts coins at the toll counter for this long, with the case beside him. */
	readonly paying: number;
	/** How long our case can lie about before somebody goes for it. */
	readonly grace: number;
	/** They follow you round the well and wait below the lift. */
	readonly follows: boolean;
}
export function paceFor(easy: boolean): Pace {
	return easy ? { paying: 12, grace: 9, follows: false } : { paying: 9, grace: 4, follows: true };
}
/** A case this close to the Boss is not lying about. */
export const WATCHED = 14;

// ── Trade places ───────────────────────────────────────────────────────────
/** Nico sets off when the Boss does something, or after this long. */
export const SETS_OFF_AFTER = 9;
export const LOOK_SECONDS = 2.5;

export interface PlacesPlan {
	/** Where along the rail he stops to wave. */
	readonly looksFrom: Spot;
	readonly wave: string;
}
const WAVES: ReadonlyArray<string> = [
	"Lovely evening! Nice case. Mine's nicer.",
	"See you on the way out! Mind the step.",
	"One each, eh? For now.",
];
export function planPlaces(rng: Rng): PlacesPlan {
	const z = [-52, -62, -72][rng.nextInteger(0, 2)];
	return { looksFrom: { x: 33, z }, wave: WAVES[rng.nextInteger(0, WAVES.size() - 1)] };
}

export interface PlacesView {
	readonly first: CaseAt;
	readonly second: CaseAt;
	/** Lying on the toll counter. */
	readonly atToll: boolean;
	/** Their car is at the arm and not going anywhere. */
	readonly stuck: boolean;
	readonly started: boolean;
}
export function placesTask({ first, second, atToll, stuck, started }: PlacesView): string {
	if (first === "ours" && second === "ours") return "Both cases are in. Drive off";
	if (first === "them") return "They have your case! Knock him down";
	if (second === "us") return "Get his case to your car";
	if (second === "ours")
		return first === "trunk" ? "Their car is stuck. Get your case" : "Now get your own case to the car";
	if (second === "trunk" || first === "trunk")
		return stuck ? "Their car is stuck. Get the case" : "To the toll arm. That car won't get far";
	if (!started) return "Take your case. Nico has the other one";
	if (stuck) return "It fell out of their car. Get the case";
	if (atToll) return "He put it on the toll counter. Take it!";
	if (first === "us") return "Load it, or take it along and cut Nico off";
	if (second === "free") return "His case is free. Go and get it";
	return "Take the lift and get to the toll before Nico";
}

// ── Going down ─────────────────────────────────────────────────────────────
/** How long you ride. */
export const RIDE_SECONDS = 9;
/** The second lift was called to the roof, and goes there first. */
export const CLIMB_SPEED = 2.2;
export const ROOF = 30;

export interface LiftPlan {
	/** Studs a second on the way down. */
	readonly drop: number;
}
const DROPS: ReadonlyArray<number> = [3, 3.6, 4.2];
export function planLifts(rng: Rng): LiftPlan {
	return { drop: DROPS[rng.nextInteger(0, DROPS.size() - 1)] };
}
/** This far apart still counts as together. */
export function toleranceFor(easy: boolean): number {
	return easy ? 1.6 : 1.1;
}

export type Landing = "together" | "early" | "late";

/** Two car lifts. Yours takes its time. The other one goes the way it was last told. */
export class TwoLifts {
	private startedAt: number | undefined;
	private since = 0;
	private from = UPSTAIRS;
	private goingUp = true;

	constructor(
		public readonly plan: LiftPlan,
		private readonly tolerance: number,
	) {}

	public start(now: number): void {
		this.startedAt ??= now;
		this.since = this.startedAt;
	}

	public isRunning(): boolean {
		return this.startedAt !== undefined;
	}

	public isGoingUp(): boolean {
		return this.goingUp;
	}

	/** When you reach the deck. */
	public myLanding(): number {
		return (this.startedAt ?? 0) + RIDE_SECONDS;
	}

	/** How high the other one is. */
	public height(now: number): number {
		if (this.startedAt === undefined) return UPSTAIRS;
		const gone = math.max(0, now - this.since);
		if (this.goingUp) return math.min(ROOF, this.from + CLIMB_SPEED * gone);
		return math.max(0, this.from - this.plan.drop * gone);
	}

	/** Turn it round here and now, and it lands with you. The light on the mast shows this. */
	public light(now: number): number {
		return math.clamp(this.plan.drop * (this.myLanding() - now), 0, ROOF);
	}

	private landsAt(): number | undefined {
		return this.goingUp ? undefined : this.since + this.from / this.plan.drop;
	}

	public canReverse(now: number): boolean {
		return this.startedAt !== undefined && now < this.myLanding() && this.height(now) > 0;
	}

	public reverse(now: number): boolean {
		if (!this.canReverse(now)) return false;
		this.turn(now);
		return true;
	}

	private turn(now: number): void {
		this.from = this.height(now);
		this.since = now;
		this.goingUp = !this.goingUp;
	}

	/** Nobody told it to come down, so once you are off it does that by itself. Returns true when it turns. */
	public settle(now: number): boolean {
		if (this.startedAt === undefined || !this.goingUp || now < this.myLanding()) return false;
		this.turn(now);
		return true;
	}

	/** Known as soon as it can be, and never changes after that. */
	public landing(now: number): Landing | undefined {
		const lands = this.landsAt();
		if (this.startedAt === undefined || lands === undefined || now < lands) return undefined;
		const gap = lands - this.myLanding();
		if (gap < -this.tolerance) return "early";
		if (gap > this.tolerance) return "late";
		return now >= this.myLanding() ? "together" : undefined;
	}
}

export interface DownView {
	/** Still to be rolled onto a lift. */
	readonly toLoad: number;
	readonly riding: boolean;
	readonly goingUp: boolean;
	readonly landed: Landing | undefined;
	/** Everything is upstairs and the Boss isn't. */
	readonly below: boolean;
	/** Neither lift has come down yet. */
	readonly before: boolean;
	readonly first: CaseAt;
	readonly second: CaseAt;
	readonly stuck: boolean;
}
export function downTask(view: DownView): string {
	const { toLoad, riding, goingUp, landed, below, before, first, second, stuck } = view;
	if (before) {
		if (below) return "Step on the lift. The cases are upstairs";
		if (toLoad === 2) return "Roll each case onto its own lift";
		if (toLoad === 1) return "Roll the other case onto the other lift";
		return "Step on your lift and ride it down";
	}
	if (riding) return goingUp ? "Reverse it when it meets the light" : "Keep it level with the light";
	if (landed === undefined) return "Here comes the second lift";
	if (first === "ours" && second === "ours") return "Both cases are in. Drive off";
	if (first === "us" || second === "us") return "Get it to your car";
	if (first === "them" || second === "them") return "He has a case! Knock him down";
	if (stuck && (first === "free" || second === "free") && landed !== "together")
		return "Their car is stuck. Get the case";
	if (first === "trunk" || second === "trunk") return "To the toll arm. That car won't get far";
	if (landed === "together") return "Both on your deck. Load them";
	return second === "ours" ? "Now load the other case" : "It rolled off at the back. Over the ramp!";
}

// ── Counteroffer ───────────────────────────────────────────────────────────
export const COUNT_SECONDS = 6;
/** He lays yours down this long after his is on the mark. */
export const LAYS_DOWN = 0.8;

export type DealPhase = "open" | "laid" | "swapped" | "told" | "off";

/** What Nico thinks is going on. */
export class Deal {
	public phase: DealPhase = "open";
	private countedAt = math.huge;

	/** Both cases are on the ground between you. He counts, and nobody touches anything. */
	public lay(now: number): boolean {
		if (this.phase !== "open") return false;
		this.phase = "laid";
		this.countedAt = now + COUNT_SECONDS;
		return true;
	}

	public isCounted(now: number): boolean {
		return this.phase === "laid" && now >= this.countedAt;
	}

	/** Everyone has what they came for. */
	public swap(now: number): boolean {
		if (!this.isCounted(now)) return false;
		this.phase = "swapped";
		return true;
	}

	/** His case is somewhere else, and he runs for it. */
	public tell(): boolean {
		if (this.phase !== "open") return false;
		this.phase = "told";
		return true;
	}

	/** Somebody grabbed or hit somebody. Returns true the first time. */
	public breakOff(): boolean {
		if (this.phase === "off" || this.phase === "swapped") return false;
		this.phase = "off";
		return true;
	}

	/** Ours is there for the taking. */
	public isOursFree(): boolean {
		return this.phase !== "laid";
	}
}

export interface CounterView {
	readonly phase: DealPhase;
	readonly mine: CaseAt;
	readonly his: CaseAt;
	/** One pair of hands has both. */
	readonly both: CaseAt | undefined;
	/** His case has gone down the chute. */
	readonly sent: boolean;
	readonly atMark: boolean;
	readonly stuck: boolean;
}
export function counterTask({ phase, mine, his, both, sent, atMark, stuck }: CounterView): string {
	if (both === "ours" || mine === "ours") return "Your case is in. Drive off";
	if (both === "us") return "Both cases! Run for the car";
	if (mine === "us") return "Get your own case to your car";
	if (both === "them" || (mine === "them" && phase === "off")) return "Knock him down before he gets away";
	if (both === "trunk" || mine === "trunk") return "To the toll arm. That car won't get far";
	if (stuck) return "Their car is stuck. Get your case";
	if (both === "free") return "Pick them both up again";
	if (phase === "laid") return "Wait while he counts, or grab both";
	if (phase === "told" || phase === "swapped") return "He's busy. Take your own case";
	if (phase === "off") return "Your case is free. Go and get it";
	if (sent) return "Go and tell Nico where his case is";
	if (his === "us") return atMark ? "Put it down on the teal mark" : "Take it to the ramp, or use the chute";
	return "Take Nico's case. He has yours";
}
