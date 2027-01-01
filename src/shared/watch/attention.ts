/**
 * How sure somebody on watch is that something is wrong, and what they do about
 * it: a third full they go and look, two thirds and they search, full and they
 * call everybody. It drains again, but a little is always remembered.
 */

import { At } from "shared/watch/senses";

export type Alert = "calm" | "curious" | "searching" | "alarmed";
/** What made them look. */
export type Cause =
	| "seen"
	| "dark"
	| "running"
	| "steps"
	| "toss"
	| "noise"
	| "fight"
	| "shot"
	| "poke"
	| "sleeper"
	| "fallen"
	| "clothes";

export const CURIOUS_AT = 1 / 3;
export const SEARCHING_AT = 2 / 3;
/** It starts to drain after this long with nothing new, this much a second. */
const HOLDS = 0.8;
const DRAINS = 0.16;
/** What a noise alone can do. To be sure they have to see something. */
const MOST_BY_EAR = 0.92;
const KEENER_SEARCHING = 1.3;
/** How much keener somebody gets who has searched for nothing, at most, and what stays of it. */
const KEENER_LATER = 0.5;
const AFTER_LOOKING = 0.15;
const AFTER_SEARCHING = 0.5;
const NEVER_FORGETS = 0.3;
const FORGETS = 0.006;

/** Something they noticed: how much it adds, where and what. */
export interface Hint {
	readonly adds: number;
	readonly at: At;
	readonly cause: Cause;
	/** They have seen it with their own eyes, or it leaves no doubt. */
	readonly sure: boolean;
}

export class Attention {
	public level = 0;
	public alert: Alert = "calm";
	/** Where the last thing worth a look was, and what. */
	public about: At | undefined;
	public cause: Cause = "noise";
	/** 0 to 1: how much they expect to see something. */
	public wary = 0;
	private sinceNews = 0;
	/** The least they have learned to expect here. */
	private least = 0;

	/** Everything noticed in the last `dt` seconds. Returns whether they are more worried than before. */
	public step(dt: number, hints: ReadonlyArray<Hint>): boolean {
		if (this.alert === "alarmed") return false;
		this.wary = math.max(this.least, this.wary - FORGETS * dt);
		const keen = (1 + this.wary * KEENER_LATER) * (this.alert === "searching" ? KEENER_SEARCHING : 1);
		let most: Hint | undefined;
		for (const hint of hints) {
			if (hint.adds <= 0) continue;
			const level = this.level + hint.adds * keen;
			this.level = hint.sure ? math.min(1, level) : math.max(this.level, math.min(MOST_BY_EAR, level));
			if (most === undefined || hint.adds > most.adds) most = hint;
		}
		if (most !== undefined) {
			this.sinceNews = 0;
			this.about = most.at;
			this.cause = most.cause;
		} else {
			this.sinceNews += dt;
			if (this.sinceNews > HOLDS) this.level = math.max(this.floor(), this.level - DRAINS * dt);
		}
		const before = this.alert;
		this.alert = this.judge();
		return this.alert !== before;
	}

	/** They had a look, and it was nothing. This time. */
	public giveUp(): void {
		if (this.alert === "alarmed") return;
		const searched = this.alert === "searching";
		this.wary = math.min(1, this.wary + (searched ? AFTER_SEARCHING : AFTER_LOOKING));
		if (searched) this.least = NEVER_FORGETS;
		this.alert = "calm";
		this.level = 0;
		this.about = undefined;
	}

	/** Until they have looked into it, they do not simply forget. */
	private floor(): number {
		if (this.alert === "searching") return SEARCHING_AT;
		return this.alert === "curious" ? CURIOUS_AT : 0;
	}

	private judge(): Alert {
		if (this.level >= 1) return "alarmed";
		if (this.level >= SEARCHING_AT || this.alert === "searching") return "searching";
		return this.level >= CURIOUS_AT || this.alert === "curious" ? "curious" : "calm";
	}
}
