/**
 * Last Fare, "Radio dispatch": which cab is nearer, what the traffic does once
 * one of them is sent, and how the last address gets on the air. Sending the
 * wrong cab changes where the fare gets out, and never stops the job.
 */

import {
	addressesOf,
	behindFare,
	Cab,
	CAB_OF,
	fareRoute,
	greyRoute,
	Parked,
	toGate,
	tooLate,
} from "shared/jobs/radioLayout";
import { STOP_IDS, StopId } from "shared/jobs/fareLayout";
import { studsOf } from "shared/jobs/roads";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export interface RadioPlan {
	/** The gate where Bell Street means to pick up our fare. */
	readonly gate: StopId;
	readonly parked: Record<Cab, Parked>;
	/** Which of the three doors he uses, wherever he gets out. */
	readonly door: number;
}

/** What a driver calls a block. */
const BLOCK = 25;
export function blocksAway({ gate, parked }: RadioPlan, cab: Cab): number {
	return math.max(1, math.ceil(studsOf(toGate(parked[cab], gate)) / BLOCK));
}
export function nearerCab(plan: RadioPlan): Cab {
	return blocksAway(plan, 1) < blocksAway(plan, 2) ? 1 : 2;
}

const EVERY: ReadonlyArray<Pick<RadioPlan, "gate" | "parked">> = STOP_IDS.reduce((all, gate) => {
	for (const second of ["corner", "down"] as ReadonlyArray<Parked>)
		all.push({ gate, parked: { 1: "end", 2: second } });
	return all;
}, new Array<Pick<RadioPlan, "gate" | "parked">>());

export function planRadio(rng: Rng): RadioPlan {
	const wanted: Cab = rng.nextInteger(0, 1) === 0 ? 1 : 2;
	const fitting = EVERY.filter((each) => nearerCab({ ...each, door: 0 }) === wanted);
	return { ...fitting[rng.nextInteger(0, fitting.size() - 1)], door: rng.nextInteger(0, 2) };
}

// ── The traffic ────────────────────────────────────────────────────────────
export const CAB_ARRIVES = 3.2;
const GREY_BLOCKED = 4.4;
const GREY_FIRST = 2.6;
const CAB_TOO_LATE = 5;
/** From sending a cab until the black car stops in a yard: enough to cross the roof twice. */
export const FARE_ARRIVES = 9;
export const FOLLOWER_ARRIVES = 10;
export const GETS_OUT = 0.8;
/** A quiet walk to the door, or a quick one when nobody stood in his way. */
export const WALKS = 4.5;
export const HURRIES = 7;
export const AT_DOOR_SECONDS = 1.2;

export interface Trip {
	readonly route: ReadonlyArray<Spot>;
	readonly seconds: number;
}
/** Everyone's way once this cab was sent to the gate. */
export function tripsFor(
	plan: RadioPlan,
	sent: Cab,
): { readonly sent: Trip; readonly other: Trip; readonly grey: Trip; readonly fare: Trip; readonly yard: StopId } {
	const right = sent === nearerCab(plan);
	const yard = yardFor(plan, sent);
	const other: Cab = sent === 1 ? 2 : 1;
	const from = plan.parked[sent];
	return {
		sent: right
			? { route: toGate(from, plan.gate), seconds: CAB_ARRIVES }
			: { route: tooLate(from, plan.gate), seconds: CAB_TOO_LATE },
		other: { route: behindFare(plan.parked[other], yard), seconds: FOLLOWER_ARRIVES },
		grey: { route: greyRoute(plan.gate), seconds: right ? GREY_BLOCKED : GREY_FIRST },
		fare: { route: fareRoute(yard), seconds: FARE_ARRIVES },
		yard,
	};
}
/** A blocked gate sends him on to the other yard. */
export function yardFor({ gate, parked, door }: RadioPlan, sent: Cab): StopId {
	const right = sent === nearerCab({ gate, parked, door });
	if (!right) return gate;
	return gate === "clock" ? "fish" : "clock";
}

