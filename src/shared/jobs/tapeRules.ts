/**
 * A Familiar Voice, "Cut the tape": three calls on cassette. One has Sal's
 * voice with a crossing bell behind it. Another has the same bell, loud and
 * clear. Lay one over the other, and what is left between the bells is the man
 * who answered. Everything is a shape on the board, so nobody has to hear it.
 */

import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export const CALLS = 3;
/** Heights of five strokes. Any two of them differ at a glance. */
const VOICES: ReadonlyArray<ReadonlyArray<number>> = [
	[3, 1, 2, 3, 1],
	[1, 2, 3, 2, 1],
	[3, 3, 1, 1, 2],
	[1, 3, 1, 3, 1],
	[2, 1, 1, 2, 3],
];

export interface Rhythm {
	readonly name: string;
	/** Notches from the first stroke of the bell. */
	readonly strokes: ReadonlyArray<number>;
	/** Where the man who answered can be heard: in the longest quiet. */
	readonly quiet: ReadonlyArray<number>;
}
export const RHYTHMS: ReadonlyArray<Rhythm> = [
	{ name: "short, then long", strokes: [0, 2, 8], quiet: [4, 5, 6] },
	{ name: "long, then short", strokes: [0, 6, 8], quiet: [2, 3, 4] },
	{ name: "slow and even", strokes: [0, 4, 8], quiet: [5, 6, 7] },
];

/** The board, in notches from its left edge. */
export const NOTCHES = 25;
/** Where the first stroke of the clear bell stands. */
export const BELL_AT = 6;
/** Sal's phrase starts one notch before its first echo, and he speaks after the last. */
export const ECHO_FROM = 1;
export const VOICE_FROM = 10;
const FURTHEST = 5;

export interface TapePlan {
	/** The call with Sal on it. */
	readonly sal: number;
	/** The call with the same bell, recorded clearly. Never Sal's own. */
	readonly bell: number;
	/** Of each call. */
	readonly voices: ReadonlyArray<ReadonlyArray<number>>;
	readonly rhythms: ReadonlyArray<Rhythm>;
	/** How many notches too far right Sal's track starts. */
	readonly offset: number;
}

function shuffled<T extends defined>(rng: Rng, from: ReadonlyArray<T>): Array<T> {
	const left = [...from];
	const out = new Array<T>();
	const count = left.size();
	for (let i = 0; i < count; i++) out.push(left.remove(rng.nextInteger(0, left.size() - 1))!);
	return out;
}

export function planTape(rng: Rng): TapePlan {
	const sal = rng.nextInteger(0, CALLS - 1);
	return {
		sal,
		bell: (sal + rng.nextInteger(1, CALLS - 1)) % CALLS,
		voices: shuffled(rng, VOICES).filter((_, index) => index < CALLS),
		rhythms: shuffled(rng, RHYTHMS),
		offset: rng.nextInteger(2, FURTHEST - 1) * (rng.nextInteger(0, 1) === 0 ? 1 : -1),
	};
}

/** What came of putting a call on the board. */
export type Played = "sal" | "other voice" | "right bell" | "other bell";
export type Cut = "reply" | "covered" | "other bell";

export class TapeDeck {
	/** The call whose voice is on the top track. */
	public voice: number | undefined;
	/** The call whose bell is on the track below. */
	public bell: number | undefined;
	public offset: number;
	public done = false;

	constructor(public readonly plan: TapePlan) {
		this.offset = plan.offset;
	}

	public hasSal(): boolean {
		return this.voice === this.plan.sal;
	}

	/** A call gives its voice until Sal has been found, and after that its bell. */
	public play(call: number): Played {
		if (!this.hasSal()) {
			this.voice = call;
			return this.hasSal() ? "sal" : "other voice";
		}
		this.bell = call;
		return this.hasBell() ? "right bell" : "other bell";
	}

	/** Whether playing this call would show anything new. */
	public canPlay(call: number): boolean {
		if (this.done) return false;
		return this.hasSal() ? call !== this.plan.sal && call !== this.bell : call !== this.voice;
	}

	public hasBell(): boolean {
		return this.bell === this.plan.bell;
	}

	public canSlide(by: -1 | 1): boolean {
		return this.bell !== undefined && !this.done && math.abs(this.offset + by) <= FURTHEST;
	}

	public slide(by: -1 | 1): boolean {
		if (!this.canSlide(by)) return false;
		this.offset += by;
		return true;
	}

	/** Notch of the board that Sal's phrase starts on. */
	public startsAt(): number {
		return BELL_AT - ECHO_FROM + this.offset;
	}

