/**
 * Everything people do with their hands, their heads and their feet when they
 * are at ease. A gesture is a row of held poses, and the body eases from one to
 * the next, as in a fight. It is only ever drawn on each player's own screen.
 */

import { Mood, MOODS } from "shared/combat/moods";
import { HOLLERS, LULLS, NODS_OFF } from "shared/combat/poses";
import { ANTICS, Antic } from "shared/family/home/antics";
import { Beat, beat, CROSSED, EasePose, Gesture, HANDS, hold, KNEES, once, round } from "shared/family/home/beats";
import { tellGestures, TellId } from "shared/family/home/tells";

export type GestureId =
	| Mood
	| Antic
	| TellId
	| "nod"
	| "wave"
	| "salute"
	| "tip hat"
	| "bow"
	| "point"
	| "shrug"
	| "open arms"
	| "chin up"
	| "laugh"
	| "clap"
	| "slump"
	| "stamp"
	| "drum"
	| "sway"
	| "twist"
	| "pump"
	| "aim dart"
	| "throw"
	| "line up"
	| "shoot"
	| "thump"
	| "play"
	| "play two"
	| "sip"
	| "wipe"
	| "count"
	| "phone"
	| "write"
	| "water"
	| "peek"
	| "look round"
	| "straighten"
	| "measure"
	| "tie"
	| "read"
	| "tinker"
	| "hum"
	| "stretch"
	| "nudge"
	| "hide"
	| "sulk"
	| "offer"
	| "fists"
	| "think"
	| "reach"
	| "peer"
	| "twirl"
	| "place"
	| "lull"
	| "nod off"
	| "holler"
	| "ring";

const AT_TABLE: EasePose = {
	Waist: [-34, 18, 0],
	Neck: [22, -14, 0],
	LeftShoulder: [78, 0, 6],
	LeftElbow: [8, 0, 0],
	RightShoulder: [-18, 0, 14],
	RightElbow: [96, 0, 0],
};
const AT_EAR: EasePose = { RightShoulder: [58, 0, 34], RightElbow: [142, 0, 0], Neck: [0, 0, -10] };
const DART: EasePose = { Waist: [2, 24, 0], RightShoulder: [84, 0, 8], RightElbow: [124, 0, 0] };

