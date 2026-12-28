/** How the people in Sal's diner hold themselves. Angles as in shared/family/style: a positive x swings a limb forward. */

import { Pose, Rgb } from "shared/family/style";
import { Pocket, Ruse, Seat, Tell } from "shared/jobs/sting";

export type Limb =
	| "Head"
	| "RightUpperArm"
	| "RightLowerArm"
	| "LeftUpperArm"
	| "LeftLowerArm"
	| "RightUpperLeg"
	| "RightLowerLeg"
	| "LeftUpperLeg"
	| "LeftLowerLeg";
export type BodyPose = Pose & Partial<Record<Limb, Rgb>>;

const LIMBS: ReadonlyArray<Limb> = [
	"Head",
	"RightUpperArm",
	"RightLowerArm",
	"LeftUpperArm",
	"LeftLowerArm",
	"RightUpperLeg",
	"RightLowerLeg",
	"LeftUpperLeg",
	"LeftLowerLeg",
];
const STILL: Rgb = [0, 0, 0];

const SITTING: BodyPose = {
	RightUpperLeg: [90, 0, 0],
	RightLowerLeg: [-90, 0, 0],
	LeftUpperLeg: [90, 0, 0],
	LeftLowerLeg: [-90, 0, 0],
};
/** Both hands on the table. */
export const SEATED: BodyPose = {
	...SITTING,
	RightUpperArm: [35, 0, 0],
	RightLowerArm: [55, 0, -10],
	LeftUpperArm: [35, 0, 0],
	LeftLowerArm: [55, 0, 10],
};
export const UPRIGHT: BodyPose = { RightUpperArm: [0, 0, 6], LeftUpperArm: [0, 0, -6] };
export const HANDS_UP: BodyPose = {
	RightUpperArm: [0, 0, 130],
	RightLowerArm: [0, 0, 40],
	LeftUpperArm: [0, 0, -130],
	LeftLowerArm: [0, 0, -40],
};
export const REACH_OUT: BodyPose = { RightUpperArm: [80, 0, 0], RightLowerArm: [15, 0, 0], LeftUpperArm: [0, 0, -6] };
export const SHOUT: BodyPose = {
	RightUpperArm: [105, 0, -15],
	RightLowerArm: [60, 0, -30],
	LeftUpperArm: [105, 0, 15],
	LeftLowerArm: [60, 0, 30],
	Head: [12, 0, 0],
};

/** A hand flat on the other side of the chest: the right one for orange, the left one for blue. */
const TOUCH: Record<Pocket, BodyPose> = {
	orange: { RightUpperArm: [70, 0, -60], RightLowerArm: [0, 0, -15] },
	blue: { LeftUpperArm: [70, 0, 60], LeftLowerArm: [0, 0, 15] },
};
const WAVING: BodyPose = { RightUpperArm: [0, 0, 160], RightLowerArm: [0, 0, 15] };
const HIDING: BodyPose = {
	RightUpperArm: [115, 0, -20],
	RightLowerArm: [55, 0, -40],
	LeftUpperArm: [115, 0, 20],
	LeftLowerArm: [55, 0, 40],
	Head: [-20, 0, 0],
};

/** What a scare does to one man. After a shout he is on his feet and looks round at the door. */
export function reaction(ruse: Ruse, tell: Tell, seat: Seat, seated: boolean): BodyPose {
	const base = seated ? SEATED : UPRIGHT;
	if (tell === "none") return { ...base, ...(ruse === "till" ? WAVING : HIDING) };
	const pose: BodyPose = { ...base, ...TOUCH[tell] };
	return ruse === "till" ? pose : { ...pose, Head: [0, seat === "west" ? -70 : 70, 0] };
}

const STRIDES_PER_SECOND = 1.7;
/** Legs and arms in turn, wider when he runs. */
export function stride(seconds: number, running: boolean): BodyPose {
	const swing = math.sin(seconds * STRIDES_PER_SECOND * (running ? 1.6 : 1) * math.pi) * (running ? 48 : 26);
	const elbow = running ? 80 : 15;
	const knee = running ? 50 : 20;
	return {
		RightUpperLeg: [swing, 0, 0],
		LeftUpperLeg: [-swing, 0, 0],
		RightLowerLeg: [swing < 0 ? -knee : -8, 0, 0],
		LeftLowerLeg: [swing > 0 ? -knee : -8, 0, 0],
		RightUpperArm: [-swing, 0, 4],
		LeftUpperArm: [swing, 0, -4],
		RightLowerArm: [elbow, 0, 0],
		LeftLowerArm: [elbow, 0, 0],
	};
}

/** Part of the way from one pose to another. */
export function between(from: BodyPose, to: BodyPose, share: number): BodyPose {
	const out: BodyPose = {};
	for (const limb of LIMBS) {
		const [a, b] = [from[limb] ?? STILL, to[limb] ?? STILL];
		const at = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * share;
		out[limb] = [at(0), at(1), at(2)];
	}
	return out;
}
