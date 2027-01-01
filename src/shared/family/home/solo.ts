/** What people get up to by themselves: something for every kind of person, and one habit from everybody's own past. */

import { TraitId } from "shared/family/familyTypes";
import { GestureId } from "shared/family/home/gestures";
import { pick } from "shared/family/home/reactions";
import { Prop, SpotKind } from "shared/family/home/spots";
import { PASTS } from "shared/family/people/pasts";
import { Rng } from "shared/rng";

/** One thing somebody does where they are. */
export interface Act {
	readonly seconds: number;
	/** Missing: they stand there the way they always stand. */
	readonly gesture?: GestureId;
	readonly line?: string;
	/** In their hand from now on. */
	readonly prop?: Prop;
	readonly hops?: boolean;
	/** Whose face they look at: a recruit by id, or the Boss. */
	readonly eyes?: number | "boss";
	/** Something that happens in the room. */
	readonly effect?: Effect;
	/** What whoever they are looking at does about it, a moment later. */
	readonly answer?: GestureId;
}

/** What the family does with the things that Bosses can use as well. A "bad tune" has other notes in it than it should. */
export type ToyEffect = "tune" | "bad tune" | "bag" | "speed bag" | "paper ball";

/** Records, balls, darts and dominoes. "tile" lays one down, "slam" makes the table jump, and "push" is a hint. */
export type Effect =
	| "next song"
	| "stop song"
	| "shoot"
	| "dart"
	| "dart good"
	| "dart bad"
	| "tile"
	| "slam"
	| "push"
	| ToyEffect;

const TOY_EFFECTS: Record<ToyEffect, true> = {
	...{ tune: true, "bad tune": true, bag: true },
	...{ "speed bag": true, "paper ball": true },
};
export function isToyEffect(effect: Effect): effect is ToyEffect {
	return effect in TOY_EFFECTS;
}

export interface Solo {
	readonly where: ReadonlyArray<SpotKind>;
	readonly acts: (rng: Rng) => ReadonlyArray<Act>;
	/** Goes on to the next of these places when they are done here. */
	readonly round?: ReadonlyArray<SpotKind>;
}

const act = (seconds: number, gesture?: GestureId, line?: string, more: Partial<Act> = {}): Act => ({
	seconds,
	gesture,
	line,
	...more,
});
const SHOOTS: Partial<Act> = { effect: "shoot" };
/** Twice left and right, and a breath. */
const ROUND = 4.4;
const works = (line?: string) => act(ROUND, "work the bag", line, { effect: "bag" });
const rattles = (line?: string) => act(3.6, "rattle the bag", line, { effect: "speed bag" });
/** Says something about half of the time, so it stays worth hearing. */
const maybe = (rng: Rng, lines: ReadonlyArray<string>) => (rng.nextNumber() < 0.55 ? pick(lines, rng) : undefined);

