/** Where people spend their free time in the pool hall. */

import { FamilyState, Recruit } from "shared/family/familyTypes";

export type Prop = "cue" | "paper" | "cup" | "pad" | "none";

export interface Activity {
	readonly id: string;
	readonly x: number;
	readonly z: number;
	/** Which way they look, in degrees: 0 is down the hall towards the road's far end, 90 is towards the back wall. */
	readonly facing: number;
	readonly seated?: boolean;
	readonly prop: Prop;
}

/** Side by side with a table, a machine or a counter, never in anyone's way. */
export const ACTIVITIES: ReadonlyArray<Activity> = [
	{ id: "table near", x: 53, z: -88, facing: -90, prop: "cue" },
	{ id: "table far", x: 41.2, z: -90.5, facing: 90, prop: "cue" },
	{ id: "counter", x: 49, z: -130, facing: 0, prop: "cup" },
	{ id: "arcade", x: 39.4, z: -83.4, facing: 180, prop: "none" },
	{ id: "portraits", x: 80.6, z: -96, facing: 90, prop: "none" },
];
/** For anyone who should be sitting down. */
export const BENCH: ReadonlyArray<Activity> = [
	{ id: "bench left", x: 70, z: -79.9, facing: 0, seated: true, prop: "paper" },
	{ id: "bench middle", x: 74, z: -79.9, facing: 0, seated: true, prop: "cup" },
	{ id: "bench right", x: 78, z: -79.9, facing: 0, seated: true, prop: "paper" },
];
/** Two people going through it one more time. */
export const LESSON: readonly [Activity, Activity] = [
	{ id: "lesson mentor", x: 66.4, z: -100, facing: 90, prop: "pad" },
	{ id: "lesson rookie", x: 71, z: -100, facing: -90, prop: "none" },
];
export const MOST_AT_HOME = 7;

export interface Placed {
	readonly recruit: Recruit;
	readonly at: Activity;
}

/** Who is about, and where. Anyone on duty is at their post, and nobody stands in for someone who has fallen. */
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
		const at = ACTIVITIES[index];
		if (at !== undefined && out.size() < MOST_AT_HOME) out.push({ recruit, at });
	});
	return out;
}
