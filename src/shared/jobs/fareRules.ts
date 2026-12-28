/** Last Fare, "Beat the meter": what Mrs. Vega says, where she is really going, and how long everybody has. */

import { distance } from "shared/carry/carryRules";
import { cabRoute, Door, doorsOf, LEDGE_HEIGHT, STOP_IDS, StopId, watchAreas, within } from "shared/jobs/fareLayout";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export interface Clue {
	/** Over the radio, before she leaves. */
	readonly says: string;
	/** The same thing at the top of the screen during the race, so nobody has to remember it. */
	readonly task: string;
}

/** Each one fits a single landmark, and both landmarks are on boards beside the lane. */
export const CLUES: Record<StopId, ReadonlyArray<Clue>> = {
	clock: [
		{ says: "I'm going where it's always ten past six.", task: "Get to where it's always ten past six" },
		{
			says: "They want the corner that's only right twice a day.",
			task: "Get to the corner that's right twice a day",
		},
		{
			says: "It's where two hands gave up work and nobody fixed them.",
			task: "Get to where two hands gave up work",
		},
		{
			says: "Big face, no eyes. It's been early evening there for years.",
			task: "Get to the big face with no eyes",
		},
	],
	fish: [
		{ says: "I'm going where the catch glows all night.", task: "Get to where the catch glows all night" },
		{
			says: "They want the corner where something swims and there's no water.",
			task: "Get to where it swims without water",
		},
		{ says: "It has fins, a tail and a power cord. You'll know it.", task: "Get to the fins with a power cord" },
		{
			says: "I'm stopping under something with fins that never saw the sea.",
			task: "Get to the fins that never saw the sea",
		},
	],
};
export const STOP_NAMES: Record<StopId, string> = { clock: "clock yard", fish: "fish yard" };
export const SIDE_NAMES: Record<StopId, string> = { clock: "left", fish: "right" };
/** What a recruit says who was sent to look. */
export const SCOUT_LINES: Record<StopId, string> = {
	clock: "I'm at the big clock. It's stopped at ten past six.",
	fish: "I'm under a neon fish. It buzzes, but it's lit.",
};

export interface FarePlan {
	readonly stop: StopId;
	readonly clue: Clue;
	/** Which of the stop's three doorways they use. */
	readonly door: number;
}

export function planFare(rng: Rng): FarePlan {
	const stop = STOP_IDS[rng.nextInteger(0, STOP_IDS.size() - 1)];
	const clues = CLUES[stop];
	const clue = clues[rng.nextInteger(0, clues.size() - 1)];
	return { stop, clue, door: rng.nextInteger(0, doorsOf(stop).size() - 1) };
}

export function otherStop(stop: StopId): StopId {
	return stop === "clock" ? "fish" : "clock";
}

// ── The race ───────────────────────────────────────────────────────────────
/** She waits this long for you to work it out, and leaves at once when you set off. */
export const WAITS_SECONDS = 9;
/** Setting off means being this far from the start. */
export const SET_OFF = 9;
/** From the stand to either stop. Traffic decides her speed, so neither stop is the lucky one. */
export const DRIVE_SECONDS = 14;
/** From the cab stopping to the envelope changing hands. Anyone there by then has seen it. */
export const HANDOFF_SECONDS = 4.5;
/** The two of them stand there a moment longer before they go in. */
export const GOING_IN_SECONDS = 1.5;
export const GETTING_OUT_SECONDS = 1;
export const COLLECTOR_PACE = 12;

export function cabSpeed(stop: StopId): number {
	return lengthOf(cabRoute(stop).map(({ x, z }) => new Vector3(x, 0, z))) / DRIVE_SECONDS;
}

// ── What the Boss is told ──────────────────────────────────────────────────
/** A sign seen in glass reads backwards. */
export function inTheGlass(door: Door): string {
	return door.name.reverse();
}

const MARK_REACH = 7;

/** The door someone could mark from here: the one beside them, or the one they are opposite on the ledge. */
export function doorToMark(stop: StopId, here: Spot, feet: number, tried: ReadonlySet<string>): Door | undefined {
	const above = feet > LEDGE_HEIGHT / 2;
	if (above && !within(watchAreas(stop).ledge, here)) return undefined;
	let best: Door | undefined;
	let closest = above ? math.huge : MARK_REACH;
	for (const door of doorsOf(stop)) {
		if (tried.has(door.name)) continue;
		const { beside } = door;
		const gap = above ? math.abs(here.z - beside.z) : distance(here, beside);
		if (gap > closest) continue;
		best = door;
		closest = gap;
	}
	return best;
}

/** Compared by name, because every look at a yard makes a new list of its doors. */
export function isHisDoor({ stop, door }: FarePlan, marked: Door): boolean {
	return doorsOf(stop)[door].name === marked.name;
}

export interface FareState {
	readonly phase: "waiting" | "driving" | "handoff" | "parked" | "done";
	readonly plan: FarePlan;
	/** Been to the wrong stop, so there is only one left. */
	readonly ruledOut: boolean;
	/** Where they are now lets them see the handoff. */
	readonly watching: boolean;
	/** They or a recruit saw it. */
	readonly seen: boolean;
	/** They have read the rear window. */
	readonly looked: boolean;
}

export function taskFor({ phase, plan, ruledOut, watching, seen, looked }: FareState): string {
	const { stop, clue } = plan;
	if (phase === "waiting") return "Clock or fish? Work out where she's going";
	if (phase === "driving") {
		if (watching) return "You beat her. Watch the curb";
		return ruledOut ? `Get to the ${STOP_NAMES[stop]}` : clue.task;
	}
	if (phase === "handoff") return watching ? "Watch which door he takes" : `She's at the ${STOP_NAMES[stop]}. Hurry`;
	if (phase === "done") return "Get in the cab at the curb";
	if (seen) return "Mark the door he went in by";
	return looked ? "Find that sign and mark the door" : "Look in the cab's rear window";
}