export const GESTURES: Record<GestureId, Gesture> = {
	...ANTICS,
	...tellGestures(),
	startled: hold(MOODS.startled),
	cheering: hold(MOODS.cheering),
	dozing: hold(MOODS.dozing),
	posing: hold(MOODS.posing),
	sneaking: hold(MOODS.sneaking),
	chatting: round(
		beat(0.7, MOODS.chatting),
		beat(0.5, { ...MOODS.chatting, RightShoulder: [66, 0, 30], RightElbow: [52, 0, 0], Neck: [6, -10, 0] }),
		beat(0.6, { ...MOODS.chatting, LeftShoulder: [58, 0, -26], LeftElbow: [44, 0, 0], Neck: [0, 12, 0] }),
	),

	// ── Hello ──
	nod: once(beat(0.22, { Neck: [-20, 0, 0] }), beat(0.18, { Neck: [6, 0, 0] }), beat(0.3, { Neck: [-14, 0, 0] })),
	wave: once(
		beat(0.28, { RightShoulder: [30, 0, 118], RightElbow: [36, 0, 0] }),
		beat(0.22, { RightShoulder: [30, 0, 146], RightElbow: [10, 0, 0] }),
		beat(0.22, { RightShoulder: [30, 0, 112], RightElbow: [40, 0, 0] }),
		beat(0.22, { RightShoulder: [30, 0, 146], RightElbow: [10, 0, 0] }),
	),
	salute: once(
		beat(0.5, { RightShoulder: [74, 0, 38], RightElbow: [126, 0, 0], Neck: [4, 0, 0] }),
		beat(0.35, { RightShoulder: [84, 0, 34], RightElbow: [62, 0, 0], Neck: [-6, 0, 0] }),
	),
	"tip hat": once(
		beat(0.35, { RightShoulder: [98, 0, 24], RightElbow: [130, 0, 0], Neck: [-8, 0, 0] }),
		beat(0.45, { RightShoulder: [98, 0, 24], RightElbow: [112, 0, 0], Neck: [-26, 0, 0] }),
	),
	bow: once(
		beat(0.5, {
			Waist: [-52, 0, 0],
			Neck: [-10, 0, 0],
			RightShoulder: [30, 0, -34],
			RightElbow: [90, 0, 0],
			LeftShoulder: [-20, 0, -58],
			LeftElbow: [10, 0, 0],
		}),
		beat(0.5, { Waist: [6, 0, 0], RightShoulder: [30, 0, 64], LeftShoulder: [30, 0, -64] }),
	),
	point: once(beat(1.1, { RightShoulder: [86, 0, 4], RightElbow: [6, 0, 0], Neck: [4, 0, 0] })),
	shrug: once(
		beat(0.7, {
			RightShoulder: [16, 0, 34],
			RightElbow: [84, 0, 40],
			LeftShoulder: [16, 0, -34],
			LeftElbow: [84, 0, -40],
			Neck: [0, 0, 14],
		}),
	),
	"open arms": once(
		beat(0.8, { Waist: [8, 0, 0], RightShoulder: [58, 0, 58], LeftShoulder: [58, 0, -58], Neck: [8, 0, 0] }),
	),
	"chin up": once(beat(0.5, { Neck: [20, 0, 0], Waist: [4, 0, 0] })),

	// ── How they feel ──
	laugh: once(
		beat(0.2, { Waist: [10, 0, 0], Neck: [20, 0, 0], LeftShoulder: [34, 0, 22], LeftElbow: [92, 0, 0] }),
		beat(0.2, { Waist: [-8, 0, 0], Neck: [6, 0, 0], LeftShoulder: [34, 0, 22], LeftElbow: [92, 0, 0] }),
		beat(0.2, { Waist: [10, 0, 0], Neck: [20, 0, 0], LeftShoulder: [34, 0, 22], LeftElbow: [92, 0, 0] }),
		beat(0.3, { Waist: [-10, 0, 0], Neck: [4, 0, 0], LeftShoulder: [34, 0, 22], LeftElbow: [92, 0, 0] }),
	),
	clap: round(
		beat(0.16, {
			RightShoulder: [62, 0, -20],
			LeftShoulder: [62, 0, 20],
			RightElbow: [50, 0, 0],
			LeftElbow: [50, 0, 0],
		}),
		beat(0.16, {
			RightShoulder: [62, 0, 8],
			LeftShoulder: [62, 0, -8],
			RightElbow: [50, 0, 0],
			LeftElbow: [50, 0, 0],
		}),
	),
	slump: once(
		beat(1.6, { Waist: [-20, 0, 0], Neck: [-30, 0, 0], RightShoulder: [-4, 0, 0], LeftShoulder: [-4, 0, 0] }),
	),
	stamp: once(
		beat(0.2, {
			RightHip: [46, 0, 0],
			RightKnee: [-60, 0, 0],
			RightShoulder: [20, 0, 20],
			RightElbow: [90, 0, 0],
			LeftElbow: [90, 0, 0],
		}),
		beat(0.24, {
			RightHip: [0, 0, 0],
			RightKnee: [0, 0, 0],
			RightElbow: [100, 0, 0],
			LeftElbow: [100, 0, 0],
			Waist: [-10, 0, 0],
		}),
		beat(0.2, { RightHip: [46, 0, 0], RightKnee: [-60, 0, 0], RightElbow: [90, 0, 0], LeftElbow: [90, 0, 0] }),
		beat(0.3, {
			RightHip: [0, 0, 0],
			RightKnee: [0, 0, 0],
			RightElbow: [100, 0, 0],
			LeftElbow: [100, 0, 0],
			Waist: [-10, 0, 0],
		}),
	),
	fists: once(
		beat(1.2, {
			RightShoulder: [14, 0, 18],
			RightElbow: [104, 0, 0],
			LeftShoulder: [14, 0, -18],
			LeftElbow: [104, 0, 0],
			Neck: [-6, 0, 0],
		}),
	),
	sulk: hold({ ...CROSSED, Neck: [-10, 22, 0], Waist: [2, 0, 0] }),
	think: hold({
		LeftShoulder: [36, 0, 30],
		LeftElbow: [92, 0, 0],
		RightShoulder: [58, 0, -10],
		RightElbow: [132, 0, 0],
		Neck: [-10, 0, 6],
	}),

	// ── By the jukebox ──
	sway: round(
		beat(0.45, {
			Waist: [0, 14, 9],
			Neck: [0, 0, -8],
			RightElbow: [60, 0, 0],
			LeftElbow: [60, 0, 0],
			LeftHip: [14, 0, 0],
			LeftKnee: [-22, 0, 0],
		}),
		beat(0.45, {
			Waist: [0, -14, -9],
			Neck: [0, 0, 8],
			RightElbow: [60, 0, 0],
			LeftElbow: [60, 0, 0],
			RightHip: [14, 0, 0],
			RightKnee: [-22, 0, 0],
		}),
	),
	twist: round(
		beat(
			0.3,
			{
				Waist: [4, 38, 0],
				RightShoulder: [52, 0, 20],
				LeftShoulder: [10, 0, -20],
				RightElbow: [74, 0, 0],
				LeftElbow: [74, 0, 0],
				RightHip: [26, 0, 0],
				RightKnee: [-48, 0, 0],
				LeftHip: [26, 0, 0],
				LeftKnee: [-48, 0, 0],
			},
			0.34,
		),
		beat(
			0.3,
			{
				Waist: [4, -38, 0],
				RightShoulder: [10, 0, 20],
				LeftShoulder: [52, 0, -20],
				RightElbow: [74, 0, 0],
				LeftElbow: [74, 0, 0],
				RightHip: [14, 0, 0],
				RightKnee: [-26, 0, 0],
				LeftHip: [14, 0, 0],
				LeftKnee: [-26, 0, 0],
			},
			0.12,
		),
	),
	pump: round(
		beat(0.32, {
			RightShoulder: [30, 0, 152],
			RightElbow: [10, 0, 0],
			LeftShoulder: [0, 0, -34],
			LeftElbow: [96, 0, 0],
			Waist: [6, -16, 0],
			Neck: [12, 0, 0],
		}),
		beat(
			0.32,
			{
				RightShoulder: [60, 0, 30],
				RightElbow: [100, 0, 0],
				LeftShoulder: [0, 0, -34],
				LeftElbow: [96, 0, 0],
				Waist: [-4, 16, 0],
				RightHip: [18, 0, 0],
				RightKnee: [-34, 0, 0],
				LeftHip: [18, 0, 0],
				LeftKnee: [-34, 0, 0],
			},
			0.18,
		),
	),

	// ── Games ──
	"aim dart": round(beat(0.4, DART), beat(0.4, { ...DART, RightElbow: [108, 0, 0] })),
	throw: once(
		beat(0.32, { ...DART, RightElbow: [140, 0, 0] }),
		beat(0.36, { Waist: [-6, 30, 0], RightShoulder: [92, 0, 4], RightElbow: [6, 0, 0] }),
	),
	/** Eyes just over the edge of the table. */
	peer: once(
		beat(0.4, { ...KNEES, Waist: [-24, 0, 0], Neck: [20, 0, 0] }, 0.7),
		beat(0.55, { ...KNEES, Waist: [-26, 0, 8], Neck: [22, 0, 14] }, 0.75),
		beat(0.55, { ...KNEES, Waist: [-26, 0, -8], Neck: [22, 0, -14] }, 0.75),
	),
	/** One hand in the side, and the cue goes round in the other. */
	twirl: once(
		beat(0.95, {
			RightShoulder: [78, 0, 16],
			RightElbow: [22, 0, 0],
			LeftShoulder: [6, 0, -40],
			LeftElbow: [92, 0, 0],
			Waist: [4, -10, 0],
			Neck: [6, 0, -6],
		}),
		beat(0.2, { RightShoulder: [40, 0, 8], RightElbow: [66, 0, 0], Neck: [-16, 0, 0] }),
	),
	"line up": round(beat(0.5, AT_TABLE), beat(0.5, { ...AT_TABLE, RightShoulder: [-30, 0, 14] })),
	shoot: once(
		beat(0.4, { ...AT_TABLE, RightShoulder: [-44, 0, 14] }),
		beat(0.4, { ...AT_TABLE, RightShoulder: [22, 0, 10], RightElbow: [70, 0, 0] }),
	),
	thump: once(
		beat(0.26, { RightShoulder: [120, 0, 14], RightElbow: [96, 0, 0], Waist: [8, 0, 0] }),
		beat(0.22, { RightShoulder: [62, 0, 4], RightElbow: [40, 0, 0], Waist: [-14, 0, 0] }),
		beat(0.26, { RightShoulder: [120, 0, 14], RightElbow: [96, 0, 0], Waist: [8, 0, 0] }),
		beat(0.3, { RightShoulder: [62, 0, 4], RightElbow: [40, 0, 0], Waist: [-14, 0, 0] }),
	),
	play: round(
		beat(0.22, {
			Neck: [-8, 0, 0],
			RightShoulder: [46, 0, -4],
			RightElbow: [58, 0, 0],
			LeftShoulder: [40, 0, 4],
			LeftElbow: [70, 0, 0],
		}),
		beat(0.22, {
			Neck: [-8, 0, 5],
			RightShoulder: [40, 0, -4],
			RightElbow: [70, 0, 0],
			LeftShoulder: [46, 0, 10],
			LeftElbow: [58, 0, 0],
		}),
	),
	"play two": round(
		beat(0.26, {
			Neck: [-4, 34, 0],
			RightShoulder: [52, 0, 48],
			RightElbow: [40, 0, 0],
			LeftShoulder: [52, 0, -48],
			LeftElbow: [52, 0, 0],
		}),
		beat(0.26, {
			Neck: [-4, -34, 0],
			RightShoulder: [52, 0, 48],
			RightElbow: [52, 0, 0],
			LeftShoulder: [52, 0, -48],
			LeftElbow: [40, 0, 0],
		}),
	),
	place: once(
		beat(0.4, { Waist: [-16, 0, 0], RightShoulder: [70, 0, 0], RightElbow: [24, 0, 0], Neck: [-14, 0, 0] }),
		beat(0.3, { RightShoulder: [40, 0, 0], RightElbow: [80, 0, 0] }),
	),
	reach: once(
		beat(0.9, { Waist: [-18, 0, 0], RightShoulder: [82, 0, 0], RightElbow: [10, 0, 0], Neck: [-10, 0, 0] }),
	),

	// ── Small jobs and habits ──
	drum: round(
		beat(0.14, { ...HANDS, RightElbow: [96, 0, 0], LeftElbow: [70, 0, 0], Neck: [-12, 0, 5] }),
		beat(0.14, { ...HANDS, RightElbow: [70, 0, 0], LeftElbow: [96, 0, 0], Neck: [-4, 0, -5] }),
	),
	sip: round(
		beat(1.8, { RightShoulder: [30, 0, -4], RightElbow: [84, 0, 0] }),
		beat(0.9, { RightShoulder: [56, 0, -8], RightElbow: [128, 0, 0], Neck: [12, 0, 0] }),
	),
	wipe: round(
		beat(0.34, { Waist: [-18, 0, 0], RightShoulder: [58, 0, 26], RightElbow: [26, 0, 0], Neck: [-14, 0, 0] }),
		beat(0.34, { Waist: [-18, 0, 0], RightShoulder: [58, 0, -22], RightElbow: [26, 0, 0], Neck: [-14, 0, 0] }),
	),
	count: round(beat(0.24, HANDS), beat(0.24, { ...HANDS, RightShoulder: [46, 0, -4], RightElbow: [70, 0, 0] })),
	phone: round(
		beat(0.9, AT_EAR),
		beat(0.5, { ...AT_EAR, LeftShoulder: [46, 0, -26], LeftElbow: [60, 0, 0], Neck: [8, 0, -10] }),
		beat(0.5, { ...AT_EAR, LeftShoulder: [22, 0, -14], LeftElbow: [80, 0, 0], Neck: [-6, 0, -10] }),
	),
	write: round(
		beat(0.24, { RightShoulder: [104, 0, 10], RightElbow: [36, 0, 0], Neck: [8, 0, 0] }),
		beat(0.24, { RightShoulder: [98, 0, 0], RightElbow: [44, 0, 0], Neck: [8, 0, 0] }),
		beat(0.24, { RightShoulder: [92, 0, 12], RightElbow: [36, 0, 0], Neck: [6, 0, 0] }),
	),
	water: once(
		beat(0.5, { RightShoulder: [62, 0, 6], RightElbow: [40, 0, 0], Neck: [-16, 0, 0] }),
		beat(1.6, { RightShoulder: [70, 0, -26], RightElbow: [30, 0, 0], Waist: [-10, 0, -6], Neck: [-18, 0, 0] }),
	),
	peek: once(
		beat(0.8, { RightShoulder: [88, 0, 24], RightElbow: [128, 0, 0], Neck: [0, 28, 0], Waist: [-6, 0, 0] }),
		beat(0.8, { RightShoulder: [88, 0, 24], RightElbow: [128, 0, 0], Neck: [0, -28, 0], Waist: [-6, 0, 0] }),
	),
	"look round": once(
		beat(0.6, { Neck: [0, 46, 0] }),
		beat(0.7, { Neck: [0, -46, 0] }),
		beat(0.3, { Neck: [0, 0, 0] }),
	),
	straighten: once(
		beat(0.4, {
			RightShoulder: [82, 0, -8],
			RightElbow: [40, 0, 0],
			LeftShoulder: [82, 0, 8],
			LeftElbow: [40, 0, 0],
		}),
		beat(0.3, {
			RightShoulder: [82, 0, 10],
			RightElbow: [40, 0, 0],
			LeftShoulder: [82, 0, -10],
			LeftElbow: [40, 0, 0],
		}),
		beat(0.5, {
			RightShoulder: [82, 0, -8],
			RightElbow: [40, 0, 0],
			LeftShoulder: [82, 0, 8],
			LeftElbow: [40, 0, 0],
			Neck: [0, 0, 10],
		}),
	),
	measure: once(
		beat(0.8, { RightShoulder: [66, 0, 44], LeftShoulder: [66, 0, -44], Neck: [4, 0, 0] }),
		beat(0.6, { RightShoulder: [66, 0, 20], LeftShoulder: [66, 0, -20], Neck: [-10, 0, 0] }),
	),
	tie: round(beat(0.34, HANDS), beat(0.34, { ...HANDS, RightShoulder: [38, 0, 20], LeftShoulder: [38, 0, -20] })),
	read: hold({ ...HANDS, Neck: [-24, 0, 0], RightElbow: [92, 0, 0], LeftElbow: [92, 0, 0] }),
	tinker: round(
		beat(0.3, { ...HANDS, Waist: [-20, 0, 0] }),
		beat(0.3, { ...HANDS, Waist: [-20, 0, 0], RightWrist: [0, 60, 0], RightShoulder: [46, 0, -6] }),
	),
	hum: round(beat(0.5, { Neck: [4, 0, 8], Waist: [0, 6, 0] }), beat(0.5, { Neck: [4, 0, -8], Waist: [0, -6, 0] })),
	stretch: once(
		beat(1.1, { RightShoulder: [20, 0, 160], LeftShoulder: [20, 0, -160], Waist: [14, 0, 0], Neck: [18, 0, 0] }),
		beat(0.4, { Neck: [-8, 0, 0] }),
	),

	// ── With somebody else ──
	nudge: once(
		beat(0.24, { RightShoulder: [30, 0, 10], RightElbow: [90, 0, 0] }),
		beat(0.24, { RightShoulder: [78, 0, 0], RightElbow: [14, 0, 0], Waist: [-8, 10, 0] }),
		beat(0.24, { RightShoulder: [30, 0, 10], RightElbow: [90, 0, 0] }),
		beat(0.24, { RightShoulder: [78, 0, 0], RightElbow: [14, 0, 0], Waist: [-8, 10, 0] }),
	),
	offer: once(beat(1.5, { RightShoulder: [70, 0, 0], RightElbow: [30, 0, 0], Neck: [-4, 0, 0] })),
	hide: hold(
		{
			Waist: [-38, 0, 0],
			Neck: [22, 0, 0],
			RightShoulder: [86, 0, -10],
			RightElbow: [120, 0, 0],
			LeftShoulder: [86, 0, 10],
			LeftElbow: [120, 0, 0],
			RightHip: [66, 0, 0],
			RightKnee: [-96, 0, 0],
			LeftHip: [52, 0, 0],
			LeftKnee: [-90, 0, 0],
		},
		0.95,
	),

	// ── On watch ──
	lull: round(beat(0.34, LULLS[0]), beat(0.34, LULLS[1])),
	"nod off": once(
		beat(0.3, NODS_OFF[0]),
		beat(0.45, { ...NODS_OFF[1], ...KNEES }, 0.35),
		beat(1.2, { ...NODS_OFF[2], ...KNEES }, 0.55),
	),
	holler: round(beat(0.3, HOLLERS), beat(0.2, { ...HOLLERS, Waist: [-4, 0, 0], Neck: [8, 0, 0] })),
	/** A bell rope, or a receiver that will not stay on its hook. */
	ring: round(
		beat(0.16, { RightShoulder: [150, 0, 6], RightElbow: [20, 0, 0], Waist: [6, 0, 0] }),
		beat(0.16, { RightShoulder: [84, 0, 0], RightElbow: [72, 0, 0], Waist: [-10, 0, 0] }),
	),
};