	/** Notches of the clear bell's strokes. */
	public strokes(): ReadonlyArray<number> {
		const { bell } = this;
		return bell === undefined ? [] : this.plan.rhythms[bell].strokes.map((at) => BELL_AT + at);
	}

	/** Notches of the echoes behind Sal's voice. */
	public echoes(): ReadonlyArray<number> {
		return this.behindSal().strokes.map((at) => this.startsAt() + ECHO_FROM + at);
	}

	/** Notches where somebody else can be heard under the noise. */
	public murmur(): ReadonlyArray<number> {
		return this.behindSal().quiet.map((at) => this.startsAt() + ECHO_FROM + at);
	}

	private behindSal(): Rhythm {
		return this.plan.rhythms[this.plan.bell];
	}

	/** Echoes that sit exactly on a stroke. */
	public matches(): ReadonlyArray<number> {
		const strokes = this.strokes();
		return this.echoes().filter((at) => strokes.includes(at));
	}

	public isAligned(): boolean {
		return this.hasBell() && this.offset === 0;
	}

	public cut(): Cut {
		if (!this.hasBell()) return "other bell";
		if (!this.isAligned()) return "covered";
		this.done = true;
		return "reply";
	}
}

// ── Where things are along the bench ───────────────────────────────────────
const BESIDE_BENCH = -85.5;
export const CALL_SPOTS: ReadonlyArray<Spot> = [-26, -17, -8].map((x) => ({ x, z: BESIDE_BENCH }));
export const LEFT_SPOT: Spot = { x: 3, z: BESIDE_BENCH };
export const RIGHT_SPOT: Spot = { x: 13, z: BESIDE_BENCH };
export const CUT_SPOT: Spot = { x: 24, z: BESIDE_BENCH };
export const TAPE_START: Spot = { x: -10, z: -82 };
export const TAPE_REACH = 6;

export type Station = "call 0" | "call 1" | "call 2" | "left" | "right" | "cut";
export const STATIONS: ReadonlyArray<{ readonly id: Station; readonly at: Spot }> = [
	{ id: "call 0", at: CALL_SPOTS[0] },
	{ id: "call 1", at: CALL_SPOTS[1] },
	{ id: "call 2", at: CALL_SPOTS[2] },
	{ id: "left", at: LEFT_SPOT },
	{ id: "right", at: RIGHT_SPOT },
	{ id: "cut", at: CUT_SPOT },
];

// ── What is said ───────────────────────────────────────────────────────────
export const SAL_SAYS = "I paid your man on Monday! Nobody pays twice for one week.";
/** What the others were about, by call. */
export const OTHERS_SAY: ReadonlyArray<string> = [
	"Two noodle soups and one fork. Side door, please.",
	"Is this the laundry? My good coat is still wet.",
	"One cab to the pier. No, a small one. I'm not made of money.",
];
export const REPLY_SAYS = "Send the second man anyway. Tell them the Boss sent him.";

/** What a wrong bell gives away, so the next try is a better one. */
export function bellClue({ plan, bell }: TapeDeck): string {
	const wanted = plan.rhythms[plan.bell].name;
	return bell === undefined
		? `Behind Sal it rings ${wanted}. Find that bell.`
		: `This one rings ${plan.rhythms[bell].name}. Behind Sal it goes ${wanted}. Not the same bell.`;
}

export function slideClue({ offset }: TapeDeck): string {
	const notches = math.abs(offset);
	const way = offset > 0 ? "left" : "right";
	return `The bells still cover him. Sal's track has to go ${notches} ${notches === 1 ? "notch" : "notches"} ${way}.`;
}

export function tapeTask(deck: TapeDeck): string {
	if (deck.done) return "Send the clip to Mrs. Vega";
	if (!deck.hasSal()) return "Which call has Sal? Match the shape on his card";
	if (!deck.hasBell()) return "Find the bell that matches the echoes behind Sal";
	return deck.isAligned() ? "The bells line up. Cut out the reply" : "Slide Sal's track until all 3 bells line up";
}

/** What a Lookout with good ears picks out. */
export function sharpEar(deck: TapeDeck): string {
	if (!deck.hasSal()) return `That's Sal on call ${deck.plan.sal + 1}`;
	if (!deck.hasBell()) return `Same bell on call ${deck.plan.bell + 1}`;
	return deck.isAligned() ? "That's it. Cut it there" : `Slide it ${deck.offset > 0 ? "left" : "right"}, Boss`;
}
