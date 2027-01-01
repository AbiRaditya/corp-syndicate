/** Where people spend their free time in the pool hall. */

import { FamilyState, Recruit } from "shared/family/familyTypes";

export type Prop =
	| "cue"
	| "paper"
	| "cup"
	| "pad"
	| "dart"
	| "handset"
	| "chalk"
	| "can"
	| "rag"
	| "brush"
	| "card"
	| "domino"
	| "domino left"
	| "none";
/** What a place is good for. "watch" looks at the front door, and "corner" is away from everybody. */
export type SpotKind =
	| "table"
	| "piano"
	| "bag"
	| "speed bag"
	| "bin"
	| "counter"
	| "portraits"
	| "till"
	| "safe"
	| "bench"
	| "watch"
	| "corner"
	| "pace"
	| "jukebox"
	| "game"
	| "darts"
	| "coffee"
	| "phone"
	| "board"
	| "plant"
	| "behind"
	| "window"
	| "front"
	| "back";

export interface Activity {
	readonly id: string;
	readonly x: number;
	readonly z: number;
	/** Which way they look, in degrees: 0 is down the hall towards the road's far end, 90 is towards the back wall. */
	readonly facing: number;
	readonly seated?: boolean;
	readonly prop: Prop;
}

export interface HallSpot extends Activity {
	readonly kind: SpotKind;
}

