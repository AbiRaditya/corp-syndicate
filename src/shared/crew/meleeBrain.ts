/**
 * How recruits, guards and rivals fight up close. They only know what anyone
 * could see, and only after their reaction time, so a player can bait them,
 * wait them out or punish a miss.
 */

import { Stance, STEP_COOLDOWN_SECONDS } from "shared/combat/melee";
import { Strike } from "shared/combat/weapons";

/** How somebody likes to fight. It never changes what a blow does, or how fast it comes. */
export interface Manner {
	/** How long they size somebody up before the first blow. */
	readonly opens: number;
	/** How often they answer a light strike they have seen with a guard. */
	readonly guards: number;
	/** After this many blows without an answer they cover up. */
	readonly enough: number;
	/** The most light strikes they throw in a row. */
	readonly run: number;
	/** How long they wait between attacks. 1 is normal, less is sooner. */
	readonly rest: number;
	/** How often they go for a heavy strike. */
	readonly heavies?: number;
	/** Stays behind a raised guard whenever they are not striking. */
	readonly turtles?: boolean;
}

export const PLAIN_MANNER: Manner = { opens: 0, guards: 0.65, enough: 2, run: 3, rest: 1 };

export interface DuelView {
	readonly now: number;
	readonly gap: number;
	readonly reach: number;
	readonly theirReach: number;
	readonly me: Stance;
	/** Missing when the target fights with a gun. */
	readonly them?: Stance;
	/** They are turned towards me. */
	readonly facingMe: boolean;
	/** Seconds from seeing something to doing something about it. */
	readonly reaction: number;
	/** Seconds since I was last struck. */
	readonly struckAgo: number;
	/** 1 is normal. Higher takes longer breaks between attacks. */
	readonly patience: number;
	readonly manner?: Manner;
	/** Whether it is their turn to attack. Defending themselves never has to wait. */
	readonly turn?: boolean;
	/** Behind a bin lid, where not even a heavy strike gets through. */
	readonly shielded?: boolean;
	/** 0 up to 1. */
	readonly roll: () => number;
}

/** What one fighter has noticed and plans to do. */
export interface DuelMind {
	seen: string;
	seenAt: number;
	/** Already decided what to do about it. */
	answered: boolean;
	nextAt: number;
	chainLeft: number;
	guardUntil: number;
	/** Blows taken without an answer, and when the last one landed. */
	taken: number;
	struckAt: number;
	/** What the other side did last, and how many times running. */
	habit: string;
	habits: number;
}

export interface DuelMove {
	readonly strike?: Strike;
	readonly guard: boolean;
	readonly step?: boolean;
}

export function newMind(): DuelMind {
	return {
		seen: "",
		seenAt: 0,
		answered: true,
		nextAt: 0,
		chainLeft: 0,
		guardUntil: 0,
		taken: 0,
		struckAt: -math.huge,
		habit: "",
		habits: 0,
	};
}

/** Somebody new in front of them. Whoever waits does it with their guard up. */
export function sizeUp(mind: DuelMind, now: number, manner: Manner): void {
	if (manner.opens === 0) return;
	mind.nextAt = math.max(mind.nextAt, now + manner.opens);
	mind.guardUntil = math.max(mind.guardUntil, now + manner.opens);
}

/** Long enough to meet the next blow of a chain, which they draw back for. */
const GUARD_SECONDS = 1.05;
/** Covering up lasts this long, and then they come back swinging. */
const COVER_SECONDS = 1.25;
/** Once it is their turn they need a moment to step in. */
const TURN_SECONDS = 0.25;
const FORGETS_AFTER = 3;
/** The same thing more often than this in a row, and they know what is coming. */
const LEARNS_AFTER = 3;
const LEARNS = 0.12;
const HEAVIES = 0.22;
const BREAK_SECONDS = 0.9;
const BREAK_VARIES = 1.1;

/** Anything about the other side worth reacting to, as one word. */
function sight(them: Stance | undefined): string {
	if (them === undefined) return "";
	if (them.phase === "recover") return them.chain > 0 ? "chaining" : `spent ${them.until}`;
	if (them.phase === "light" || them.phase === "heavy") return `${them.phase} ${them.until}`;
	return them.phase;
}

