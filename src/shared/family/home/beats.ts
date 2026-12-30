/** What a gesture is made of. The gestures themselves are in gestures.ts, antics.ts and tells.ts. */

import { FightPose } from "shared/combat/poses";

type Turn = readonly [number, number, number];
export type LegJoint = "LeftHip" | "LeftKnee" | "RightHip" | "RightKnee";
export const LEG_JOINTS: ReadonlyArray<LegJoint> = ["LeftHip", "LeftKnee", "RightHip", "RightKnee"];
export type EasePose = FightPose & Partial<Record<LegJoint, Turn>>;

export interface Beat {
	readonly pose: EasePose;
	readonly seconds: number;
	/** How far the whole body sinks, in studs. Up when it is negative. */
	readonly low?: number;
	/** How far the whole body moves to its right, in studs. */
	readonly side?: number;
}

export interface Gesture {
	readonly beats: ReadonlyArray<Beat>;
	/** Goes round and round until something else comes along. */
	readonly loops?: boolean;
}

export const beat = (seconds: number, pose: EasePose, low?: number, side?: number): Beat => ({
	pose,
	seconds,
	low,
	side,
});
export const hold = (pose: EasePose, low?: number): Gesture => ({ beats: [beat(1, pose, low)], loops: true });
/** Once through, and then back to how they stand. */
export const once = (...beats: ReadonlyArray<Beat>): Gesture => ({ beats });
export const round = (...beats: ReadonlyArray<Beat>): Gesture => ({ beats, loops: true });

/** Both hands in front of them, busy with something small. */
export const HANDS: EasePose = {
	Neck: [-20, 0, 0],
	RightShoulder: [38, 0, -14],
	RightElbow: [82, 0, 0],
	LeftShoulder: [38, 0, 14],
	LeftElbow: [82, 0, 0],
};
export const CROSSED: EasePose = {
	RightShoulder: [44, 0, -30],
	RightElbow: [96, 0, 0],
	LeftShoulder: [34, 0, 30],
	LeftElbow: [104, 0, 0],
};
/** Knees bent this far, the body has to sink by about 0.35. */
export const KNEES: EasePose = {
	RightHip: [34, 0, 0],
	RightKnee: [-62, 0, 0],
	LeftHip: [34, 0, 0],
	LeftKnee: [-62, 0, 0],
};
/** Down on one knee. */
export const KNEELING: EasePose = {
	RightHip: [78, 0, 0],
	RightKnee: [-88, 0, 0],
	LeftHip: [-6, 0, 0],
	LeftKnee: [-92, 0, 0],
};

const OTHER_SIDE: ReadonlyArray<readonly [keyof EasePose, keyof EasePose]> = [
	["RightShoulder", "LeftShoulder"],
	["RightElbow", "LeftElbow"],
	["RightHip", "LeftHip"],
	["RightKnee", "LeftKnee"],
	["Waist", "Waist"],
	["Neck", "Neck"],
];

/** The same, seen in a mirror. */
export function mirrored({ beats, loops }: Gesture): Gesture {
	return {
		loops,
		beats: beats.map(({ pose, seconds, low, side }) => {
			const out: Partial<Record<keyof EasePose, Turn>> = {};
			for (const [a, b] of OTHER_SIDE) {
				const [left, right] = [pose[a], pose[b]];
				if (left !== undefined) out[b] = [left[0], -left[1], -left[2]];
				if (right !== undefined) out[a] = [right[0], -right[1], -right[2]];
			}
			return beat(seconds, out, low, side !== undefined ? -side : undefined);
		}),
	};
}