export function isGesture(value: unknown): value is GestureId {
	return typeIs(value, "string") && value in GESTURES;
}

/** Off the ground for a moment, this high and this long. */
const HOP = 0.8;
const HOP_SECONDS = 0.34;

/**
 * What is written on a body: the gesture, a number so the same one can be seen
 * twice in a row, and a mark when it takes them off the ground.
 */
export function writeGesture(id: GestureId, turn: number, hops = false): string {
	return `${id}#${turn % 100}${hops ? "!" : ""}`;
}

/** How high off the ground they are, this long after it was written. */
export function hopAt(value: unknown, elapsed: number): number {
	if (!typeIs(value, "string") || value.sub(-1) !== "!" || elapsed >= HOP_SECONDS) return 0;
	return math.sin((elapsed / HOP_SECONDS) * math.pi) * HOP;
}

export function readGesture(value: unknown): GestureId | undefined {
	if (!typeIs(value, "string")) return undefined;
	const id = value.split("#")[0];
	return isGesture(id) ? id : undefined;
}

export function secondsOf(id: GestureId): number {
	return GESTURES[id].beats.reduce((sum, each) => sum + each.seconds, 0);
}

/** The pose they are in this long after they began, or nothing once it is over. */
export function beatAt(id: GestureId, elapsed: number): Beat | undefined {
	const { beats, loops } = GESTURES[id];
	const total = secondsOf(id);
	if (loops !== true && elapsed >= total) return undefined;
	let left = loops === true ? elapsed % total : elapsed;
	for (const each of beats) {
		if (left < each.seconds) return each;
		left -= each.seconds;
	}
	return beats[beats.size() - 1];
}