export function think(mind: DuelMind, view: DuelView): DuelMove {
	const { now, them, me, roll, manner = PLAIN_MANNER } = view;
	const seen = sight(them);
	if (seen !== mind.seen) {
		mind.seen = seen;
		mind.seenAt = now;
		mind.answered = false;
		if (them?.phase === "light" || them?.phase === "heavy") {
			mind.habits = mind.habit === them.phase ? mind.habits + 1 : 1;
			mind.habit = them.phase;
		}
	}
	const expects = math.max(0, mind.habits - LEARNS_AFTER) * LEARNS;
	const noticed = now - mind.seenAt >= view.reaction;
	const threatened = view.facingMe && view.gap <= view.theirReach + 1;
	const close = view.gap <= view.reach;

	if (them !== undefined && noticed && !mind.answered && threatened) {
		mind.answered = true;
		if (view.shielded === true) mind.guardUntil = now + GUARD_SECONDS;
		else if (them.phase === "heavy") {
			// A guard only gets broken by it.
			mind.guardUntil = 0;
			if (now >= me.stepReadyAt && roll() < 0.6 + expects) return { guard: false, step: true };
		} else if (them.phase === "light" && roll() < manner.guards + expects) mind.guardUntil = now + GUARD_SECONDS;
	}
	const hitAt = now - view.struckAgo;
	if (view.struckAgo < 0.5 && hitAt > mind.struckAt + 0.15) {
		mind.taken = hitAt - mind.struckAt < FORGETS_AFTER ? mind.taken + 1 : 1;
		mind.struckAt = hitAt;
		// Someone who is being taught takes a little more of it.
		if (mind.taken >= manner.enough && threatened && roll() < 0.85 / view.patience) {
			mind.taken = 0;
			mind.guardUntil = now + COVER_SECONDS;
			mind.nextAt = mind.guardUntil;
			mind.chainLeft = math.min(2, manner.run);
		}
	}
	// Nobody sees the first blow of a chain coming in time, but the second is no surprise.
	const underFire = view.struckAgo < 0.35 && threatened && now >= mind.guardUntil;
	if (underFire && them?.phase === "recover" && them.chain > 0 && roll() < 0.25) {
		mind.guardUntil = now + GUARD_SECONDS;
		mind.chainLeft = 0;
	}
	if (now < mind.guardUntil && me.phase !== "light" && me.phase !== "heavy") return { guard: true };
	const free = me.phase === "ready" || me.phase === "guard";
	/** With nothing better to do, some keep their guard up and look over it. */
	const waits: DuelMove = {
		guard: (manner.turtles === true || view.shielded === true) && free && view.gap <= view.theirReach + 4,
	};
	if (view.turn === false) {
		mind.chainLeft = 0;
		mind.nextAt = math.max(mind.nextAt, now + TURN_SECONDS);
		return waits;
	}
	if (!close || !free) return waits;

	const wideOpen =
		them !== undefined &&
		(them.phase === "broken" || them.phase === "open" || (them.phase === "recover" && them.chain === 0));
	if (wideOpen && noticed && mind.chainLeft === 0) {
		mind.chainLeft = math.min(2, manner.run);
		mind.nextAt = now;
	}
	if (now < mind.nextAt) return waits;
	if (mind.chainLeft > 0) {
		mind.chainLeft -= 1;
		if (mind.chainLeft === 0) rest(mind, view);
		return { guard: false, strike: "light" };
	}
	const guarded = them?.phase === "guard" && noticed;
	if (roll() < (guarded ? 0.7 : (manner.heavies ?? HEAVIES))) {
		rest(mind, view);
		return { guard: false, strike: "heavy" };
	}
	mind.chainLeft = math.floor(roll() * manner.run);
	if (mind.chainLeft === 0) rest(mind, view);
	return { guard: false, strike: "light" };
}

function rest(mind: DuelMind, view: DuelView): void {
	mind.nextAt =
		view.now + (BREAK_SECONDS + view.roll() * BREAK_VARIES) * view.patience * (view.manner ?? PLAIN_MANNER).rest;
}

/** Roughly how often somebody can be expected to step aside, for tuning. */
export const MOST_STEPS_A_MINUTE = 60 / STEP_COOLDOWN_SECONDS;