export const SOLOS: Record<TraitId, ReadonlyArray<Solo>> = {
	cautious: [
		{
			where: ["phone", "coffee"],
			acts: (rng) => [
				act(1.4, "look round"),
				act(2, "inspect", maybe(rng, ["Who moved this?", "It was a finger more to the left."])),
				act(1.6, "watching you"),
			],
		},
		{
			where: ["window"],
			round: ["window", "front", "back"],
			acts: (rng) => [
				act(1.6, "peek"),
				act(
					1.2,
					"reach",
					maybe(rng, ["Shut. Good.", "Closed. And again. Closed.", "Nobody there. Suspicious."]),
				),
				act(1.6, "look round"),
			],
		},
	],
	quick: [
		{
			where: ["speed bag"],
			acts: (rng) => [
				rattles(maybe(rng, ["Count them. You can't.", "Left hand's winning!"])),
				act(0.8),
				rattles(),
				act(1, "shrug", "Done. Next."),
			],
		},
		{
			where: ["table"],
			acts: () => [
				act(0.9, "line up"),
				act(4, "shoot", undefined, SHOOTS),
				act(0.7, "line up"),
				act(4, "shoot", undefined, SHOOTS),
			],
		},
	],
	steady: [
		{
			where: ["coffee"],
			acts: (rng) => [
				act(8, "sip", maybe(rng, ["Same cup. Same spot.", "Three o'clock."]), { prop: "cup" }),
				act(6),
			],
		},
		{
			where: ["game"],
			acts: (rng) => [act(3, "wipe", maybe(rng, ["Chairs go straight.", "There."]), { prop: "rag" }), act(5)],
		},
	],
	hothead: [
		{
			where: ["darts"],
			acts: (rng) => [
				act(0.5, "aim dart", undefined, { prop: "dart" }),
				act(0.9, "throw", undefined, { effect: "dart bad" }),
				act(0.4, "aim dart"),
				act(0.9, "throw", pick(["The BOARD moved!", "That one COUNTS!"], rng), { effect: "dart bad" }),
				act(1.4, "stamp", undefined, { hops: true }),
				act(3, "fume"),
			],
		},
		{
			where: ["phone"],
			acts: (rng) => [
				act(2.4, "phone", pick(["Hello? HELLO?!", "I've been holding for an HOUR!"], rng), { prop: "handset" }),
				act(1.2, "thump", undefined, { hops: true }),
				act(2.4, "fume", "They hung up. On ME."),
			],
		},
		{
			where: ["bag"],
			acts: (rng) => [
				works(pick(["And THIS is for the meter maid!", "You know what you DID!"], rng)),
				act(1.2, "fume"),
				works(pick(["And ANOTHER thing!", "Who's smiling NOW?"], rng)),
				act(1.6, "sulk", maybe(rng, ["I'm fine. I'm FINE."])),
			],
		},
	],
	loyal: [
		{
			where: ["front"],
			acts: (rng) => [
				act(3, "salute", maybe(rng, ["Nobody gets past me, Boss.", "All quiet, Boss."]), { eyes: "boss" }),
				act(6),
			],
		},
		{
			where: ["game", "counter"],
			acts: (rng) => [
				act(4, "wipe", pick(["That's the Boss's seat.", "Nobody sits here. Boss's chair."], rng), {
					prop: "rag",
				}),
				act(1, "nod", undefined, { prop: "none" }),
			],
		},
	],
	copycat: [
		{
			where: ["piano"],
			acts: () => [act(6, "play keys", "It goes like this. I watched.", { effect: "bad tune" }), act(2, "think")],
		},
		{
			where: ["game", "counter"],
			acts: () => [act(2.4, "mimic", "No, wait. Chin higher."), act(2, "fix hair"), act(2, "watching you")],
		},
		{ where: ["portraits"], acts: () => [act(3, "posing", "Like this?"), act(2, "think")] },
	],
	loner: [
		{
			where: ["darts"],
			acts: (rng) => [
				act(1.6, "aim dart", undefined, { prop: "dart" }),
				act(0.8, "throw", maybe(rng, ["Mm.", "Good. Nobody saw."]), { effect: "dart" }),
				act(1.4, "aim dart"),
				act(0.8, "throw", undefined, { effect: "dart" }),
				act(3),
			],
		},
		{ where: ["corner"], acts: () => [act(12, "read", undefined, { prop: "paper" })] },
	],
	grudge: [
		{
			where: ["watch", "corner"],
			acts: (rng) => [
				act(1.9, "watching you", pick(["I know what you did.", "March. You know."], rng), { eyes: "boss" }),
				act(5, "sulk"),
			],
		},
		{
			where: ["board"],
			acts: (rng) => [
				act(
					3,
					"write",
					pick(["That makes five.", "And one for the parking spot.", "I don't forget. I subtract."], rng),
					{
						prop: "chalk",
					},
				),
				act(3, "sulk", undefined, { prop: "none" }),
			],
		},
	],
	greedy: [
		{
			where: ["table", "bench", "coffee"],
			acts: (rng) => [
				act(2.4, "look down", maybe(rng, ["Things fall under things."])),
				act(2.4, "under it", undefined, { prop: "none" }),
				act(2.2, "flip coin", pick(["Ha! Finders.", "Still shiny!"], rng)),
			],
		},
		{
			where: ["phone"],
			acts: (rng) => [
				act(1.8, "reach", maybe(rng, ["Somebody always forgets one.", "Come to me..."]), { prop: "none" }),
				act(2.6, "count", maybe(rng, ["A quarter! ...A button.", "One. One coin. Rich."])),
			],
		},
		{
			where: ["safe", "till"],
			acts: (rng) => [
				act(2.4, "count", maybe(rng, ["Still there. Hello, you.", "Just looking."])),
				act(1.4, "peek"),
				act(4),
			],
		},
	],
	showoff: [
		{
			where: ["jukebox"],
			acts: (rng) => [
				act(4, "pump", maybe(rng, ["This is MY song.", "Watch the feet."])),
				act(3, "twist"),
				act(1, "bow", pick(["Thank you, thank you.", "No autographs. Fine, one."], rng)),
			],
		},
		{ where: ["portraits"], acts: () => [act(5, "posing"), act(1, "bow"), act(5, "posing")] },
	],
	scaredy: [
		{
			where: ["coffee"],
			acts: (rng) => [
				act(1.4, "look round"),
				act(1.2, "reach"),
				act(1.2, "startled", pick(["It HISSED!", "It moved. It MOVED."], rng), { hops: true }),
				act(4, "tremble"),
			],
		},
		{
			where: ["behind"],
			acts: (rng) => [
				act(6, "hide", pick(["I'm not here.", "Has it gone?", "Shh. I'm a plant."], rng)),
				act(1.6, "look round"),
				act(4, "hide"),
			],
		},
	],
	prankster: [
		{
			where: ["bin"],
			acts: (rng) => [
				act(1, "toss paper", maybe(rng, ["For the championship...", "No look!"]), { effect: "paper ball" }),
				act(1.6),
				act(1, "toss paper", undefined, { effect: "paper ball" }),
				act(1.6, "snicker"),
			],
		},
		{
			where: ["table"],
			acts: (rng) => [
				act(1.6, "look round"),
				act(1, "place"),
				act(1, "laugh", pick(["Where's the cue ball? What cue ball?", "They'll find it. In the pie."], rng)),
			],
		},
		{
			where: ["coffee"],
			acts: () => [act(1.4, "look round"), act(1, "place"), act(1, "laugh", "Salt. It was the salt.")],
		},
	],
	chatterbox: [
		{
			where: ["portraits"],
			acts: (rng) => [
				act(5, "chatting", pick(["So THIS one, right, THIS one...", "You're a good listener, Grandpa."], rng)),
				act(1.6, "laugh"),
				act(4, "chatting", "And do you know what he SAID?"),
			],
		},
		{
			where: ["phone"],
			acts: (rng) => [
				act(5, "phone", pick(["No! He DIDN'T! With a MOP?", "So I said, and then SHE said..."], rng), {
					prop: "handset",
				}),
				act(5, "phone", pick(["Hello? Are you still there?", "Anyway. Where was I. From the start."], rng)),
				act(
					4,
					"phone",
					pick(["Wrong number? You could've SAID.", "Love to your mother. Whoever you are."], rng),
				),
			],
		},
	],
	sleepyhead: [
		{ where: ["table", "phone"], acts: () => [act(2, "yawn"), act(12, "dozing", "Just... resting my face.")] },
		{ where: ["jukebox"], acts: () => [act(3, "sway"), act(12, "dozing", "Zzz...")] },
		{
			where: ["coffee"],
			acts: () => [act(3, "sip", undefined, { prop: "cup" }), act(12, "dozing", "Didn't... work...")],
		},
	],
};

