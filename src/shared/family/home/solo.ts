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
	readonly effect?: "next song" | "stop song" | "score";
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
/** Says something about half of the time, so it stays worth hearing. */
const maybe = (rng: Rng, lines: ReadonlyArray<string>) => (rng.nextNumber() < 0.55 ? pick(lines, rng) : undefined);

export const SOLOS: Record<TraitId, ReadonlyArray<Solo>> = {
	cautious: [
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
			where: ["arcades"],
			acts: (rng) => [
				act(5, "play two", maybe(rng, ["Two games, one me.", "Left hand's winning!"])),
				act(1, "shrug", "Done. Both. Next."),
			],
		},
		{
			where: ["table"],
			acts: () => [act(0.9, "line up"), act(0.8, "shoot"), act(0.7, "line up"), act(0.8, "shoot")],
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
			where: ["arcade"],
			acts: (rng) => [
				act(4, "play"),
				act(1.2, "thump", pick(["It CHEATED!", "Give me back my coin!", "Lag! In 1998!"], rng), { hops: true }),
				act(1.4, "stamp"),
				act(1.6, "sulk", maybe(rng, ["I'm fine. I'm FINE."])),
			],
		},
	],
	loyal: [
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
	copycat: [{ where: ["portraits"], acts: () => [act(3, "posing", "Like this?"), act(2, "think")] }],
	loner: [
		{
			where: ["darts"],
			acts: (rng) => [
				act(1.6, "aim dart", undefined, { prop: "dart" }),
				act(0.8, "throw", maybe(rng, ["Mm.", "Good. Nobody saw."]), { effect: "score" }),
				act(1.4, "aim dart"),
				act(0.8, "throw", undefined, { effect: "score" }),
				act(3),
			],
		},
		{ where: ["corner"], acts: () => [act(12, "read", undefined, { prop: "paper" })] },
	],
	grudge: [
		{
			where: ["board"],
			acts: (rng) => [
				act(
					3,
					"write",
					pick(["That makes five.", "And one for the parking spot.", "I don't forget. I subtract."], rng),
					{
						prop: "chalk",
						effect: "score",
					},
				),
				act(3, "sulk", undefined, { prop: "none" }),
			],
		},
	],
	greedy: [
		{
			where: ["arcade", "phone"],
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
		{ where: ["jukebox"], acts: () => [act(3, "sway"), act(12, "dozing", "Zzz...")] },
		{
			where: ["coffee"],
			acts: () => [act(3, "sip", undefined, { prop: "cup" }), act(12, "dozing", "Didn't... work...")],
		},
	],
};

/** What anybody does at a place when nothing better comes to mind. */
export const USUAL: Partial<Record<SpotKind, (rng: Rng) => ReadonlyArray<Act>>> = {
	table: () => [act(1.4, "line up"), act(0.8, "shoot"), act(4)],
	arcade: () => [act(6, "play"), act(3)],
	coffee: () => [act(8, "sip", undefined, { prop: "cup" }), act(3)],
	counter: () => [act(5, "sip"), act(5)],
	jukebox: () => [act(5, "sway"), act(3)],
	darts: () => [
		act(1.4, "aim dart", undefined, { prop: "dart" }),
		act(0.8, "throw", undefined, { effect: "score" }),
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
	write: "chalk",
	phone: "handset",
	wipe: "rag",
};

/** Something they have always done, long before they came here. */
export function habitOf(story: string, trait: TraitId, rng: Rng): ReadonlyArray<Act> {
	const past = PASTS[story] as (typeof PASTS)[string] | undefined;
	if (past === undefined) return [];
	const { gesture, lines, seconds } = past;
	return FLAVOR[trait]([{ seconds, gesture, line: pick(lines, rng), prop: HOLDS[gesture] ?? "none" }]);
}
