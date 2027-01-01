/**
 * Fighting up close: what somebody is in the middle of, and what a strike does
 * to whoever it reaches. No engine calls, and time always comes in as an
 * argument, so every timing can be tested.
 */

import { isBareHanded, isGun, MeleeId, MELEE, Strike, WeaponId } from "shared/combat/weapons";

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
/** Long enough for whoever did it to land one more. */
export const BROKEN_SECONDS = 0.8;
export const OPEN_SECONDS = 0.8;
/** Out of balance: long enough for a heavy strike, and that one ends it. */
export const REELING_SECONDS = 1.7;
/** A hit holds them up this long, and fists the longest. A heavy one, or a bullet, always does. */
const STUN: Record<Strike, number> = { light: 0.2, heavy: 0.45 };
const FISTS_STUN = 0.27;
/** In the last moment of a heavy strike a light one does not stop it any more. Fists still get in later. */
const COMMITTED_SECONDS = 0.3;
const FISTS_COMMITTED_SECONDS = 0.15;
/** Held up this many times in a row, they stand firm for a while and get their turn. */
const MOST_STUNS = 3;
const FIRM_SECONDS = 0.9;
const STUNS_APART = 1.3;
/** What wears their balance down, and how soon it comes back. */
export const WEARS = { light: 10, heavy: 20, parry: 35, guard: 6, broken: 30 };
const STEADIES_AFTER = 2.5;
const STEADIES = 15;
export const STEP_COOLDOWN_SECONDS = 1.25;
/** This long after a strike has come down a player may already step out of it. Striking again takes the full recovery. */
const STEPS_AFTER: Record<Strike, number> = { light: 0.2, heavy: 0.35 };
/** Tapping Guard over and over is not a parry: it has to have been down for a moment. */
const PARRY_REST_SECONDS = 0.25;
/** Degrees a body turns into a swing in one step. Half way round takes less than the quickest punch. */
const MOST_TURN = 25;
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
	/** When a player may step out of the strike they are recovering from. */
	stepsFrom: number;
	/** What is left of their balance. Only rivals have any to lose. */
	balance: number;
	wornAt: number;
	/** Out of balance: the next heavy strike of a Boss ends it. */
	reeling: boolean;
	/** Times they were held up in a row, when that was, and until when nothing holds them up. */
	stuns: number;
	stunnedAt: number;
	firmUntil: number;
	/** Until when nothing from the room holds them up again. */
	steadyUntil: number;
	/** The side the next light strike comes from, when it is not simply the next in line. */
	side: number | undefined;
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
	/** Their balance when nothing has touched it. None for whoever cannot be thrown off it. */
	readonly balance?: number;
	/** Light strikes neither stop them nor hold them up. */
	readonly sturdy?: boolean;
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
		stepsFrom: 0,
		balance: math.huge,
		wornAt: -math.huge,
		reeling: false,
		stuns: 0,
		stunnedAt: -math.huge,
		firmUntil: 0,
		steadyUntil: 0,
		side: undefined,
	};
}

/** Back to standing ready, for the start of a fight or after being helped up. */
export function resetStance(stance: Stance): void {
	const { guarding } = stance;
	stance.side = undefined;
	for (const [key, value] of pairs(newStance() as unknown as Record<string, unknown>)) {
		(stance as unknown as Record<string, unknown>)[key as string] = value;
	}
	stance.guarding = guarding;
}