/** What anybody does at a place when nothing better comes to mind. */
export const USUAL: Partial<Record<SpotKind, (rng: Rng) => ReadonlyArray<Act>>> = {
	table: () => [act(1.4, "line up"), act(5, "shoot", undefined, SHOOTS), act(3)],
	piano: () => [act(8, "play keys", undefined, { effect: "tune" }), act(3)],
	bag: () => [works(), act(2), works(), act(2, "stretch")],
	"speed bag": () => [rattles(), act(1.6), rattles(), act(3)],
	coffee: () => [act(8, "sip", undefined, { prop: "cup" }), act(3)],
	counter: () => [act(5, "sip"), act(5)],
	jukebox: () => [act(5, "sway"), act(3)],
	darts: () => [
		act(1.4, "aim dart", undefined, { prop: "dart" }),
		act(0.8, "throw", undefined, { effect: "dart" }),
		act(3),
	],
	corner: () => [act(9)],
	bench: () => [act(10)],
};

/** How each kind of person does the very same habit. */
const FLAVOR: Record<TraitId, (acts: ReadonlyArray<Act>) => ReadonlyArray<Act>> = {
	cautious: (acts) => [act(1.4, "look round"), ...acts],
	quick: (acts) => acts.map((each) => ({ ...each, seconds: math.max(1, each.seconds * 0.55) })),
	steady: (acts) => [...acts, act(4)],
	hothead: (acts) => [...acts, act(1.2, "stamp")],
	loyal: (acts) => [...acts, act(1, "nod", undefined, { eyes: "boss" })],
	copycat: (acts) => [act(1.6, "think"), ...acts],
	loner: (acts) => acts.map((each) => ({ ...each, line: each.line?.lower() })),
	grudge: (acts) => [...acts, act(2, "sulk")],
	greedy: (acts) => [...acts, act(1.6, "count")],
	showoff: (acts) => [...acts, act(1, "bow")],
	scaredy: (acts) => [act(1.4, "look round"), ...acts, act(1, "startled", undefined, { hops: true })],
	prankster: (acts) => [...acts, act(1, "laugh")],
	chatterbox: (acts) => [...acts, act(2.6, "chatting", "Anyway, as I was saying.")],
	sleepyhead: (acts) => [...acts.map((each) => ({ ...each, seconds: each.seconds * 0.6 })), act(9, "dozing")],
};

