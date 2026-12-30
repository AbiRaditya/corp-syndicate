/**
 * What somebody's game looks like from across the room: how they move the cue
 * before they hit, and what they do with themselves before and after it. How
 * well they play is in minds.ts.
 */

import { TraitId } from "shared/family/familyTypes";
import { Act } from "shared/family/home/solo";
import { Temper } from "shared/family/pool/minds";

export interface Style {
	/** How long they stay down before they play. */
	readonly seconds: number;
	/** One practice stroke, there and back, and how far it goes. */
	readonly pace: number;
	readonly swing: number;
	/** How far they draw back for the real one. */
	readonly drawn: number;
	/** How much the tip trembles, in studs. */
	readonly shake: number;
	/** How far their head sinks while they are at it, in degrees. */
	readonly nods: number;
}

export const PLAIN: Style = { seconds: 1.9, pace: 0.85, swing: 0.24, drawn: 0.85, shake: 0, nods: 0 };

const STYLES: Record<TraitId, Partial<Style>> = {
	cautious: { seconds: 2.6, pace: 1.15, swing: 0.16, drawn: 0.6 },
	quick: { seconds: 0.55, pace: 0.36, swing: 0.16 },
	steady: { seconds: 2.4, pace: 0.8 },
	hothead: { seconds: 1.7, pace: 0.7, swing: 0.32, drawn: 1.05 },
	loyal: { seconds: 1.9 },
	copycat: { seconds: 1.7 },
	loner: { seconds: 1.5, pace: 1.5, swing: 0.34, drawn: 1 },
	grudge: { seconds: 2.6, pace: 1.3, swing: 0.12 },
	greedy: { seconds: 1.4, pace: 0.6, swing: 0.18 },
	showoff: { seconds: 2.1, pace: 1.05, swing: 0.42, drawn: 1.15 },
	scaredy: { seconds: 2.4, pace: 0.5, swing: 0.12, drawn: 0.55, shake: 0.035 },
	prankster: { seconds: 1.5, pace: 0.6, swing: 0.2 },
	chatterbox: { seconds: 2.6, pace: 1.2, swing: 0.2 },
	sleepyhead: { seconds: 2.8, pace: 1.7, swing: 0.2, nods: 34 },
};

/** Changed by how the game is going. */
export function styleOf(trait: TraitId, { lastForce, misses, startled }: Temper): Style {
	const style = { ...PLAIN, ...STYLES[trait] };
	const angry = math.min(misses, 3);
	if (trait === "hothead")
		return {
			...style,
			seconds: style.seconds - angry * 0.38,
			pace: style.pace - angry * 0.12,
			swing: style.swing + angry * 0.07,
		};
	if (trait === "scaredy" && startled) return { ...style, seconds: 3, shake: 0.1 };
	// However hard the other one hit, that is how they hold it.
	if (trait === "copycat") return { ...style, pace: 1.3 - lastForce * 0.7, swing: 0.14 + lastForce * 0.24 };
	return style;
}

/** A body can only carry something short. */
export function writeStyle({ drawn, nods, pace, shake, swing }: Style): string {
	return [pace, swing, drawn, shake, nods].map((each) => "%.3f".format(each)).join(" ");
}

export function readStyle(value: unknown): Style {
	if (!typeIs(value, "string")) return PLAIN;
	const [pace, swing, drawn, shake, nods] = value.split(" ").map((each) => tonumber(each));
	if (pace === undefined || swing === undefined || drawn === undefined) return PLAIN;
	return { ...PLAIN, pace: math.max(0.2, pace), swing, drawn, shake: shake ?? 0, nods: nods ?? 0 };
}

// ── Before and after ───────────────────────────────────────────────────────

