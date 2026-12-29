/**
 * Fighting up close: what somebody is in the middle of, and what a strike does
 * to whoever it reaches. No engine calls, and time always comes in as an
 * argument, so every timing can be tested.
 */

import { MeleeId, MELEE, Strike } from "shared/combat/weapons";

/** Holding the button this long turns a tap into a heavy strike. */
export const HEAVY_HOLD_SECONDS = 0.4;
/** From committing to a heavy strike until it lands. */
export const HEAVY_WINDUP_SECONDS = 0.3;
/** After a heavy strike that touched something. */
const HEAVY_RECOVERY_SECONDS = 0.4;
/** Three taps in a row, and then the other side gets time to answer. A miss gives it to them sooner. */
export const CHAIN_LENGTH = 3;
export const CHAIN_RECOVERY_SECONDS = 0.55;
/** How long after a light strike the next one still belongs to the same chain. */
export const CHAIN_WINDOW_SECONDS = 0.6;
export const BROKEN_SECONDS = 0.5;
export const OPEN_SECONDS = 0.5;
export const STEP_COOLDOWN_SECONDS = 1.25;
/** Tapping Guard over and over is not a parry: it has to have been down for a moment. */
const PARRY_REST_SECONDS = 0.25;
/** How far to the side somebody can stand and still be met by a raised guard: 75 degrees. */
const FRONT = math.cos(math.rad(75));

export type Phase = "ready" | "light" | "heavy" | "recover" | "guard" | "broken" | "open";

export interface Stance {
	phase: Phase;
	/** When this phase ends by itself. */
	until: number;
	/** Light strikes that have landed in this chain. */
	chain: number;
	/** The next light strike has to start before this to belong to the chain. */
	chainBy: number;
	/** They want their guard up, as soon as they can. */
	guarding: boolean;
	raisedAt: number;
	loweredAt: number;
	/** This time it went up fast enough after resting to count for a parry. */
	fresh: boolean;
	/** Strikes the guard has stopped since it was last rested. */
	blocks: number;
	stepReadyAt: number;
}

/** What training and gear change about a fighter. */
export interface MeleeSkill {
	/** Percent of the usual damage. */
	readonly strength: number;
	readonly heavyMissSeconds: number;
	readonly guardResetSeconds: number;
	readonly parrySeconds: number;
	/** Light strikes a guard stops before the next one breaks it. */
	readonly blocks: number;
}

export const PLAIN_SKILL: MeleeSkill = {
	strength: 100,
	heavyMissSeconds: 0.75,
	guardResetSeconds: 1,
	parrySeconds: 0.2,
	blocks: 2,
};

export function newStance(): Stance {
	return {
		phase: "ready",
		until: 0,
		chain: 0,
		chainBy: 0,
		guarding: false,
		raisedAt: -math.huge,
		loweredAt: -math.huge,
		fresh: false,
		blocks: 0,
		stepReadyAt: 0,
	};
}

/** Back to standing ready, for the start of a fight or after being helped up. */
export function resetStance(stance: Stance): void {
	const { guarding } = stance;
	for (const [key, value] of pairs(newStance() as unknown as Record<string, unknown>)) {
		(stance as unknown as Record<string, unknown>)[key as string] = value;
	}
	stance.guarding = guarding;
}

/** Let time pass. Call this before looking at a stance. */
export function settle(stance: Stance, now: number): void {
	const { phase } = stance;
	if ((phase === "recover" || phase === "broken" || phase === "open") && now >= stance.until) stance.phase = "ready";
	if (stance.phase === "ready" && stance.guarding) raise(stance, now);
}

/** Lifted off guard or knocked aside, somebody can do nothing for a moment. */
export function isExposed(stance: Stance): boolean {
	return stance.phase === "broken" || stance.phase === "open";
}

function raise(stance: Stance, now: number): void {
	stance.phase = "guard";
	stance.raisedAt = now;
	stance.fresh = now - stance.loweredAt >= PARRY_REST_SECONDS;
}

function lower(stance: Stance, now: number): void {
	if (stance.phase !== "guard") return;
	stance.phase = "ready";
	stance.loweredAt = now;
}

/** A guard gets its strength back only after resting long enough in one go. */
function rested(stance: Stance, now: number, skill: MeleeSkill): void {
	if (now - stance.loweredAt >= skill.guardResetSeconds) stance.blocks = 0;
}

