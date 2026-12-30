/** Small gestures that show who somebody is. Only ever drawn when a body has nothing better to do. */

import { FightPose } from "shared/combat/poses";

export type Mood = "startled" | "cheering" | "dozing" | "posing" | "sneaking" | "chatting";

export const MOODS: Record<Mood, FightPose> = {
	startled: {
		Waist: [14, 0, 0],
		Neck: [10, 0, 0],
		RightShoulder: [118, 0, -16],
		RightElbow: [96, 0, 0],
		LeftShoulder: [118, 0, 16],
		LeftElbow: [96, 0, 0],
	},
	cheering: {
		Waist: [10, 0, 0],
		Neck: [12, 0, 0],
		RightShoulder: [168, 0, 18],
		RightElbow: [14, 0, 0],
		LeftShoulder: [168, 0, -18],
		LeftElbow: [14, 0, 0],
	},
	dozing: {
		Waist: [-14, 0, 5],
		Neck: [-38, 0, 14],
		RightShoulder: [4, 0, 4],
		RightElbow: [8, 0, 0],
		LeftShoulder: [4, 0, -4],
		LeftElbow: [8, 0, 0],
	},
	posing: {
		Waist: [8, 26, 0],
		Neck: [8, -20, 0],
		RightShoulder: [30, 0, 62],
		RightElbow: [112, 0, -30],
		LeftShoulder: [112, 0, -60],
		LeftElbow: [104, 0, 0],
	},
	sneaking: {
		Waist: [-34, 0, 0],
		Neck: [28, 0, 0],
		RightShoulder: [62, 0, -8],
		RightElbow: [104, 0, 0],
		LeftShoulder: [62, 0, 8],
		LeftElbow: [104, 0, 0],
	},
	chatting: {
		Waist: [0, 12, 0],
		RightShoulder: [46, 0, 22],
		RightElbow: [74, 0, 0],
		LeftShoulder: [30, 0, -18],
		LeftElbow: [60, 0, 0],
	},
};

export function isMood(value: unknown): value is Mood {
	return typeIs(value, "string") && value in MOODS;
}