const act = (seconds: number, gesture: Act["gesture"], more: Partial<Act> = {}): Act => ({ seconds, gesture, ...more });
/** Whoever they are playing. */
export type Looks = "other" | undefined;
export interface Move {
	readonly act: Act;
	/** Straight at the one they play against. */
	readonly at?: Looks;
}
const move = (seconds: number, gesture: Act["gesture"], more: Partial<Act> = {}): Move => ({
	act: act(seconds, gesture, more),
});
const atYou = (seconds: number, gesture: Act["gesture"], more: Partial<Act> = {}): Move => ({
	act: act(seconds, gesture, more),
	at: "other",
});

const BEFORE: Record<TraitId, ReadonlyArray<Move>> = {
	cautious: [move(1, "inspect"), move(1.5, "peer")],
	quick: [],
	steady: [move(0.9, "nod")],
	hothead: [move(0.8, "fume")],
	loyal: [atYou(0.9, "salute")],
	copycat: [atYou(1.3, "mimic")],
	loner: [move(1, "collar up")],
	grudge: [atYou(1.6, "watching you")],
	greedy: [move(1.1, "flip coin")],
	showoff: [move(1, "fix hair"), move(1.15, "twirl")],
	scaredy: [move(0.8, "look round"), move(1.1, "tremble")],
	prankster: [atYou(1, "snicker")],
	chatterbox: [atYou(1.6, "chatting")],
	sleepyhead: [move(1.4, "yawn")],
};

/** What they do before a shot, one after the other. */
export function movesBefore(trait: TraitId, { misses }: Temper): ReadonlyArray<Move> {
	if (trait !== "hothead" || misses === 0) return BEFORE[trait];
	// Less and less of it, the angrier they are.
	return misses === 1 ? [move(0.6, "stamp")] : [];
}

export type Outcome = "pot" | "miss" | "foul";
const AFTER: Record<TraitId, Record<Outcome, Move>> = {
	cautious: { pot: move(1.4, "nod"), miss: move(1.8, "peer"), foul: move(1.8, "think") },
	quick: { pot: move(0.5, "chin up"), miss: move(0.8, "shrug"), foul: move(1, "slump") },
	steady: { pot: move(1.2, "nod"), miss: move(1.2, "nod"), foul: atYou(1.4, "tip hat") },
	hothead: { pot: move(1.7, "cheering", { hops: true }), miss: move(1.7, "stamp"), foul: move(1.9, "fume") },
	loyal: { pot: atYou(1.8, "look down"), miss: atYou(1.6, "open arms"), foul: atYou(1.6, "bow") },
	copycat: { pot: atYou(1.6, "mimic"), miss: atYou(1.6, "slump"), foul: atYou(1.5, "shrug") },
	loner: { pot: move(1.2, "look down"), miss: move(1.4, "collar up"), foul: move(1.4, "sulk") },
	grudge: { pot: atYou(1.8, "watching you"), miss: move(1.8, "sulk"), foul: move(1.8, "sulk") },
	greedy: { pot: move(1.8, "count"), miss: move(1.5, "reach"), foul: move(1.5, "slump") },
	showoff: { pot: move(1.9, "bow"), miss: move(1.8, "posing"), foul: move(1.8, "open arms") },
	scaredy: { pot: move(1.5, "startled", { hops: true }), miss: move(1.8, "hide"), foul: move(1.9, "hide") },
	prankster: { pot: atYou(1.8, "snicker"), miss: atYou(1.5, "shrug"), foul: atYou(1.8, "laugh") },
	chatterbox: { pot: atYou(1.9, "chatting"), miss: atYou(1.9, "chatting"), foul: atYou(1.9, "chatting") },
	sleepyhead: { pot: move(1.9, "dozing"), miss: move(1.7, "stretch"), foul: move(1.9, "yawn") },
};

export function moveAfter(trait: TraitId, outcome: Outcome, { misses }: Temper): Move {
	// Not the first time today. The butt of the cue goes into the floor.
	if (trait === "hothead" && outcome === "miss" && misses >= 2) return move(1.8, "thump", { hops: true });
	return AFTER[trait][outcome];
}