/** Side by side with a table, a machine or a counter, never in anyone's way. */
export const HALL_SPOTS: ReadonlyArray<HallSpot> = [
	{ id: "table near", kind: "table", x: 51.6, z: -88, facing: -90, prop: "cue" },
	{ id: "table far", kind: "table", x: 42.4, z: -90.5, facing: 90, prop: "cue" },
	{ id: "table back", kind: "table", x: 65.6, z: -88, facing: -90, prop: "cue" },
	{ id: "table end", kind: "table", x: 61, z: -95.6, facing: 180, prop: "cue" },
	{ id: "piano", kind: "piano", x: 37.6, z: -82.3, facing: 180, seated: true, prop: "none" },
	{ id: "counter", kind: "counter", x: 49, z: -130, facing: 0, prop: "cup" },
	{ id: "counter right", kind: "coffee", x: 52.6, z: -130, facing: 0, prop: "cup" },
	{ id: "portraits", kind: "portraits", x: 80.6, z: -96, facing: -90, prop: "none" },
	{ id: "portraits left", kind: "portraits", x: 80.6, z: -88, facing: -90, prop: "none" },
	{ id: "till", kind: "till", x: 46, z: -121, facing: -54, prop: "none" },
	{ id: "safe", kind: "safe", x: 77, z: -107, facing: 90, prop: "none" },
	{ id: "watch", kind: "watch", x: 72, z: -113, facing: -101, prop: "none" },
	{ id: "watch left", kind: "watch", x: 72, z: -101, facing: -83, prop: "none" },
	{ id: "corner", kind: "corner", x: 80, z: -131, facing: -45, prop: "none" },
	{ id: "corner left", kind: "corner", x: 81, z: -121, facing: 90, prop: "none" },
	{ id: "pace one", kind: "pace", x: 58, z: -119, facing: 90, prop: "none" },
	{ id: "pace two", kind: "pace", x: 72, z: -122, facing: -90, prop: "none" },
	{ id: "jukebox", kind: "jukebox", x: 37.4, z: -96.2, facing: -90, prop: "none" },
	{ id: "dance left", kind: "jukebox", x: 41.4, z: -98.6, facing: -90, prop: "none" },
	{ id: "dance right", kind: "jukebox", x: 38.6, z: -92.4, facing: -120, prop: "none" },
	{ id: "game west", kind: "game", x: 60.4, z: -113, facing: 90, prop: "none" },
	{ id: "game east", kind: "game", x: 67.6, z: -113, facing: -90, prop: "none" },
	{ id: "game south", kind: "game", x: 64, z: -116.6, facing: 180, prop: "none" },
	{ id: "darts", kind: "darts", x: 75.4, z: -116.6, facing: 90, prop: "dart" },
	{ id: "phone", kind: "phone", x: 56, z: -131.6, facing: 0, prop: "handset" },
	{ id: "board", kind: "board", x: 54, z: -81, facing: 180, prop: "chalk" },
	{ id: "plant", kind: "plant", x: 78.6, z: -126, facing: 90, prop: "can" },
	{ id: "behind the plant", kind: "behind", x: 82, z: -128.8, facing: 180, prop: "none" },
	{ id: "window", kind: "window", x: 35, z: -90, facing: -90, prop: "none" },
	{ id: "front door", kind: "front", x: 40.4, z: -112.4, facing: -45, prop: "none" },
	{ id: "back door", kind: "back", x: 63, z: -126.6, facing: 20, prop: "none" },
	{ id: "bin", kind: "bin", x: 40.5, z: -126.5, facing: -53, prop: "none" },
	// Out in the yard, to the right of the back door.
	{ id: "bag", kind: "bag", x: 79.6, z: -144.6, facing: 180, prop: "none" },
	{ id: "speed bag", kind: "speed bag", x: 82.5, z: -149.6, facing: 90, prop: "none" },
];
/** For anyone who should be sitting down. */
export const BENCH: ReadonlyArray<HallSpot> = [
	{ id: "bench left", kind: "bench", x: 70, z: -79.9, facing: 0, seated: true, prop: "paper" },
	{ id: "bench middle", kind: "bench", x: 74, z: -79.9, facing: 0, seated: true, prop: "cup" },
	{ id: "bench right", kind: "bench", x: 78, z: -79.9, facing: 0, seated: true, prop: "paper" },
];
/** And for anyone who likes to. Beside the piano. */
export const LISTENERS: ReadonlyArray<HallSpot> = [
	{ id: "chair one", kind: "bench", x: 43.6, z: -79.9, facing: 0, seated: true, prop: "cup" },
	{ id: "chair two", kind: "bench", x: 46.8, z: -79.9, facing: 0, seated: true, prop: "paper" },
];
/** Two people going through it one more time. */
export const LESSON: readonly [Activity, Activity] = [
	{ id: "lesson mentor", x: 66.4, z: -104, facing: 90, prop: "pad" },
	{ id: "lesson rookie", x: 71, z: -104, facing: -90, prop: "none" },
];
/** The room itself, from wall to wall. */
export const HALL = { x0: 32, x1: 84, z0: -135, z1: -78 };
/** Where people hit things, out of everybody's way. */
export const YARD_CORNER = { x0: 75, x1: 86, z0: -154, z1: -137 };
/** Just inside the front door. */
export const ENTRANCE = { x: 34, z: -106 };
export const MOST_AT_HOME = 7;
const MOST_FREE = 5;

export interface Placed {
	readonly recruit: Recruit;
	/** Where they have to be. Missing for whoever may choose. */
	readonly at?: Activity;
}

/** Who is about. Anyone on duty is at their post, and nobody stands in for someone who has fallen. */
export function whoIsAbout(state: FamilyState): Array<Placed> {
	const out = new Array<Placed>();
	const about = state.recruits.filter((each) => each.fellAt === undefined);
	const resting = about.filter((each) => each.injury > 0);
	resting.forEach((recruit, index) => {
		const at = BENCH[index];
		if (at !== undefined) out.push({ recruit, at });
	});
	const pupils = about.filter((each) => each.injury === 0 && each.assignment === "training");
	pupils.forEach((recruit, index) => {
		const at = LESSON[index];
		if (at !== undefined) out.push({ recruit, at });
	});
	const free = about.filter((each) => each.injury === 0 && each.assignment === "reserve");
	free.forEach((recruit, index) => {
		if (index < MOST_FREE && out.size() < MOST_AT_HOME) out.push({ recruit });
	});
	return out;
}
