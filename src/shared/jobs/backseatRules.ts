/**
 * Last Fare, "Backseat Boss": what Mrs. Vega remembers at each fork, when the
 * bus hides a turn, and what it means to still have somebody behind you. Each
 * mistake makes the ride longer, and every way ends in the right yard.
 */

import { BUS_LENGTH, doorsIn, Turn, TURNS } from "shared/jobs/backseatLayout";
import { Rng } from "shared/rng";

interface Landmark {
	/** In lights over one side of a fork. */
	readonly sign: string;
	readonly says: string;
	/** The same thing at the top of the screen. */
	readonly short: string;
}
type Pair = readonly [Landmark, Landmark];
export const FIRST_PAIRS: ReadonlyArray<Pair> = [
	[
		{ sign: "BAKERY", says: "They told me to turn where it smells of bread.", short: "where it smells of bread" },
		{
			sign: "LAUNDRY",
			says: "They told me to turn where the steam comes out.",
			short: "where the steam comes out",
		},
	],
	[
		{ sign: "FLORIST", says: "One of them sneezed at the roses, and we turned.", short: "where the roses are" },
		{
			sign: "SHOES",
			says: "We turned where you'd go with a hole in your sole.",
			short: "a cure for a hole in your sole",
		},
	],
];
export const LAST_PAIRS: ReadonlyArray<Pair> = [
	[
		{
			sign: "PIANOS",
			says: "They got out where somebody was always practicing.",
			short: "where somebody practices",
		},
		{
			sign: "ICE HOUSE",
			says: "They got out where I needed my winter coat.",
			short: "where you need a winter coat",
		},
	],
	[
		{
			sign: "THEATER",
			says: "They got out by the people waiting for the curtain.",
			short: "waiting for the curtain",
		},
		{ sign: "BARBER", says: "They got out by the striped pole.", short: "by the striped pole" },
	],
];

export interface BackseatPlan {
	/** Which pair of signs hangs over a fork, and whether they swapped sides. */
	readonly first: { readonly pair: number; readonly swapped: boolean; readonly turn: Turn };
	readonly last: { readonly pair: number; readonly swapped: boolean; readonly turn: Turn };
	readonly door: number;
}

export function planBackseat(rng: Rng): BackseatPlan {
	const setUp = (count: number) => ({
		pair: rng.nextInteger(0, count - 1),
		swapped: rng.nextInteger(0, 1) === 1,
		turn: TURNS[rng.nextInteger(0, 1)],
	});
	return { first: setUp(FIRST_PAIRS.size()), last: setUp(LAST_PAIRS.size()), door: rng.nextInteger(0, 2) };
}

export type Fork = "first" | "last";
/** What hangs over this side of a fork. */
export function landmarkAt(plan: BackseatPlan, fork: Fork, turn: Turn): Landmark {
	const { pair, swapped } = plan[fork];
	const signs = (fork === "first" ? FIRST_PAIRS : LAST_PAIRS)[pair];
	return signs[(turn === "left") !== swapped ? 0 : 1];
}
export function memoryAt(plan: BackseatPlan, fork: Fork): Landmark {
	return landmarkAt(plan, fork, plan[fork].turn);
}

/** She keeps offering both, slowly enough to answer with one thumb. */
export const OFFER_SECONDS = 2.4;
export function offered(since: number): Turn {
	return math.floor(math.max(0, since) / OFFER_SECONDS) % 2 === 0 ? "left" : "right";
}

// ── The bus ────────────────────────────────────────────────────────────────
export const BUS_SPEED = 16;
/** Where the back of the bus has to be before anyone can turn behind it. */
const CLEAR_AT = 26;
/** Where the middle of the next bus is held up while somebody turns in front of it. */
export const BUS_WAITS = 57;
/** How long the bus hides the turn, and how close the tail is. Going wrong at the first fork lets it catch up. */
export const HIDDEN_SECONDS = { ahead: 2.8, caught: 1.9 };
export const TAIL_GAP = { ahead: 24, caught: 20 };

