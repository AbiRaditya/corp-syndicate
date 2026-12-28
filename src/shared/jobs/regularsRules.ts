/**
 * Twice on Tuesday, "The regulars": two people each saw half of an exchange.
 * Pin what they remember on a map of the room, and find the one seat that has
 * a clear view of both places. A wrong pin or a wrong seat says what is wrong
 * with it, and can be put right at once.
 */

import { CASES, Landmark, SeatNumber, sees } from "shared/jobs/regularsLayout";
import { COATS, Seat, SEATS } from "shared/jobs/sting";
import { Rng } from "shared/rng";

/** Dot saw who gave it. Walt saw who took it. */
export type Witness = "dot" | "walt";
export const WITNESSES: ReadonlyArray<Witness> = ["dot", "walt"];
export const NAMES: Record<Witness, string> = { dot: "Dot", walt: "Walt" };
/** Told apart by shape on the map as well: Dot's is round, Walt's is square. */
export const PIN_NAMES: Record<Witness, string> = { dot: "round pin", walt: "square pin" };
const SAW: Record<Witness, string> = { dot: "I saw the hand that gave it.", walt: "I saw the pocket it went into." };

export const PLACE_NAMES: Record<Landmark, string> = {
	jukebox: "jukebox",
	door: "front door",
	hatch: "kitchen hatch",
	phone: "phone",
};

export interface Memory {
	/** What they say. */
	readonly says: string;
	/** The same thing in a few words, for as long as their pin is in your hand. */
	readonly short: string;
}
export const MEMORIES: Record<Landmark, ReadonlyArray<Memory>> = {
	jukebox: [
		{ says: "He stood beside the thing that sings for a nickel.", short: "beside what sings for a nickel" },
		{ says: "Somebody's favorite song was on, right behind him.", short: "a song playing right behind him" },
	],
	door: [
		{ says: "There was a cold draft round his ankles.", short: "a cold draft round his ankles" },
		{ says: "He was on the mat, still wiping his feet.", short: "on the mat, wiping his feet" },
	],
	hatch: [
		{ says: "Hot plates kept going past his elbow.", short: "hot plates past his elbow" },
		{ says: "He ducked, so the cook wouldn't see him.", short: "ducking so the cook won't see" },
	],
	phone: [
		{ says: "It rang and rang beside him, and he let it.", short: "it rang and he let it ring" },
		{ says: "He had a coin in his hand and nobody to call.", short: "a coin and nobody to call" },
	],
};

export interface RegularsPlan {
	/** Which way the folding screens stand tonight. */
	readonly room: number;
	readonly places: Record<Witness, Landmark>;
	readonly memories: Record<Witness, Memory>;
	/** The only seat with a clear view of both. */
	readonly seat: SeatNumber;
	/** Who took the envelope. */
	readonly taker: Seat;
}

export function planRegulars(rng: Rng): RegularsPlan {
	const pick = <T extends defined>(from: ReadonlyArray<T>) => from[rng.nextInteger(0, from.size() - 1)];
	// The seat first, or the ones that suit many rooms would come up all the time.
	const seat = pick([...new Set<SeatNumber>(CASES.map((each) => each.seat))].sort((a, b) => a < b));
	const { room, between } = pick(CASES.filter((each) => each.seat === seat));
	const [a, b] = rng.nextInteger(0, 1) === 0 ? between : [between[1], between[0]];
	return {
		room,
		places: { dot: a, walt: b },
		memories: { dot: pick(MEMORIES[a]), walt: pick(MEMORIES[b]) },
		seat,
		taker: pick(SEATS),
	};
}

export type Look =
	| { readonly kind: "seen" }
	/** Nothing happened where this pin is. */
	| { readonly kind: "wrong pin"; readonly whose: Witness }
	/** Something stands between this seat and that place. */
	| { readonly kind: "hidden"; readonly place: Landmark };

export class RegularsGame {
	/** The pin in your hand. */
	public held: Witness | undefined;
	public done = false;
	public readonly pins = new Map<Witness, Landmark>();

	constructor(public readonly plan: RegularsPlan) {}

	/** Hear them out and take their pin, wherever it was. */
	public ask(who: Witness): Memory | undefined {
		if (this.done) return undefined;
		this.held = who;
		this.pins.delete(who);
		return this.plan.memories[who];
	}

	public place(at: Landmark): Witness | undefined {
		const { held } = this;
		if (held === undefined) return undefined;
		this.pins.set(held, at);
		this.held = undefined;
		return held;
	}

	/** Both pins are on the map, so a seat can be tried. */
	public canLook(): boolean {
		return !this.done && this.held === undefined && this.pins.size() === WITNESSES.size();
	}

	public look(seat: SeatNumber): Look | undefined {
		if (!this.canLook()) return undefined;
		const { places, room } = this.plan;
		const whose = WITNESSES.find((who) => this.pins.get(who) !== places[who]);
		if (whose !== undefined) return { kind: "wrong pin", whose };
		const hidden = WITNESSES.find((who) => !sees(room, seat, places[who]));
		if (hidden !== undefined) return { kind: "hidden", place: places[hidden] };
		this.done = true;
		return { kind: "seen" };
	}
}

// ── What is said ───────────────────────────────────────────────────────────

export const OPENING = "Dot saw it leave a hand. Walt saw it land in a pocket. Neither saw both. Pin it on my map.";

export function askLabel(who: Witness, placed: boolean): string {
	return placed ? `Ask ${NAMES[who]} again` : `Ask ${NAMES[who]} what they saw`;
}

export function pinLabel(who: Witness, at: Landmark): string {
	return `Put the ${PIN_NAMES[who]} on the ${PLACE_NAMES[at]}`;
}

export function memoryLine({ memories }: RegularsPlan, who: Witness): string {
	return `${SAW[who]} ${memories[who].says}`;
}

export function lookLine({ places, taker }: RegularsPlan, look: Look): string {
	if (look.kind === "wrong pin") {
		return `The pie case shows that place, and nothing happens there. The ${PIN_NAMES[look.whose]} is wrong. Ask ${NAMES[look.whose]} again.`;
	}
	if (look.kind === "hidden")
		return `Only half of it. Something hides the ${PLACE_NAMES[look.place]} from this seat.`;
	const { dot, walt } = places;
	return `There, in the glass: an envelope leaves the ${PLACE_NAMES[dot]}, and the ${COATS[taker].lower()} takes it at the ${PLACE_NAMES[walt]}.`;
}

/** What a recruit reports from a seat. A Lookout also knows whether it will do. */
export function viewFrom(
	{ plan, pins }: RegularsGame,
	seat: SeatNumber,
	landmarks: ReadonlyArray<Landmark>,
	sharp: boolean,
): string {
	if (sharp && pins.size() === WITNESSES.size() && seat === plan.seat) return "This is the seat. I can see both";
	const seen = landmarks.filter((each) => sees(plan.room, seat, each));
	return `I see: ${seen.size() > 0 ? seen.join(", ") : "nothing useful"}`;
}

export function taskFor(play: RegularsGame): string {
	const { held, plan, pins, done } = play;
	if (done) return "You saw it all. Call Sal over";
	if (held !== undefined) return `${NAMES[held]}: ${plan.memories[held].short}`;
	const left = WITNESSES.find((who) => !pins.has(who));
	if (left === undefined) return "Which seat can see both pins? Look from there";
	return pins.size() === 0 ? "Ask Dot or Walt what they saw" : `Now ask ${NAMES[left]} what they saw`;
}
