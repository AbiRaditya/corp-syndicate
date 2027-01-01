/** What bodies do with the things at home: ways to sit, two hands on the keys, a full cup, and fists on leather. */

import { beat, Gesture, hold, once, round } from "shared/family/home/beats";

export type ToyMove =
	| "sit back"
	| "sit forward"
	| "sit tall"
	| "sit easy"
	| "at the keys"
	| "play keys"
	| "carry cup"
	| "work the bag"
	| "rattle the bag"
	| "toss paper"
	| "throw a switch"
	| "turn a wheel"
	| "crouch down"
	| "say cheese"
	| "shoulders in"
	| "two thumbs";

/** Leaning on both knees. Hips and knees stay as Roblox's own sitting has them. */
const ON_KNEES = {
	RightShoulder: [34, 0, 6],
	RightElbow: [58, 0, 0],
	LeftShoulder: [34, 0, -6],
	LeftElbow: [58, 0, 0],
} as const;
const OVER_KEYS = {
	RightShoulder: [44, 0, 6],
	RightElbow: [44, 0, 0],
	LeftShoulder: [44, 0, -6],
	LeftElbow: [44, 0, 0],
	Neck: [-12, 0, 0],
} as const;
const GUARDED = {
	RightShoulder: [58, 0, -12],
	RightElbow: [118, 0, 0],
	LeftShoulder: [66, 0, 12],
	LeftElbow: [104, 0, 0],
	Neck: [-8, 0, 0],
} as const;
/** Small, round and quick, in front of the face. */
const ROLLING = {
	RightShoulder: [96, 0, 30],
	RightElbow: [104, 0, 0],
	LeftShoulder: [96, 0, -30],
	LeftElbow: [104, 0, 0],
	Neck: [6, 0, 0],
} as const;

export const TOY_MOVES: Record<ToyMove, Gesture> = {
	"sit back": hold({
		Waist: [12, 0, 0],
		Neck: [-4, 0, 0],
		RightShoulder: [-8, 0, 62],
		RightElbow: [18, 0, 0],
		LeftShoulder: [26, 0, -4],
		LeftElbow: [34, 0, 0],
	}),
	"sit forward": hold({ ...ON_KNEES, Waist: [-20, 0, 0], Neck: [12, 0, 0] }),
	"sit tall": hold({
		Waist: [2, 0, 0],
		RightShoulder: [26, 0, 2],
		RightElbow: [30, 0, 0],
		LeftShoulder: [26, 0, -2],
		LeftElbow: [30, 0, 0],
	}),
	"sit easy": hold({
		Waist: [6, 10, 4],
		Neck: [0, -8, -4],
		RightShoulder: [30, 0, -18],
		RightElbow: [66, 0, 0],
		LeftShoulder: [22, 0, 14],
		LeftElbow: [72, 0, 0],
	}),
	"at the keys": hold(OVER_KEYS),
	"play keys": round(
		beat(0.2, { ...OVER_KEYS, RightShoulder: [50, 0, 12], RightElbow: [30, 0, 0], Waist: [-4, 6, 0] }),
		beat(0.2, { ...OVER_KEYS, LeftShoulder: [50, 0, -14], LeftElbow: [30, 0, 0], Waist: [-4, -4, 0] }),
		beat(0.2, { ...OVER_KEYS, RightShoulder: [50, 0, -2], RightElbow: [32, 0, 0], Neck: [-16, 0, 6] }),
		beat(0.2, { ...OVER_KEYS, LeftShoulder: [50, 0, 2], LeftElbow: [32, 0, 0], Neck: [-8, 0, -6] }),
	),
	/** Level, and with their eyes on it. */
	"carry cup": hold({ RightShoulder: [34, 0, -4], RightElbow: [72, 0, 0], Neck: [-8, 0, 0] }),
	"work the bag": round(
		beat(0.22, { ...GUARDED, LeftShoulder: [88, 0, 2], LeftElbow: [8, 0, 0], Waist: [-4, -22, 0] }),
		beat(0.2, GUARDED),
		beat(0.24, { ...GUARDED, RightShoulder: [90, 0, 2], RightElbow: [6, 0, 0], Waist: [-6, 30, 0] }),
		beat(0.44, { ...GUARDED, Waist: [-2, -8, 0] }),
	),
	"rattle the bag": round(
		beat(0.11, { ...ROLLING, RightShoulder: [110, 0, 20], RightElbow: [78, 0, 0] }),
		beat(0.11, { ...ROLLING, LeftShoulder: [110, 0, -20], LeftElbow: [78, 0, 0] }),
	),
	"toss paper": once(
		beat(0.3, { RightShoulder: [70, 0, 10], RightElbow: [128, 0, 0], Waist: [6, 10, 0], Neck: [8, 0, 0] }),
		beat(0.4, { RightShoulder: [124, 0, 6], RightElbow: [10, 0, 0], Waist: [-10, 0, 0], Neck: [4, 0, 0] }),
	),
	"throw a switch": once(
		beat(0.28, { RightShoulder: [92, 0, 4], RightElbow: [16, 0, 0] }),
		beat(0.22, { RightShoulder: [78, 0, 4], RightElbow: [26, 0, 0] }),
	),
	"turn a wheel": round(
		beat(0.26, {
			Waist: [-14, 12, 0],
			RightShoulder: [84, 0, 14],
			RightElbow: [24, 0, 0],
			LeftShoulder: [56, 0, -8],
		}),
		beat(0.26, {
			Waist: [-14, -12, 0],
			RightShoulder: [54, 0, 8],
			RightElbow: [34, 0, 0],
			LeftShoulder: [86, 0, 0],
		}),
	),
	"crouch down": hold(
		{
			Waist: [-26, 0, 0],
			Neck: [6, 0, 0],
			RightShoulder: [64, 0, 0],
			RightElbow: [20, 0, 0],
			RightHip: [88, 0, 0],
			RightKnee: [-112, 0, 0],
			LeftHip: [62, 0, 0],
			LeftKnee: [-118, 0, 0],
		},
		1.25,
	),

	// ── For the camera ──
	"say cheese": hold({
		RightShoulder: [6, 0, 38],
		RightElbow: [96, 0, -24],
		LeftShoulder: [4, 0, -8],
		Neck: [4, 0, 6],
		Waist: [2, 8, 0],
	}),
	"shoulders in": hold({
		RightShoulder: [52, 0, -26],
		RightElbow: [104, 0, 0],
		LeftShoulder: [44, 0, 28],
		LeftElbow: [110, 0, 0],
		Neck: [2, 0, 0],
	}),
	"two thumbs": hold({
		RightShoulder: [54, 0, 16],
		RightElbow: [86, 0, 0],
		LeftShoulder: [54, 0, -16],
		LeftElbow: [86, 0, 0],
		Neck: [6, 0, -4],
	}),
};
