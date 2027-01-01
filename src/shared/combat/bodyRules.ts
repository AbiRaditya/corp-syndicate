/**
 * How a body answers a hit. On their feet a few joints give way for a moment
 * and find their pose again. Only at zero does everything let go. None of it
 * decides anything: damage, stuns and rescues are settled before a body moves.
 */

import { Contact } from "shared/combat/melee";
import { Joint } from "shared/combat/poses";
import { isGun, WeaponId } from "shared/combat/weapons";
import { FALL_REACH, HEAVY_FALL, MOST_FALL_REACH } from "shared/config/balance";

/** No floor anywhere is this low. */
const NO_FLOOR = -30;

/** They have slipped out of the place they were in, and nobody can get to them there. */
export function hasFallenOut(height: number): boolean {
	return height < NO_FLOOR;
}

export type BodyState = "animated" | "reactive" | "powered" | "passive" | "seated";
export type Yielding = Exclude<Joint, "RightWrist">;

export interface Reaction {
	readonly state: "reactive" | "powered";
	readonly joints: ReadonlyArray<Yielding>;
	/** How hard the joints keep trying to hold their pose. */
	readonly torque: number;
	readonly seconds: number;
	/** What takes the blow: the chest, or both forearms held up in front of it. */
	readonly on: "chest" | "forearms";
	/** How fast that is pushed, in studs a second. The feet stay where they are. */
	readonly push: number;
}

export interface Hit {
	readonly contact: Contact;
	readonly weapon: WeaponId;
	readonly heavy: boolean;
	/** The vest took all of it. */
	readonly armored: boolean;
	/** It came in on their right. */
	readonly right: boolean;
}

const BLOCK: Reaction = {
	state: "reactive",
	joints: ["RightElbow", "LeftElbow", "RightShoulder", "LeftShoulder"],
	torque: 420,
	seconds: 0.16,
	on: "forearms",
	push: 56,
};
const VEST: Reaction = { state: "reactive", joints: ["Waist"], torque: 330, seconds: 0.14, on: "chest", push: 16 };
const STRONG: Reaction = {
	state: "powered",
	joints: ["Waist", "Neck", "RightShoulder", "LeftShoulder", "RightElbow", "LeftElbow"],
	torque: 150,
	seconds: 0.41,
	on: "chest",
	push: 34,
};

export function reactionTo({ contact, weapon, heavy, armored, right }: Hit): Reaction {
	if (contact === "blocked" || contact === "parried") return BLOCK;
	if (contact === "broken") return STRONG;
	if (armored) return VEST;
	if (heavy) return STRONG;
	return {
		state: "reactive",
		joints: ["Waist", right ? "RightShoulder" : "LeftShoulder"],
		torque: isGun(weapon) ? 260 : 320,
		seconds: isGun(weapon) ? 0.2 : 0.19,
		on: "chest",
		push: 30,
	};
}

/** What a body does next. Zero health goes before everything, and only getting up or being lifted ends a fall. */
export function nextState(
	now: BodyState,
	event: Reaction["state"] | "zero" | "settled" | "over" | "up" | "lifted",
): BodyState {
	if (event === "zero") return now === "seated" ? "seated" : "passive";
	if (event === "up" || event === "lifted") return "animated";
	if (now === "passive") return event === "settled" ? "seated" : "passive";
	if (now === "seated") return "seated";
	if (event === "over") return "animated";
	if (event === "settled") return now;
	return event;
}

// ── Falling ────────────────────────────────────────────────────────────────

/** Nobody sits up before this, however quickly they come to rest. */
export const LEAST_FALL_SECONDS = 0.9;
/** By now they do, whether they still roll or not. */
export const FALL_SECONDS = 1.35;
/** On average. Nobody gets up in step with the next one. */
export const SIT_UP_SECONDS = 0.65;

/** How far a blow like this carries somebody who has nothing behind them. */
export function fallReach(weapon: WeaponId, heavy: boolean): number {
	return math.min(MOST_FALL_REACH, FALL_REACH[weapon] * (heavy ? HEAVY_FALL : 1));
}

export function isTimeToSit(seconds: number, atRest: boolean): boolean {
	return seconds >= FALL_SECONDS || (atRest && seconds >= LEAST_FALL_SECONDS);
}