/** "send": pick a cab. "driving": all of them move. "dropping": he gets out. "call": say where he went. */
export type RadioPhase = "send" | "driving" | "dropping" | "call" | "done";

export class RadioGame {
	public phase: RadioPhase = "send";
	public sent: Cab | undefined;
	/** Somebody was at the right window while he walked to his door. */
	public seen = false;
	public asked = false;
	public readonly tried = new Set<string>();

	constructor(public readonly plan: RadioPlan) {}

	public yard(): StopId | undefined {
		return this.sent !== undefined ? yardFor(this.plan, this.sent) : undefined;
	}

	/** The window with a view of him. */
	public view(): Cab | undefined {
		const yard = this.yard();
		return yard !== undefined ? CAB_OF[yard] : undefined;
	}

	public send(cab: Cab): boolean {
		if (this.phase !== "send") return false;
		this.phase = "driving";
		this.sent = cab;
		return true;
	}

	public stopInYard(): void {
		if (this.phase === "driving") this.phase = "dropping";
	}

	public goIn(): void {
		if (this.phase === "dropping") this.phase = "call";
	}

	public canAsk(): boolean {
		return this.phase === "call" && !this.seen && !this.asked;
	}

	public ask(): boolean {
		if (!this.canAsk()) return false;
		this.asked = true;
		return true;
	}

	public call(name: string): "right" | "wrong" | undefined {
		const yard = this.yard();
		if (this.phase !== "call" || yard === undefined || this.tried.has(name)) return undefined;
		if (addressesOf(yard)[this.plan.door].name !== name) {
			this.tried.add(name);
			return "wrong";
		}
		this.phase = "done";
		return "right";
	}
}

// ── What is said ───────────────────────────────────────────────────────────
export const GATE_NAMES: Record<StopId, string> = { clock: "clock gate", fish: "fish gate" };
export const YARD_NAMES: Record<StopId, string> = { clock: "clock yard", fish: "fish yard" };
export const WINDOW_NAMES: Record<Cab, string> = { 1: "left", 2: "right" };

export function openingLine({ gate }: RadioPlan): string {
	return `My fare's in the black car. The grey one wants him at the ${GATE_NAMES[gate]}. Block it with whichever cab is nearer!`;
}
function distanceOf(plan: RadioPlan, cab: Cab): string {
	const blocks = blocksAway(plan, cab);
	return blocks === 1 ? "1 block" : `${blocks} blocks`;
}
export function reportLine(plan: RadioPlan, cab: Cab): string {
	return `I'm ${distanceOf(plan, cab)} from the ${GATE_NAMES[plan.gate]}.`;
}
/** The same thing on the sign over his window. */
export function reportSign(plan: RadioPlan, cab: Cab): string {
	return `CAB ${cab}: ${distanceOf(plan, cab).upper()}`;
}
export function sendLabel({ gate }: RadioPlan, cab: Cab): string {
	return `Send cab ${cab} to block the ${GATE_NAMES[gate]}`;
}
export function callLabel(name: string): string {
	return `Call out: ${name}`;
}

export function taskFor(play: RadioGame, at: Cab | undefined): string {
	const { phase, plan, seen, asked } = play;
	if (phase === "send") {
		return `Which cab is nearer to the ${GATE_NAMES[plan.gate]}? Send it`;
	}
	const [yard, view] = [play.yard()!, play.view()!];
	const there = at === view;
	if (phase === "driving") {
		return there ? "Good view. Watch who gets out" : `He's going to the ${YARD_NAMES[yard]}. Watch from there`;
	}
	if (phase === "dropping") {
		return there ? "Watch which door he takes" : `He's getting out! Go to the ${WINDOW_NAMES[view]} window`;
	}
	if (phase === "done") return "That's the address. Sign off";
	if (!there) return `Go to the ${WINDOW_NAMES[view]} window and call it out`;
	if (seen) return "Walk along to that door and call it out";
	return asked ? `Call out the ${addressesOf(yard)[plan.door].paint} sign` : "Ask the driver what he saw";
}
