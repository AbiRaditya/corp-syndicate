/**
 * Two closed fists, and a domino in one of them, or in neither. Everybody
 * gives themselves away with their whole body. Drawn for the right hand here;
 * the left one is the same in a mirror.
 */

import { TraitId } from "shared/family/familyTypes";
import { beat, EasePose, Gesture, hold, mirrored, once, round } from "shared/family/home/beats";

/** As the Boss sees it: 0 is on the left, which is their own right hand, 1 is on the right, and 2 is neither. */
export type Shown = 0 | 1 | 2;
export type TellId = `tell ${TraitId} ${Shown}`;

const FISTS: EasePose = {
	RightShoulder: [68, 0, 10],
	RightElbow: [24, 0, 0],
	LeftShoulder: [68, 0, -10],
	LeftElbow: [24, 0, 0],
	Neck: [-4, 0, 0],
};
/** Towards their own right hand. */
const RIGHT: EasePose["Neck"] = [-22, -30, 0];

/** What they do about their right hand, and what they do when there is nothing in either. */
const TELLS: Record<TraitId, readonly [Gesture, Gesture]> = {
	cautious: [
		round(beat(0.9, FISTS), beat(0.35, { ...FISTS, Neck: RIGHT })),
		round(beat(0.7, FISTS), beat(0.5, { ...FISTS, Neck: [0, 54, 0] })),
	],
	quick: [
		round(
			beat(0.7, { ...FISTS, RightShoulder: [84, 0, 4] }),
			beat(0.12, { ...FISTS, RightShoulder: [58, 0, -26], LeftShoulder: [58, 0, 26] }),
			beat(0.12, FISTS),
		),
		round(
			beat(0.12, { ...FISTS, RightShoulder: [58, 0, -26], LeftShoulder: [74, 0, 26] }),
			beat(0.12, { ...FISTS, RightShoulder: [74, 0, 26], LeftShoulder: [58, 0, -26] }),
		),
	],
	steady: [hold(FISTS), hold(FISTS)],
	hothead: [
		round(
			beat(0.07, { ...FISTS, RightShoulder: [76, 0, 6], RightElbow: [34, 0, 0], Waist: [-8, 0, 0] }),
			beat(0.07, { ...FISTS, RightShoulder: [66, 0, 14], RightElbow: [24, 0, 0], Waist: [-8, 0, 0] }),
		),
		round(
			beat(0.07, { ...FISTS, RightShoulder: [76, 0, 6], LeftShoulder: [62, 0, -14], Waist: [-8, 0, 0] }),
			beat(0.07, { ...FISTS, RightShoulder: [62, 0, 14], LeftShoulder: [76, 0, -6], Waist: [-8, 0, 0] }),
		),
	],
	loyal: [
		hold({
			...FISTS,
			RightShoulder: [84, 0, 0],
			RightElbow: [2, 0, 0],
			Waist: [-10, 12, 0],
			LeftElbow: [60, 0, 0],
		}),
		hold({ ...FISTS, Neck: [-30, 0, 12], RightElbow: [50, 0, 0], LeftElbow: [50, 0, 0] }),
	],
	copycat: [
		round(
			beat(0.8, FISTS),
			beat(0.6, { ...FISTS, RightShoulder: [86, 0, 4], RightElbow: [6, 0, 0], Neck: [0, 0, 16] }),
		),
		round(beat(0.8, { ...FISTS, Neck: [0, 0, 20] }), beat(0.8, { ...FISTS, Neck: [0, 0, -20] })),
	],
	loner: [
		hold({ ...FISTS, RightShoulder: [-8, 0, 14], RightElbow: [40, 0, 0], Waist: [0, 16, 0], Neck: [0, 30, 0] }),
		hold({
			RightShoulder: [-8, 0, 14],
			RightElbow: [40, 0, 0],
			LeftShoulder: [-8, 0, -14],
			LeftElbow: [40, 0, 0],
			Neck: [-6, 34, 0],
		}),
	],
	grudge: [
		// Left hand over, tapping the right one.
		round(
			beat(0.5, { ...FISTS, LeftShoulder: [66, 0, 36], LeftElbow: [44, 0, 0], Neck: [-12, 0, 0] }),
			beat(0.2, { ...FISTS, LeftShoulder: [80, 0, 36], LeftElbow: [44, 0, 0], Neck: [-12, 0, 0] }),
		),
		hold({ ...FISTS, Neck: [10, 0, 14], Waist: [8, 0, 0] }),
	],
	greedy: [
		hold({ ...FISTS, RightShoulder: [46, 0, -24], RightElbow: [122, 0, 0], Waist: [0, 18, 0], Neck: [-14, 0, 0] }),
		hold({ ...FISTS, RightShoulder: [-4, 0, 10], RightElbow: [54, 0, 0], Neck: [-28, -30, 0] }),
	],
	showoff: [
		round(
			beat(0.8, { ...FISTS, RightShoulder: [30, 0, 140], RightElbow: [14, 0, 0], Neck: [16, -26, 0] }),
			beat(0.4, { ...FISTS, RightShoulder: [40, 0, 112], RightElbow: [40, 0, 0], Neck: [10, -26, 0] }),
		),
		round(
			beat(0.8, { RightShoulder: [30, 0, 140], LeftShoulder: [30, 0, -140], Neck: [16, 0, 0] }),
			beat(0.4, { RightShoulder: [40, 0, 112], LeftShoulder: [40, 0, -112], Neck: [10, 0, 0] }),
		),
	],
	scaredy: [
		round(beat(0.08, { ...FISTS, Neck: RIGHT }, 0.1, 0.04), beat(0.08, { ...FISTS, Neck: RIGHT }, 0.1, -0.04)),
		round(
			beat(0.08, { ...FISTS, Neck: [-44, 0, 0] }, 0.1, 0.04),
			beat(0.08, { ...FISTS, Neck: [-44, 0, 0] }, 0.1, -0.04),
		),
	],
	prankster: [
		round(
			beat(0.14, { ...FISTS, RightShoulder: [78, 0, 22], Waist: [6, 0, 0], Neck: [10, 0, 10] }),
			beat(0.14, { ...FISTS, RightShoulder: [78, 0, -6], Waist: [-2, 0, 0], Neck: [4, 0, 10] }),
		),
		round(
			beat(0.16, { ...FISTS, Waist: [8, 0, 0], Neck: [18, 0, 0] }),
			beat(0.16, { ...FISTS, Waist: [-8, 0, 0], Neck: [4, 0, 0] }),
		),
	],
	chatterbox: [
		round(
			beat(0.4, { ...FISTS, Neck: [6, -34, 0] }),
			beat(0.3, { ...FISTS, Neck: [-10, -34, 0], RightShoulder: [76, 0, 10] }),
			beat(0.6, { ...FISTS, Neck: [4, 0, 10] }),
		),
		hold({ ...FISTS, Neck: [8, 26, 0], Waist: [4, 0, 0] }),
	],
	sleepyhead: [
		once(
			beat(1.2, { ...FISTS, Neck: [-20, 0, 8] }),
			beat(60, {
				...FISTS,
				RightShoulder: [30, 0, 8],
				RightElbow: [8, 0, 0],
				Neck: [-36, 0, 12],
				Waist: [-8, 0, 0],
			}),
		),
		once(
			beat(1.2, { ...FISTS, Neck: [-20, 0, 8] }),
			beat(60, { RightShoulder: [6, 0, 4], LeftShoulder: [6, 0, -4], Neck: [-38, 0, 12], Waist: [-10, 0, 0] }),
		),
	],
};

export function tellId(trait: TraitId, shown: Shown): TellId {
	return `tell ${trait} ${shown}`;
}

/** All of them, by name. */
export function tellGestures(): Record<TellId, Gesture> {
	const out = {} as Record<TellId, Gesture>;
	for (const [trait, [right, neither]] of pairs(TELLS)) {
		out[tellId(trait, 0)] = right;
		out[tellId(trait, 1)] = mirrored(right);
		out[tellId(trait, 2)] = neither;
	}
	return out;
}
