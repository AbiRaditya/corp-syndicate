/** Which face goes with what a body is doing. */

import { ExpressionId } from "shared/face/expressions";
import { GestureId } from "shared/family/home/gestures";
import { WatchState } from "shared/watch/events";

/** Gestures that say something about a mood. With any other one a face stays calm. */
const WITH: Partial<Record<GestureId, ExpressionId>> = {
	startled: "surprised",
	cheering: "laugh",
	dozing: "asleep",
	posing: "proud",
	sneaking: "suspicious",
	laugh: "laugh",
	"slow clap": "smirk",
	clap: "smile",
	wave: "smile",
	salute: "determined",
	"tip hat": "smile",
	"open arms": "smile",
	"chin up": "proud",
	pump: "laugh",
	"say cheese": "laugh",
	"two thumbs": "smile",
	"shoulders in": "proud",
	"play keys": "smile",
	"work the bag": "determined",
	"rattle the bag": "determined",
	"toss paper": "determined",
	slump: "sad",
	sulk: "sad",
	stamp: "angry",
	fume: "angry",
	fists: "angry",
	thump: "angry",
	shrug: "bored",
	think: "thinking",
	count: "thinking",
	write: "thinking",
	read: "thinking",
	measure: "thinking",
	inspect: "suspicious",
	peek: "suspicious",
	peer: "suspicious",
	"look round": "suspicious",
	"watching you": "suspicious",
	hide: "scared",
	tremble: "scared",
	snicker: "smirk",
	nudge: "smirk",
	yawn: "tired",
	stretch: "tired",
	hum: "smile",
	twist: "smile",
	sway: "smile",
	shimmy: "laugh",
	offer: "smile",
	"aim dart": "determined",
	"line up": "determined",
	heave: "straining",
	haul: "straining",
	"fix hair": "proud",
	straighten: "proud",
	"two left feet": "worried",
	lull: "smile",
	"nod off": "tired",
	holler: "scared",
	ring: "scared",
};

export function feelingOf(gesture: GestureId): ExpressionId | undefined {
	return WITH[gesture];
}

/** What is known about somebody in a fight, or near one. */
export interface Situation {
	readonly fights: boolean;
	readonly down: boolean;
	/** Carried or brought to safety: awake, and not enjoying it. */
	readonly hurt: boolean;
	readonly strikes: "light" | "heavy" | undefined;
	readonly guards: boolean;
	/** Their guard was broken, or a strike of theirs was turned away. */
	readonly open: boolean;
	readonly aims: boolean;
	/** They have just put somebody on the ground. */
	readonly gloats: boolean;
}

/** In a fight the worst thing that happens to somebody shows first. */
export function feelingInFight(now: Situation): ExpressionId | undefined {
	if (now.down) return "knocked out";
	if (now.hurt) return "hurt";
	if (now.open) return "scared";
	if (now.strikes === "heavy") return "straining";
	if (now.strikes === "light") return "angry";
	if (now.gloats) return "smirk";
	if (now.guards || now.aims) return "determined";
	return now.fights ? "angry" : undefined;
}

/** Somebody on watch, as long as nobody is fighting yet. */
const ON_WATCH: Record<WatchState, ExpressionId | undefined> = {
	calm: undefined,
	curious: "suspicious",
	searching: "determined",
	alarmed: "scared",
	asleep: "asleep",
};

export function feelingOnWatch(state: WatchState): ExpressionId | undefined {
	return ON_WATCH[state];
}
