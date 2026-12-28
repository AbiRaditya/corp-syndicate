/**
 * A Familiar Voice, "On the air": call a crooked dispatcher from a cab, name a
 * place his fare never asked for, and let him talk. Most of what he says is on
 * the booking card. Stop him the moment he says something that isn't.
 */

import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

/** The cab to call from, and so the lie to tell. */
export type Call = "west" | "east";
export const CALL_IDS: ReadonlyArray<Call> = ["west", "east"];

export type Fact = "time" | "people" | "pay";
export const FACTS: ReadonlyArray<Fact> = ["time", "people", "pay"];

export interface Destination {
	readonly place: string;
	readonly car: string;
	/** What the Boss says into the radio. */
	readonly lie: string;
	/** Seconds he spends on each remark. */
	readonly pace: number;
	/** How he is, in two words, on the sign over the cab. */
	readonly mood: string;
	/** Things only the man who took the booking could know. */
	readonly slips: ReadonlyArray<string>;
}
export const DESTINATIONS: Record<Call, Destination> = {
	west: {
		place: "PIER NINE",
		car: "nine",
		lie: "Car nine here. My fare wants Pier Nine.",
		pace: 4,
		mood: "FAST TALKER",
		slips: [
			"Not the pier! The man with the green umbrella hates boats.",
			"The pier? He left his brown suitcase at the station, not there!",
			"No pier! He asked for the side street behind the bakery.",
		],
	},
	east: {
		place: "FOUNDRY GATE",
		car: "twelve",
		lie: "Car twelve here. My fare wants Foundry Gate.",
		pace: 5.5,
		mood: "SLOW TALKER",
		slips: [
			"Not the foundry! He was carrying a birthday cake, twelve.",
			"The foundry? With that bad knee of his? Never!",
			"No foundry! He said his sister would be waiting with the key.",
		],
	},
};

const TIMES: ReadonlyArray<string> = ["6:10", "7:45", "9:20"];
const PEOPLE: ReadonlyArray<string> = ["ONE MAN", "TWO MEN", "A COUPLE"];
const PAY: ReadonlyArray<string> = ["CASH", "ON ACCOUNT", "PAID AHEAD"];

export type Card = Record<Fact, string>;

export interface Remark {
	readonly says: string;
	/** The line of the card it repeats. Missing when he gives himself away. */
	readonly fact?: Fact;
}

/** Rounds are written ahead. After the last he starts over. */
const ROUNDS = 4;
export interface AirPlan {
	readonly card: Card;
	/** What he says after each lie, round by round. */
	readonly talk: Record<Call, ReadonlyArray<ReadonlyArray<Remark>>>;
}

function repeats(card: Card, fact: Fact, again: boolean): string {
	const value = card[fact].lower();
	if (fact === "time")
		return again ? `Read your card! ${value}, it says.` : `You picked up at ${value}. Same as your card.`;
	if (fact === "people")
		return again ? `It was ${value}. Can't you count?` : `It's ${value} in the back. It's on your card.`;
	return again
		? `The fare is ${value}. How often do I have to say it?`
		: `And the fare is ${value}, like it says there.`;
}

function planTalk(rng: Rng, card: Card, { slips }: Destination): ReadonlyArray<ReadonlyArray<Remark>> {
	const out = new Array<ReadonlyArray<Remark>>();
	const firstSlip = rng.nextInteger(0, slips.size() - 1);
	for (let round = 0; round < ROUNDS; round++) {
		const left = [...FACTS];
		const remarks = new Array<Remark>();
		const count = FACTS.size();
		for (let i = 0; i < count; i++) {
			const fact = left.remove(rng.nextInteger(0, left.size() - 1))!;
			remarks.push({ says: repeats(card, fact, round % 2 === 1), fact });
		}
		// Never the first thing he says, so there is always something to compare it with.
		const at = rng.nextInteger(1, count);
		remarks.insert(at, { says: slips[(firstSlip + round) % slips.size()] });
		out.push(remarks);
	}
	return out;
}

