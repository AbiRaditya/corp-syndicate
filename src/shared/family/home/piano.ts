/** Eight white keys, a few tunes that belong to everybody, and who comes to listen. */

import { Point } from "shared/carry/carryRules";
import { TraitId } from "shared/family/familyTypes";
import { GestureId } from "shared/family/home/gestures";
import { KEYS } from "shared/family/home/toyNews";

/** From one C to the next, in half steps. */
const STEPS: ReadonlyArray<number> = [0, 2, 4, 5, 7, 9, 11, 12];
export const KEY_NAMES: ReadonlyArray<string> = ["C", "D", "E", "F", "G", "A", "B", "C"];

/** How much faster the one recorded note has to run to become this one. */
export function pitchOf(key: number): number {
	return 2 ** (STEPS[math.clamp(key, 0, KEYS - 1)] / 12);
}

/** A key, and how long until the next one, in beats. */
type Note = readonly [number, number];
export interface Melody {
	readonly name: string;
	/** Seconds in a beat. */
	readonly beat: number;
	readonly notes: ReadonlyArray<Note>;
}

const [C, D, E, F, G, A] = [0, 1, 2, 3, 4, 5];
/** Verdi, 1851. Everybody knows it, and nobody knows from where. */
export const LESSON_TUNE: Melody = {
	name: "La donna è mobile",
	beat: 0.24,
	notes: [
		...([
			[E, 1],
			[E, 1],
			[E, 1],
			[G, 1.5],
			[F, 0.5],
			[D, 1],
			[D, 1],
			[D, 1],
			[D, 1],
			[F, 1.5],
			[E, 0.5],
			[C, 1],
		] as ReadonlyArray<Note>),
		...([
			[E, 1],
			[E, 1],
			[E, 1],
			[G, 1.5],
			[F, 0.5],
			[D, 1],
			[D, 1],
			[D, 1],
			[D, 1],
			[F, 1.5],
			[E, 0.5],
			[C, 2],
		] as ReadonlyArray<Note>),
	],
};

/** What the family plays when nobody asks. All of it older than anybody in the room. */
export const REPERTOIRE: ReadonlyArray<Melody> = [
	LESSON_TUNE,
	{
		name: "Ode to Joy",
		beat: 0.36,
		notes: [E, E, F, G, G, F, E, D, C, C, D, E, E, D, D].map(
			(key, index): Note => [key, index === 12 ? 1.5 : index === 13 ? 0.5 : index === 14 ? 2 : 1],
		),
	},
	{
		name: "Frère Jacques",
		beat: 0.34,
		notes: [C, D, E, C, C, D, E, C, E, F, G, E, F, G].map(
			(key, index): Note => [key, index === 10 || index === 13 ? 2 : 1],
		),
	},
	{
		name: "Oh! Susanna",
		beat: 0.19,
		notes: [C, D, E, G, G, A, G, E, C, D, E, E, D, C, D].map(
			(key, index): Note => [key, index < 2 ? 1 : index === 5 || index === 7 ? 1.5 : index === 14 ? 4 : 2],
		),
	},
];

/** When each note comes, in seconds from the start. Somebody who never learned it goes one key too far now and then. */
export function written({ beat, notes }: Melody, slips: (index: number) => boolean): Array<readonly [number, number]> {
	const out = new Array<readonly [number, number]>();
	let at = 0;
	notes.forEach(([key, beats], index) => {
		const plays = slips(index) ? (key + 1) % KEYS : key;
		out.push([at, plays]);
		at += beats * beat * (slips(index) ? 1.7 : 1);
	});
	return out;
}

/** Shows somebody the way through a tune. A wrong key is only a wrong key: the next one goes on waiting. */
export class Follower {
	private at = 0;

	constructor(private readonly melody: Melody) {}

	/** The key that comes next. */
	public wanted(): number {
		return this.melody.notes[this.at][0];
	}

	public share(): number {
		return this.at / this.melody.notes.size();
	}

	/** Returns whether that was the last one. Then it starts over. */
	public press(key: number): boolean {
		if (key !== this.wanted()) return false;
		this.at += 1;
		if (this.at < this.melody.notes.size()) return false;
		this.at = 0;
		return true;
	}
}

/** After this many keys it is no accident any more, and people come over. */
export const WORTH_HEARING = 4;
/** Somebody who stops for this long has finished. */
export const FALLS_SILENT = 7;
export const MOST_LISTENERS = 4;
/** Round the back of the stool, the best places first. */
export const AROUND_PIANO: ReadonlyArray<Point> = [
	{ x: 41.2, z: -84.6 },
	{ x: 34, z: -84.9 },
	{ x: 38.2, z: -87.8 },
	{ x: 34.6, z: -89 },
	{ x: 41.8, z: -88.9 },
];
export const PIANO: Point = { x: 37.6, z: -79.3 };
export const STOOL: Point = { x: 37.6, z: -82.3 };

/** How everybody listens. */
export const LISTENS: Record<TraitId, GestureId> = {
	...{ cautious: "nod", quick: "tap foot", steady: "nod", hothead: "pump", loyal: "clap", copycat: "play keys" },
	...{ loner: "think", grudge: "sulk", greedy: "count", showoff: "shimmy", scaredy: "sway", prankster: "conduct" },
	...{ chatterbox: "side step", sleepyhead: "sway" },
};

/** Who cannot stand music, the worst first. They come, they hear it, and they go. */
const NO_EAR: ReadonlyArray<TraitId> = ["grudge", "loner", "cautious", "sleepyhead", "greedy", "quick"];
export const LEAVES_SAYING: ReadonlyArray<string> = [
	"Is it broken, or is that the song?",
	"I've heard tyres make a nicer noise.",
	"I'll be outside. Listening to traffic.",
	"My grandmother's cat does that one.",
];

/** One of them at most, and only when somebody stays. */
export function noEarIn(
	listeners: ReadonlyArray<{ readonly id: number; readonly trait: TraitId }>,
): number | undefined {
	if (listeners.size() < 2) return undefined;
	for (const trait of NO_EAR) {
		const found = listeners.find((each) => each.trait === trait);
		if (found !== undefined) return found.id;
	}
	return undefined;
}
