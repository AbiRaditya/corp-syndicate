/**
 * What a face looks like at one moment, in a handful of numbers, and where that
 * puts the 18 bones of the mesh that is drawn over every painted face. No
 * engine calls. The mesh itself is made by face_rig.py, outside this repository.
 */

/** 0 everywhere is the face somebody was born with. Left and right are their own. */
export interface FacePose {
	/** The inner end, the middle and the outer end of both brows: -1 is down, 1 is up. */
	readonly browIn: number;
	readonly browMid: number;
	readonly browOut: number;
	/** Their left brow goes up and the right one down, or the other way round. */
	readonly browTilt: number;
	/** The upper lids: 0 is open, 1 is shut. Below 0 is wide open. */
	readonly shut: number;
	/** The lower lids, up into the eye: 0 to 1. */
	readonly squint: number;
	/** As much more of both, for their left eye only. */
	readonly wink: number;
	/** Where the eyes look: -1 to 1, to their left and up. */
	readonly lookX: number;
	readonly lookY: number;
	/** The corners of the mouth: -1 is down, 1 is up. */
	readonly smile: number;
	/** And how far apart they are: -1 is pursed, 1 is stretched. */
	readonly wide: number;
	/** The jaw: 0 is shut, 1 is as far as it goes. */
	readonly open: number;
	/** The upper lip, up towards the nose: 0 to 1. */
	readonly lip: number;
	/** How much of the open mouth the upper teeth fill: 0 to 1. */
	readonly teeth: number;
	/** And the tongue, from below. */
	readonly tongue: number;
	/** One corner higher than the other. 1 is their left. */
	readonly skew: number;
}
export type Channel = keyof FacePose;

export const AT_REST: FacePose = {
	browIn: 0,
	browMid: 0,
	browOut: 0,
	browTilt: 0,
	shut: 0,
	squint: 0,
	wink: 0,
	lookX: 0,
	lookY: 0,
	smile: 0,
	wide: 0,
	open: 0,
	lip: 0,
	teeth: 0,
	tongue: 0,
	skew: 0,
};
export const CHANNELS = [
	"browIn",
	"browMid",
	"browOut",
	"browTilt",
	"shut",
	"squint",
	"wink",
	"lookX",
	"lookY",
	"smile",
	"wide",
	"open",
	"lip",
	"teeth",
	"tongue",
	"skew",
] as const satisfies ReadonlyArray<Channel>;

/** Only what differs from a face at rest. */
export function face(pose: Partial<FacePose>): FacePose {
	return { ...AT_REST, ...pose };
}

export function mixFaces(from: FacePose, to: FacePose, share: number): FacePose {
	const out = { ...from } as Record<Channel, number>;
	for (const channel of CHANNELS) out[channel] = from[channel] + (to[channel] - from[channel]) * share;
	return out;
}

/** What belongs to one face: how tall an eye is, and how wide half the mouth is, in studs. As in faces.py. */
export interface FaceShape {
	readonly eye: number;
	readonly mouth: number;
}
const SHAPES: Record<string, FaceShape> = {
	young: { eye: 0.145, mouth: 0.15 },
	capo: { eye: 0.15, mouth: 0.11 },
	iris: { eye: 0.15, mouth: 0.155 },
	rival: { eye: 0.14, mouth: 0.205 },
	boss: { eye: 0.155, mouth: 0.19 },
};
export function shapeOf(id: string | undefined): FaceShape {
	return SHAPES[id ?? ""] ?? SHAPES.young;
}

/** How far a bone is from where it was born, in studs: to their own left, and up. */
export type Moved = readonly [left: number, up: number];
export type BoneName =
	| `${"BrowIn" | "BrowMid" | "BrowOut" | "LidUp" | "LidLow" | "Eye"}${"L" | "R"}`
	| "MouthL"
	| "MouthR"
	| "LipUp"
	| "LipLow"
	| "Teeth"
	| "Tongue";

/** What 1 means for each of them, in studs. */
const BROW = 0.075;
/** Brows that frown also move together. */
const FURROW = 0.022;
const LOOK_ACROSS = 0.036;
const LOOK_UP = 0.024;
/** What stays to be seen of an eye that is shut: a line. */
const SHUT_LINE = 0.024;
/** The ends of a shut eye hang a little above its middle. Laughing, they are well below it. */
const SLEEPS = 0.03;
const BEAMS = -0.3;
const CORNER = 0.07;
const SKEW = 0.05;
const STRETCH = 0.42;
const JAW = 0.19;
const LIP = 0.035;
/** A smile also pulls the middle down, and a sad mouth pushes it up. */
const BEND = 0.022;

export function bonesOf(pose: FacePose, { eye, mouth }: FaceShape): Record<BoneName, Moved> {
	const out = {} as Record<BoneName, Moved>;
	const look: Moved = [math.clamp(pose.lookX, -1, 1) * LOOK_ACROSS, math.clamp(pose.lookY, -1, 1) * LOOK_UP];
	for (const side of ["L", "R"] as const) {
		const way = side === "L" ? 1 : -1;
		const tilt = pose.browTilt * way;
		out[`BrowIn${side}`] = [-way * FURROW * math.max(0, -pose.browIn), (pose.browIn + tilt * 0.35) * BROW];
		out[`BrowMid${side}`] = [0, (pose.browMid + tilt * 0.7) * BROW];
		out[`BrowOut${side}`] = [0, (pose.browOut + tilt * 0.55) * BROW];
		const more = side === "L" ? pose.wink : 0;
		const shut = math.clamp(pose.shut + more, -0.3, 1);
		const squint = math.clamp(pose.squint + more * 0.25, 0, 1);
		// Both lids stop before they meet, so that a shut eye is still a line.
		const travel = eye - SHUT_LINE;
		const down = shut * travel * (1 - squint * 0.35);
		const up = math.min(squint * travel, travel - math.max(0, down));
		out[`LidUp${side}`] = [look[0], look[1] - down];
		out[`LidLow${side}`] = [look[0], look[1] + up];
		// As much as the middle of the eye moves, and then the bend.
		const bend = math.max(0, shut) ** 3 * SLEEPS + squint ** 3 * BEAMS * (1 - math.max(0, shut));
		out[`Eye${side}`] = [look[0], look[1] + (up - down) / 2 + bend];
	}
	const wide = pose.wide * mouth * STRETCH;
	const corner = pose.smile * CORNER - math.max(0, pose.open) * 0.03;
	out.MouthL = [wide, corner + pose.skew * SKEW];
	out.MouthR = [-wide, corner - pose.skew * SKEW];
	const middle = pose.skew * 0.02;
	const open = math.max(0, pose.open) * JAW;
	const upper = pose.lip * LIP - pose.smile * BEND;
	out.LipUp = [middle, upper];
	out.LipLow = [middle, upper - open - pose.lip * LIP];
	const gap = out.LipLow[1] - upper;
	out.Teeth = [middle, upper + gap * math.clamp(pose.teeth, 0, 1)];
	out.Tongue = [middle, out.LipLow[1] - gap * math.clamp(pose.tongue, 0, 1)];
	return out;
}