/** "coming": the turn is open, and the tail can see it. "crossing": the bus is in the way. "hiding": go! */
export type BusView = "coming" | "crossing" | "hiding";
export function busView(busAt: number, caught: boolean): BusView {
	const back = busAt + BUS_LENGTH / 2;
	const seconds = caught ? HIDDEN_SECONDS.caught : HIDDEN_SECONDS.ahead;
	if (back <= CLEAR_AT) return back > CLEAR_AT - BUS_SPEED * seconds ? "hiding" : "coming";
	return busAt < BUS_WAITS ? "crossing" : "coming";
}
/** One bus after another. The one that matters is the one at the corner. */
export function viewOf(buses: ReadonlyArray<number>, caught: boolean): BusView {
	const views = buses.map((each) => busView(each, caught));
	return views.find((each) => each !== "coming") ?? "coming";
}
export const BUSES = 2;

// ── The ride ───────────────────────────────────────────────────────────────
export type BackseatPhase = "first" | "to bus" | "bus" | "to last" | "last" | "to yard" | "mark" | "done";

export class BackseatGame {
	public phase: BackseatPhase = "first";
	/** The wrong street at the first fork: slow going, and the tail catches up. */
	public caught = false;
	/** It is still behind us. */
	public tailed = true;
	/** The cab came round through the other yard. */
	public round = false;
	/** You are there in time to see him go in. Otherwise he left something on the step. */
	public inTime = false;
	public readonly tried = new Set<string>();

	constructor(public readonly plan: BackseatPlan) {}

	public turnFirst(turn: Turn): boolean {
		if (this.phase !== "first") return false;
		this.caught = turn !== this.plan.first.turn;
		this.phase = "to bus";
		return true;
	}

	/** Nobody drives through a bus. */
	public turnAtBus(view: BusView): boolean {
		if (this.phase !== "bus" || view === "crossing") return false;
		this.tailed = view !== "hiding";
		this.phase = "to last";
		return true;
	}

	/** With nobody behind you, go straight there. With a tail, lead it into the other yard first. */
	public turnLast(turn: Turn): boolean {
		if (this.phase !== "last") return false;
		this.round = turn !== this.plan.last.turn;
		this.inTime = this.round === this.tailed;
		this.phase = "to yard";
		return true;
	}

	public arrive(): void {
		if (this.phase === "to bus") this.phase = "bus";
		else if (this.phase === "to last") this.phase = "last";
		else if (this.phase === "to yard") this.phase = "mark";
	}

	public mark(name: string): "right" | "wrong" | undefined {
		if (this.phase !== "mark" || this.tried.has(name)) return undefined;
		if (doorsIn(this.plan.last.turn)[this.plan.door].name !== name) {
			this.tried.add(name);
			return "wrong";
		}
		this.phase = "done";
		return "right";
	}
}

// ── How long things take ───────────────────────────────────────────────────
export const ROLL_SPEED = 4;
export const TO_BUS_SECONDS = { ahead: 7.5, caught: 11 };
export const TO_LAST_SECONDS = 3.4;
export const TO_YARD_SPEED = 19;
export const COLLECTOR_WALKS = 7;

// ── What is said ───────────────────────────────────────────────────────────
export function turnLabel(turn: Turn): string {
	return turn === "left" ? "Left here!" : "Right here!";
}
export function busLabel(view: BusView): string {
	return view === "hiding" ? "Now! Turn behind the bus" : "Turn now, with the tail watching";
}
export function markLabel(name: string): string {
	return `Mark the ${name} door`;
}
export function lastForkLine(plan: BackseatPlan, tailed: boolean): string {
	const { says } = memoryAt(plan, "last");
	return tailed ? `${says} But he's still behind us. Lead him down the other side and I'll lose him there!` : says;
}

export function taskFor({ phase, plan, tailed, inTime }: BackseatGame, view: BusView): string {
	if (phase === "first") return `Which side? ${memoryAt(plan, "first").short}`;
	if (phase === "to bus") return "You've got a tail. Hold on";
	if (phase === "bus") {
		if (view === "hiding") return "Now! Turn behind the bus";
		return view === "crossing" ? "Here's the bus. Wait for its back end" : "Wait for the bus, then turn behind it";
	}
	if (phase === "to last") return tailed ? "He's still behind you" : "You lost him!";
	if (phase === "last") {
		const { short } = memoryAt(plan, "last");
		return tailed ? `Not this way: ${short}` : `Which side? ${short}`;
	}
	if (phase === "to yard") return tailed ? "Is he following?" : "Watch the doors in the yard";
	if (phase === "done") return "Get back in the cab";
	return inTime ? "Mark the door he goes in by" : "He dropped his hat at the door. Mark it";
}