const HOLDS: Partial<Record<GestureId, Prop>> = {
	read: "paper",
	water: "can",
	paint: "brush",
	"score card": "card",
	knead: "none",
	write: "chalk",
	phone: "handset",
	wipe: "rag",
};

/** Something they have always done, long before they came here. */
export function habitOf(story: string, trait: TraitId, rng: Rng): ReadonlyArray<Act> {
	const past = PASTS[story] as (typeof PASTS)[string] | undefined;
	if (past === undefined) return [];
	const { answer, effect, gesture, insists, lines, seconds } = past;
	const first: Act = { seconds, gesture, line: pick(lines, rng), prop: HOLDS[gesture] ?? "none", answer, effect };
	const away: ReadonlyArray<Act> = first.prop === "card" ? [act(0.4, undefined, undefined, { prop: "none" })] : [];
	// Shaken off, and then one last time after all.
	const again: ReadonlyArray<Act> = insists === true ? [act(1.4), act(1.1, gesture)] : [];
	return FLAVOR[trait]([first, ...away, ...again]);
}

/** The one little thing somebody does whenever they have nothing else to do. Watch it once, and you know who it is. */
export const TICS: Record<TraitId, Act> = {
	cautious: act(1.6, "look round"),
	quick: act(2.4, "tap foot"),
	steady: act(1.7, "check watch"),
	hothead: act(1.8, "fume"),
	loyal: act(0.9, "salute", undefined, { eyes: "boss" }),
	copycat: act(2.8, "mimic"),
	loner: act(1.8, "collar up"),
	grudge: act(1.9, "watching you", undefined, { eyes: "boss" }),
	greedy: act(2.2, "flip coin"),
	showoff: act(1.7, "fix hair"),
	scaredy: act(2, "tremble"),
	prankster: act(1.6, "snicker"),
	chatterbox: act(2.4, "chatting"),
	sleepyhead: act(2, "yawn"),
};