export function setGuard(stance: Stance, on: boolean, now: number, skill: MeleeSkill): void {
	settle(stance, now);
	stance.guarding = on;
	if (!on) {
		lower(stance, now);
		return;
	}
	if (stance.phase !== "ready") return;
	rested(stance, now, skill);
	raise(stance, now);
}

/**
 * Begin a strike. Returns when it lands, or undefined when they are busy.
 * Striking lowers a raised guard. `warning` is extra time a rival gives you to
 * see it coming.
 */
export function startStrike(
	stance: Stance,
	weapon: MeleeId,
	strike: Strike,
	now: number,
	warning = 0,
): number | undefined {
	settle(stance, now);
	lower(stance, now);
	if (stance.phase !== "ready") return undefined;
	if (now > stance.chainBy || strike === "heavy") stance.chain = 0;
	stance.phase = strike;
	stance.until = now + warning + (strike === "heavy" ? HEAVY_WINDUP_SECONDS : MELEE[weapon].windup);
	return stance.until;
}

/** Which light strike of the chain is being thrown now: 0, 1 or 2. */
export function chainStep(stance: Stance): number {
	return stance.chain;
}

/** The strike has come down. Touching a guard counts as contact, and only empty air is a miss. */
export function finishStrike(stance: Stance, weapon: MeleeId, contact: boolean, now: number, skill: MeleeSkill): void {
	const strike = stance.phase;
	// Someone knocked open in the middle of a swing has nothing left to finish.
	if (strike !== "light" && strike !== "heavy") return;
	stance.phase = "recover";
	if (strike === "heavy") {
		stance.chain = 0;
		stance.until = now + (contact ? HEAVY_RECOVERY_SECONDS : skill.heavyMissSeconds);
		return;
	}
	stance.chain += 1;
	if (!contact || stance.chain >= CHAIN_LENGTH) {
		stance.chain = 0;
		stance.chainBy = 0;
		stance.until = now + CHAIN_RECOVERY_SECONDS;
		return;
	}
	stance.until = now + MELEE[weapon].interval - MELEE[weapon].windup;
	stance.chainBy = stance.until + CHAIN_WINDOW_SECONDS;
}

/** Their hands filled up in the middle of it: nothing comes of the swing, and they are free again. */
export function dropStrike(stance: Stance): void {
	if (stance.phase !== "light" && stance.phase !== "heavy") return;
	stance.phase = "ready";
	stance.chain = 0;
	stance.chainBy = 0;
}

export type Contact = "hit" | "blocked" | "parried" | "broken";

/** Whether an attacker in this direction is in front. Both are flat unit directions. */
export function isFront(facing: { x: number; z: number }, towards: { x: number; z: number }): boolean {
	return facing.x * towards.x + facing.z * towards.z >= FRONT;
}

/** What a strike does to the one it reaches. Only "hit" hurts. */
export function meet(stance: Stance, strike: Strike, front: boolean, now: number, skill: MeleeSkill): Contact {
	settle(stance, now);
	if (stance.phase !== "guard" || !front) return "hit";
	if (strike === "light") {
		if (stance.fresh && now - stance.raisedAt <= skill.parrySeconds) return "parried";
		if (stance.blocks < skill.blocks) {
			stance.blocks += 1;
			return "blocked";
		}
	}
	stance.phase = "broken";
	stance.until = now + BROKEN_SECONDS;
	stance.loweredAt = now;
	stance.blocks = skill.blocks;
	return "broken";
}

/** Someone whose strike was parried stands open. */
export function knockOpen(stance: Stance, now: number): void {
	stance.phase = "open";
	stance.until = now + OPEN_SECONDS;
	stance.chain = 0;
	stance.chainBy = 0;
}

/** Step aside. Allowed from a raised guard, never in the middle of a swing. */
export function trySidestep(stance: Stance, now: number): boolean {
	settle(stance, now);
	if (stance.phase !== "ready" && stance.phase !== "guard") return false;
	if (now < stance.stepReadyAt) return false;
	stance.stepReadyAt = now + STEP_COOLDOWN_SECONDS;
	return true;
}

/** Light strikes the guard can still stop, for the screen. */
export function blocksLeft(stance: Stance, now: number, skill: MeleeSkill): number {
	const resting = stance.phase !== "guard" && now - stance.loweredAt >= skill.guardResetSeconds;
	return resting ? skill.blocks : math.max(0, skill.blocks - stance.blocks);
}