export function planAir(rng: Rng): AirPlan {
	const pick = (from: ReadonlyArray<string>) => from[rng.nextInteger(0, from.size() - 1)];
	const card: Card = { time: pick(TIMES), people: pick(PEOPLE), pay: pick(PAY) };
	return {
		card,
		talk: { west: planTalk(rng, card, DESTINATIONS.west), east: planTalk(rng, card, DESTINATIONS.east) },
	};
}

/** Wrong guesses he puts up with before he hangs up. */
export const PATIENCE = 3;
/** Pressing a moment late, as the next remark begins, still counts. */
export const GRACE_SECONDS = 0.8;
/** The line of the card lights up this long after he starts on it, so reading along is quicker than waiting. */
export const LIGHT_SECONDS = 1.3;

export type Interrupted = "caught" | "wrong" | "hung up";

export class AirCall {
	public on: Call | undefined;
	public patience = PATIENCE;
	public caught: string | undefined;
	/** The cab he will not take another call from, until somebody has used the other. */
	public busy: Call | undefined;
	private readonly heard: Record<Call, number> = { west: 0, east: 0 };
	private since = 0;
	/** Remarks he has finished on this call. */
	private finished = 0;

	constructor(public readonly plan: AirPlan) {}

	public canCall(call: Call): boolean {
		return this.caught === undefined && this.on !== call && this.busy !== call;
	}

	/** Pick up. He starts talking at this moment. */
	public call(call: Call, now: number): boolean {
		if (!this.canCall(call)) return false;
		this.on = call;
		this.busy = undefined;
		this.patience = PATIENCE;
		this.since = now;
		this.finished = 0;
		return true;
	}

	public remark(): Remark | undefined {
		return this.on !== undefined && this.caught === undefined ? this.remarkAt(this.heard[this.on]) : undefined;
	}

	private remarkAt(index: number): Remark {
		const rounds = this.plan.talk[this.on!];
		const [size, count] = [rounds[0].size(), rounds.size()];
		return rounds[math.floor(index / size) % count][index % size];
	}

	/** Seconds into the present remark. */
	public into(now: number): number {
		return now - this.since;
	}

	/** Returns true when he has gone on to something else. */
	public tick(now: number): boolean {
		if (this.on === undefined || this.caught !== undefined) return false;
		const { pace } = DESTINATIONS[this.on];
		if (now - this.since < pace) return false;
		this.since = now;
		this.heard[this.on] += 1;
		this.finished += 1;
		return true;
	}

	/** The line of the card to light, once he has been on it for a moment. */
	public litFact(now: number): Fact | undefined {
		return this.into(now) >= LIGHT_SECONDS ? this.remark()?.fact : undefined;
	}

	public interrupt(now: number): Interrupted | undefined {
		const { on } = this;
		const remark = this.remark();
		if (on === undefined || remark === undefined || this.into(now) < 0) return undefined;
		const before =
			this.into(now) <= GRACE_SECONDS && this.finished > 0 ? this.remarkAt(this.heard[on] - 1) : undefined;
		const slip = remark.fact === undefined ? remark : before?.fact === undefined ? before : undefined;
		if (slip !== undefined) {
			this.caught = slip.says;
			return "caught";
		}
		this.patience -= 1;
		if (this.patience > 0) return "wrong";
		this.busy = on;
		this.on = undefined;
		return "hung up";
	}
}

// ── Where things are ───────────────────────────────────────────────────────
/** By each cab's window, with the card on the wall behind the cab. */
export const MIC_SPOTS: Record<Call, Spot> = { west: { x: -27, z: -61 }, east: { x: 27, z: -61 } };
export const MIC_REACH = 8;

// ── What is said ───────────────────────────────────────────────────────────
export function airTask(call: AirCall): string {
	if (call.caught !== undefined) return "Take the tape from Mrs. Vega";
	if (call.on !== undefined) return "Stop him when it's NOT on the booking card";
	if (call.busy !== undefined) return "He hung up. Call again from the other cab";
	return "Pick a cab and tell him the wrong address";
}

/** What a Lookout who keeps an eye on the card says. */
export function cardReader(call: AirCall): string {
	const remark = call.remark();
	if (remark === undefined) return "Call him, and I'll read along on the card";
	return remark.fact === undefined ? "That's not on the card. Now, Boss!" : "That one's on the card. Wait";
}