/** Let time pass. Call this before looking at a stance. */
export function settle(stance: Stance, now: number): void {
	const { phase } = stance;
	if ((phase === "recover" || phase === "broken" || phase === "open") && now >= stance.until) {
		stance.phase = "ready";
		stance.reeling = false;
	}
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

/** Which light strike is being thrown now: 0, 1 or 2. An answer to a parry comes from its own side. */
export function chainStep(stance: Stance): number {
	return stance.side ?? stance.chain;
}

/** The strike has come down. Touching a guard counts as contact, and only empty air is a miss. */
export function finishStrike(stance: Stance, weapon: MeleeId, contact: boolean, now: number, skill: MeleeSkill): void {
	const strike = stance.phase;
	// Someone knocked open in the middle of a swing has nothing left to finish.
	if (strike !== "light" && strike !== "heavy") return;
	stance.phase = "recover";
	stance.side = undefined;
	stance.stepsFrom = now + STEPS_AFTER[strike];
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

/** What a strike does to the one it reaches. Only "hit" hurts. A crowbar gets behind a guard twice as fast. */
export function meet(
	stance: Stance,
	strike: Strike,
	front: boolean,
	now: number,
	skill: MeleeSkill,
	weapon: MeleeId = "bat",
): Contact {
	settle(stance, now);
	if (stance.phase !== "guard" || !front) return "hit";
	if (strike === "light") {
		if (stance.fresh && now - stance.raisedAt <= skill.parrySeconds) return "parried";
		if (stance.blocks < skill.blocks) {
			stance.blocks = math.min(skill.blocks, stance.blocks + (weapon === "crowbar" ? 2 : 1));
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
	stance.side = undefined;
}

/**
 * A hit holds somebody up. Returns whether it stopped a swing that had begun.
 * Whoever struck first wins, a heavy strike gets through a light one in its last
 * moment, and nobody can be held up for ever.
 */
export function stun(stance: Stance, by: WeaponId, strike: Strike, now: number, sturdy = false): boolean {
	const gun = isGun(by);
	const fists = isBareHanded(by);
	const light = strike === "light" && !gun;
	const { phase } = stance;
	if (isExposed(stance) || (light && (sturdy || now < stance.firmUntil))) return false;
	const committed = fists ? FISTS_COMMITTED_SECONDS : COMMITTED_SECONDS;
	if (light && phase === "heavy" && stance.until - now <= committed + 1e-6) return false;
	stance.stuns = now - stance.stunnedAt <= STUNS_APART ? stance.stuns + 1 : 1;
	stance.stunnedAt = now;
	const seconds = light ? (fists ? FISTS_STUN : STUN.light) : STUN.heavy;
	if (stance.stuns >= MOST_STUNS) {
		stance.stuns = 0;
		stance.firmUntil = now + seconds + FIRM_SECONDS;
	}
	const over = phase === "recover" ? math.max(stance.until, now + seconds) : now + seconds;
	if (phase === "guard") stance.loweredAt = now;
	stance.phase = "recover";
	stance.until = over;
	stance.stepsFrom = math.min(over, now + seconds);
	stance.chain = 0;
	stance.chainBy = 0;
	stance.side = undefined;
	return phase === "light" || phase === "heavy";
}

/** After something from the room has held them up, nothing like it does for this long. */
const JOLT_FIRM_SECONDS = 1.6;
/** However hard it was. */
export const MOST_JOLT = 1;

/**
 * Something flew, rolled or fell into them, or they into it. Returns whether it
 * holds them up. It never adds to what already does, and afterwards they stand
 * firm: a room full of chairs is no way to keep somebody from ever moving again.
 */
export function jolt(stance: Stance, seconds: number, now: number): boolean {
	settle(stance, now);
	if (isExposed(stance) || now < stance.steadyUntil || seconds <= 0) return false;
	const over = now + math.min(seconds, MOST_JOLT);
	if (stance.phase === "guard") stance.loweredAt = now;
	stance.until = stance.phase === "recover" ? math.max(stance.until, over) : over;
	stance.phase = "recover";
	stance.stepsFrom = over;
	stance.steadyUntil = over + JOLT_FIRM_SECONDS;
	stance.firmUntil = math.max(stance.firmUntil, over + FIRM_SECONDS);
	stance.chain = 0;
	stance.chainBy = 0;
	stance.side = undefined;
	return true;
}

/** Behind a bin lid nothing from the front gets through, not even a heavy blow. Only the lid does not last. */
export function meetShield(stance: Stance, strike: Strike, now: number, skill: MeleeSkill): Contact {
	settle(stance, now);
	return strike === "light" && stance.fresh && now - stance.raisedAt <= skill.parrySeconds ? "parried" : "blocked";
}

/** Draw back and throw. Returns when it leaves the hand, or undefined when they are busy. */
export function startHurl(stance: Stance, now: number, windup: number, recovers: number): number | undefined {
	settle(stance, now);
	lower(stance, now);
	if (stance.phase !== "ready") return undefined;
	stance.phase = "recover";
	stance.until = now + windup + recovers;
	stance.stepsFrom = stance.until;
	stance.chain = 0;
	stance.chainBy = 0;
	return now + windup;
}

/** What is left of somebody's balance at this moment, as a share. 1 for whoever has none to lose. */
export function balanceLeft(stance: Stance, now: number, skill: MeleeSkill): number {
	const full = skill.balance;
	if (full === undefined) return 1;
	if (stance.reeling) return 0;
	const back = math.max(0, now - stance.wornAt - STEADIES_AFTER) * STEADIES;
	return math.clamp((math.min(stance.balance, full) + back) / full, 0, 1);
}

/** Wear somebody's balance down. Returns true when that leaves them reeling. */
export function wear(stance: Stance, by: keyof typeof WEARS, now: number, skill: MeleeSkill): boolean {
	const full = skill.balance;
	if (full === undefined || stance.reeling) return false;
	stance.balance = balanceLeft(stance, now, skill) * full - WEARS[by];
	stance.wornAt = now;
	if (stance.balance > 1e-6) return false;
	stance.balance = full;
	stance.phase = "broken";
	stance.until = now + REELING_SECONDS;
	stance.loweredAt = now;
	stance.reeling = true;
	stance.chain = 0;
	stance.chainBy = 0;
	stance.side = undefined;
	return true;
}

/** The next heading on the way from one to another, the short way round. In degrees. */
export function turnTowards(from: number, to: number, most = MOST_TURN): number {
	const gap = ((((to - from + 180) % 360) + 360) % 360) - 180;
	return from + math.clamp(gap, -most, most);
}

/** Whether a player may step: from ready or a raised guard, and out of the last part of a recovery. */
export function maySidestep(stance: Stance, now: number): boolean {
	if (stance.phase === "recover") return now >= stance.stepsFrom;
	return stance.phase === "ready" || stance.phase === "guard";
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
