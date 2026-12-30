/**
 * Big, readable things: one little habit for every trait that shows whatever
 * else they are doing, what thirty lives before this one have left in people's
 * hands, and a few steps for the jukebox.
 */

import { beat, CROSSED, EasePose, Gesture, HANDS, hold, KNEELING, KNEES, once, round } from "shared/family/home/beats";

export type Antic =
	| "tap foot"
	| "check watch"
	| "fume"
	| "mimic"
	| "collar up"
	| "watching you"
	| "flip coin"
	| "fix hair"
	| "tremble"
	| "snicker"
	| "yawn"
	| "steer"
	| "score card"
	| "hail"
	| "under it"
	| "piano"
	| "frame"
	| "snapshot"
	| "jog"
	| "paint"
	| "listen"
	| "whistle"
	| "knead"
	| "heave"
	| "rattle"
	| "haul"
	| "conduct"
	| "plug"
	| "pedal"
	| "puppets"
	| "wind"
	| "fold"
	| "usher"
	| "skyward"
	| "ding"
	| "brush off"
	| "look down"
	| "slow clap"
	| "inspect"
	| "side step"
	| "shimmy"
	| "two left feet"
	| "show left"
	| "show right"
	| "show none";

const TREMBLING: EasePose = {
	Waist: [-10, 0, 0],
	Neck: [-8, 0, 0],
	RightShoulder: [58, 0, -22],
	RightElbow: [118, 0, 0],
	LeftShoulder: [58, 0, 22],
	LeftElbow: [118, 0, 0],
};
const WHEEL: EasePose = {
	RightShoulder: [70, 0, 6],
	RightElbow: [30, 0, 0],
	LeftShoulder: [70, 0, -6],
	LeftElbow: [30, 0, 0],
	Neck: [2, 0, 0],
};
const PALMS: EasePose = { Neck: [-4, 0, 0], RightElbow: [44, 0, 0], LeftElbow: [44, 0, 0] };

export const ANTICS: Record<Antic, Gesture> = {
	// ── Always the same person ──
	"tap foot": round(
		beat(0.14, { ...CROSSED, RightHip: [20, 0, 0], RightKnee: [-8, 0, 0], Neck: [0, 24, 0] }),
		beat(0.14, { ...CROSSED, RightHip: [2, 0, 0], RightKnee: [0, 0, 0], Neck: [0, 24, 0] }),
	),
	"check watch": once(
		beat(1.3, { LeftShoulder: [64, 0, 30], LeftElbow: [84, 0, 0], Neck: [-26, 16, 0] }),
		beat(0.4, { Neck: [-12, 0, 0] }),
	),
	fume: round(
		beat(0.2, {
			Waist: [-8, 0, 0],
			Neck: [-10, 8, 0],
			RightShoulder: [-10, 0, 24],
			RightElbow: [66, 0, 0],
			LeftShoulder: [-10, 0, -24],
			LeftElbow: [66, 0, 0],
		}),
		beat(
			0.2,
			{
				Waist: [6, 0, 0],
				Neck: [-10, -8, 0],
				RightShoulder: [8, 0, 34],
				RightElbow: [96, 0, 0],
				LeftShoulder: [8, 0, -34],
				LeftElbow: [96, 0, 0],
			},
			-0.12,
		),
	),
	mimic: round(
		beat(0.7, { Neck: [0, 0, 20], RightShoulder: [58, 0, -10], RightElbow: [132, 0, 0] }),
		beat(0.7, { Neck: [0, 0, -20], LeftShoulder: [58, 0, 10], LeftElbow: [132, 0, 0] }),
	),
	"collar up": once(
		beat(0.8, {
			RightShoulder: [72, 0, 16],
			RightElbow: [138, 0, 0],
			LeftShoulder: [72, 0, -16],
			LeftElbow: [138, 0, 0],
			Neck: [-18, 0, 0],
		}),
		beat(1, { ...CROSSED, Waist: [0, 34, 0], Neck: [-14, 30, 0] }),
	),
	"watching you": once(
		// Two fingers to their own eyes, and then to somebody else's.
		beat(0.6, { RightShoulder: [84, 0, -8], RightElbow: [128, 0, 0], Neck: [-6, 0, 0] }),
		beat(0.8, { RightShoulder: [88, 0, 4], RightElbow: [6, 0, 0], Neck: [-10, 0, 0], Waist: [-8, 8, 0] }),
		beat(0.5, { RightShoulder: [84, 0, -8], RightElbow: [128, 0, 0], Neck: [-6, 0, 0] }),
	),
	"flip coin": round(
		beat(0.18, { RightShoulder: [34, 0, 0], RightElbow: [62, 0, 0], Neck: [-14, 0, 0] }),
		beat(0.5, { RightShoulder: [44, 0, 0], RightElbow: [104, 0, 0], Neck: [22, 0, 0] }),
		beat(0.4, {
			RightShoulder: [34, 0, -8],
			RightElbow: [80, 0, 0],
			LeftShoulder: [34, 0, 24],
			LeftElbow: [84, 0, 0],
			Neck: [-24, 0, 0],
		}),
	),
	"fix hair": once(
		beat(0.5, { RightShoulder: [120, 0, 22], RightElbow: [126, 0, 0], Neck: [10, -14, 8] }),
		beat(0.5, { RightShoulder: [142, 0, 40], RightElbow: [112, 0, 0], Neck: [16, 10, -8], Waist: [6, 0, 0] }),
		beat(0.7, { RightShoulder: [8, 0, 30], RightElbow: [92, 0, 0], Neck: [14, 24, 0], Waist: [6, 14, 0] }),
	),
	tremble: round(
		beat(0.07, TREMBLING, 0.1, 0.05),
		beat(0.07, { ...TREMBLING, Neck: [-8, 12, 0], Waist: [-10, 4, 0] }, 0.1, -0.05),
	),
	snicker: round(
		beat(
			0.16,
			{ Waist: [-14, 12, 0], Neck: [-10, 0, 0], RightShoulder: [70, 0, -16], RightElbow: [134, 0, 0] },
			0.1,
		),
		beat(0.16, { Waist: [-6, 12, 0], Neck: [-2, 0, 0], RightShoulder: [74, 0, -16], RightElbow: [134, 0, 0] }),
	),
	yawn: once(
		beat(1.1, {
			Waist: [12, 0, 0],
			Neck: [28, 0, 0],
			RightShoulder: [84, 0, -8],
			RightElbow: [126, 0, 0],
			LeftShoulder: [20, 0, -130],
			LeftElbow: [30, 0, 0],
		}),
		beat(0.9, { Waist: [-14, 0, 0], Neck: [-34, 0, 6] }),
	),

	// ── What they did before ──
	steer: round(
		beat(0.7, { ...WHEEL, RightShoulder: [92, 0, -4], LeftShoulder: [48, 0, 4], Waist: [0, 14, -8] }),
		beat(0.35, WHEEL),
		beat(0.7, { ...WHEEL, RightShoulder: [48, 0, -4], LeftShoulder: [92, 0, 4], Waist: [0, -14, 8] }),
		// And the horn.
		beat(0.25, { ...WHEEL, RightShoulder: [70, 0, -16], RightElbow: [58, 0, 0] }),
	),
	"score card": once(
		beat(2.2, {
			RightShoulder: [30, 0, 158],
			RightElbow: [6, 0, 0],
			LeftShoulder: [4, 0, -30],
			LeftElbow: [92, 0, 0],
			Neck: [8, 0, 0],
		}),
	),
	hail: once(
		beat(1.1, { RightShoulder: [88, 0, 70], RightElbow: [4, 0, 0], Neck: [0, -34, 0] }),
		beat(0.9, { LeftShoulder: [64, 0, 30], LeftElbow: [84, 0, 0], Neck: [-26, 16, 0] }),
		beat(1.1, { RightShoulder: [88, 0, 70], RightElbow: [4, 0, 0], Neck: [0, -34, 0] }),
	),
	"under it": round(
		beat(0.4, { ...HANDS, ...KNEELING, Waist: [-26, 0, 10], RightShoulder: [70, 0, -6] }, 1.15),
		beat(0.4, { ...HANDS, ...KNEELING, Waist: [-26, 8, 10], RightShoulder: [84, 0, 10] }, 1.15),
	),
	piano: round(
		beat(0.22, {
			RightShoulder: [56, 0, 26],
			RightElbow: [46, 0, 0],
			LeftShoulder: [50, 0, -8],
			LeftElbow: [70, 0, 0],
			Neck: [-16, -16, 0],
			Waist: [-6, -10, 0],
		}),
		beat(0.22, {
			RightShoulder: [50, 0, 8],
			RightElbow: [70, 0, 0],
			LeftShoulder: [56, 0, -26],
			LeftElbow: [46, 0, 0],
			Neck: [-16, 16, 0],
			Waist: [-6, 10, 0],
		}),
		beat(0.3, {
			RightShoulder: [74, 0, 16],
			RightElbow: [66, 0, 0],
			LeftShoulder: [74, 0, -16],
			LeftElbow: [66, 0, 0],
			Neck: [22, 0, 0],
			Waist: [10, 0, 0],
		}),
	),
	frame: once(
		beat(1.1, {
			RightShoulder: [88, 0, 6],
			RightElbow: [34, 0, 0],
			LeftShoulder: [88, 0, -6],
			LeftElbow: [34, 0, 0],
			Neck: [2, 0, 12],
			Waist: [0, 24, 0],
		}),
		beat(1.1, {
			RightShoulder: [100, 0, 14],
			RightElbow: [20, 0, 0],
			LeftShoulder: [100, 0, -14],
			LeftElbow: [20, 0, 0],
			Neck: [4, 0, -12],
			Waist: [0, -24, 0],
		}),
	),
	snapshot: once(
		beat(
			1.2,
			{
				...KNEES,
				RightShoulder: [84, 0, -6],
				RightElbow: [118, 0, 0],
				LeftShoulder: [84, 0, 6],
				LeftElbow: [118, 0, 0],
			},
			0.35,
		),
		beat(0.5, { LeftShoulder: [70, 0, -40], LeftElbow: [20, 0, 0], Neck: [0, 14, 10] }),
		beat(0.9, {
			RightShoulder: [84, 0, -6],
			RightElbow: [118, 0, 0],
			LeftShoulder: [84, 0, 6],
			LeftElbow: [118, 0, 0],
			Waist: [0, 0, 14],
		}),
	),
	jog: round(
		beat(
			0.18,
			{
				RightHip: [58, 0, 0],
				RightKnee: [-70, 0, 0],
				LeftShoulder: [44, 0, 0],
				LeftElbow: [92, 0, 0],
				RightShoulder: [-30, 0, 0],
				RightElbow: [92, 0, 0],
			},
			-0.1,
		),
		beat(
			0.18,
			{
				LeftHip: [58, 0, 0],
				LeftKnee: [-70, 0, 0],
				RightShoulder: [44, 0, 0],
				RightElbow: [92, 0, 0],
				LeftShoulder: [-30, 0, 0],
				LeftElbow: [92, 0, 0],
			},
			-0.1,
		),
	),
	paint: round(
		beat(0.5, { RightShoulder: [140, 0, 26], RightElbow: [10, 0, 0], Neck: [18, 0, 0] }),
		beat(0.5, { RightShoulder: [72, 0, 16], RightElbow: [22, 0, 0], Neck: [-6, 0, 0], Waist: [-8, 0, 0] }),
		beat(0.6, { RightShoulder: [30, 0, 0], RightElbow: [90, 0, 0], Neck: [4, 0, 16], Waist: [10, 0, 0] }),
	),
	listen: round(
		beat(
			0.8,
			{
				...KNEES,
				Waist: [-20, 0, 16],
				Neck: [0, 40, 14],
				RightShoulder: [68, 0, 0],
				RightElbow: [40, 0, 0],
				LeftShoulder: [66, 0, -30],
				LeftElbow: [140, 0, 0],
			},
			0.35,
		),
		beat(
			0.4,
			{
				...KNEES,
				Waist: [-20, 0, 16],
				Neck: [0, 40, 14],
				RightShoulder: [68, 0, 0],
				RightElbow: [40, 0, 0],
				RightWrist: [0, 70, 0],
				LeftShoulder: [66, 0, -30],
				LeftElbow: [140, 0, 0],
			},
			0.35,
		),
	),
	whistle: once(
		beat(0.9, { RightShoulder: [84, 0, -10], RightElbow: [132, 0, 0], LeftShoulder: [30, 0, -156] }),
		beat(1.2, { RightShoulder: [84, 0, -10], RightElbow: [132, 0, 0], LeftShoulder: [88, 0, 0], Neck: [0, 14, 0] }),
	),
	knead: round(
		beat(0.34, {
			Waist: [-24, 0, 0],
			Neck: [-10, 0, 0],
			RightShoulder: [66, 0, -6],
			RightElbow: [10, 0, 0],
			LeftShoulder: [48, 0, 6],
			LeftElbow: [46, 0, 0],
		}),
		beat(0.34, {
			Waist: [-14, 0, 0],
			Neck: [-14, 0, 0],
			RightShoulder: [48, 0, -6],
			RightElbow: [46, 0, 0],
			LeftShoulder: [66, 0, 6],
			LeftElbow: [10, 0, 0],
		}),
	),
	heave: once(
		beat(
			0.9,
			{
				...KNEES,
				Waist: [-34, 0, 0],
				RightShoulder: [30, 0, 10],
				LeftShoulder: [30, 0, -10],
				Neck: [18, 0, 0],
			},
			0.35,
		),
		beat(1.3, {
			Waist: [14, 0, 0],
			RightShoulder: [50, 0, 10],
			RightElbow: [70, 0, 0],
			LeftShoulder: [50, 0, -10],
			LeftElbow: [70, 0, 0],
			Neck: [14, 0, 0],
		}),
		beat(0.6, { Waist: [18, 0, 0], RightShoulder: [-20, 0, 26], RightElbow: [80, 0, 0], Neck: [10, 0, 0] }),
	),
	rattle: round(
		beat(0.16, { RightShoulder: [60, 0, 0], RightElbow: [36, 0, 0], Waist: [-10, 0, 0], Neck: [-12, 0, 0] }),
		beat(0.16, { RightShoulder: [46, 0, 0], RightElbow: [70, 0, 0], Waist: [2, 0, 0], Neck: [-12, 0, 0] }),
	),
	haul: round(
		beat(0.45, {
			Waist: [-16, 18, 0],
			RightShoulder: [88, 0, 0],
			RightElbow: [6, 0, 0],
			LeftShoulder: [40, 0, 0],
			LeftElbow: [90, 0, 0],
		}),
		beat(0.45, {
			Waist: [12, -18, 0],
			RightShoulder: [30, 0, 0],
			RightElbow: [100, 0, 0],
			LeftShoulder: [88, 0, 0],
			LeftElbow: [6, 0, 0],
		}),
	),
	conduct: round(
		beat(0.45, {
			RightShoulder: [70, 0, 70],
			RightElbow: [40, 0, 0],
			LeftShoulder: [70, 0, -70],
			LeftElbow: [40, 0, 0],
			Neck: [14, 0, 0],
		}),
		beat(0.45, {
			RightShoulder: [58, 0, 0],
			RightElbow: [60, 0, 0],
			LeftShoulder: [58, 0, 0],
			LeftElbow: [60, 0, 0],
			Neck: [-8, 0, 0],
		}),
		beat(0.45, {
			RightShoulder: [120, 0, 40],
			RightElbow: [30, 0, 0],
			LeftShoulder: [120, 0, -40],
			LeftElbow: [30, 0, 0],
			Neck: [20, 0, 0],
		}),
	),
	plug: round(
		beat(0.36, {
			RightShoulder: [104, 0, -34],
			RightElbow: [20, 0, 0],
			LeftShoulder: [54, 0, 10],
			Neck: [6, 14, 0],
		}),
		beat(0.36, {
			LeftShoulder: [104, 0, 34],
			LeftElbow: [20, 0, 0],
			RightShoulder: [54, 0, -10],
			Neck: [6, -14, 0],
		}),
	),
	pedal: round(
		beat(
			0.2,
			{
				...WHEEL,
				Waist: [-30, 0, 6],
				Neck: [26, 0, 0],
				RightHip: [70, 0, 0],
				RightKnee: [-80, 0, 0],
				LeftHip: [16, 0, 0],
				LeftKnee: [-30, 0, 0],
			},
			0.14,
		),
		beat(
			0.2,
			{
				...WHEEL,
				Waist: [-30, 0, -6],
				Neck: [26, 0, 0],
				LeftHip: [70, 0, 0],
				LeftKnee: [-80, 0, 0],
				RightHip: [16, 0, 0],
				RightKnee: [-30, 0, 0],
			},
			0.14,
		),
	),
	puppets: round(
		beat(0.5, {
			RightShoulder: [70, 0, 24],
			RightElbow: [92, 0, 0],
			LeftShoulder: [50, 0, -24],
			LeftElbow: [70, 0, 0],
			Neck: [-6, -24, 8],
		}),
		beat(0.5, {
			RightShoulder: [50, 0, 24],
			RightElbow: [70, 0, 0],
			LeftShoulder: [70, 0, -24],
			LeftElbow: [92, 0, 0],
			Neck: [-6, 24, -8],
		}),
	),
	wind: round(
		beat(0.24, { RightShoulder: [120, 0, 10], RightElbow: [20, 0, 0], Neck: [10, 0, 0] }),
		beat(0.24, { RightShoulder: [90, 0, 44], RightElbow: [20, 0, 0], Neck: [6, 0, 0] }),
		beat(0.24, { RightShoulder: [50, 0, 10], RightElbow: [20, 0, 0], Waist: [-8, 0, 0] }),
		beat(0.24, { RightShoulder: [84, 0, -28], RightElbow: [30, 0, 0], Neck: [6, 0, 0] }),
	),
	fold: once(
		beat(0.6, { RightShoulder: [66, 0, 54], LeftShoulder: [66, 0, -54], Neck: [-6, 0, 0] }),
		beat(0.5, {
			RightShoulder: [64, 0, -10],
			RightElbow: [40, 0, 0],
			LeftShoulder: [64, 0, 10],
			LeftElbow: [40, 0, 0],
			Neck: [-16, 0, 0],
		}),
		beat(0.6, { RightShoulder: [66, 0, 40], LeftShoulder: [66, 0, -40], Neck: [-6, 0, 0] }),
		beat(0.6, HANDS),
	),
	usher: once(
		beat(0.6, { Waist: [-20, 0, 0], RightShoulder: [30, 0, -34], RightElbow: [90, 0, 0] }),
		beat(1.6, {
			Waist: [-16, -26, 0],
			RightShoulder: [50, 0, 74],
			RightElbow: [10, 0, 0],
			LeftShoulder: [-20, 0, 24],
			LeftElbow: [96, 0, 0],
			Neck: [-4, -20, 0],
		}),
	),
	skyward: once(
		beat(1, { ...KNEES, Waist: [-20, 0, 0], RightShoulder: [30, 0, -10], LeftShoulder: [30, 0, 10] }, 0.35),
		beat(
			1.4,
			{ Waist: [12, 0, 0], Neck: [30, 0, 0], RightShoulder: [30, 0, 138], LeftShoulder: [30, 0, -138] },
			-0.1,
		),
	),
	ding: round(
		beat(0.3, { RightShoulder: [160, 0, 14], RightElbow: [10, 0, 0], Neck: [14, 0, 0] }),
		beat(0.2, { RightShoulder: [130, 0, 14], RightElbow: [70, 0, 0], Neck: [0, 0, 0] }, 0.08),
		beat(0.3, { RightShoulder: [160, 0, 14], RightElbow: [10, 0, 0], Neck: [14, 0, 0] }),
		beat(0.7, { RightShoulder: [130, 0, 14], RightElbow: [70, 0, 0], Neck: [0, 0, 0] }, 0.08),
	),

	// ── With somebody else ──
	"brush off": once(
		beat(0.3, { RightShoulder: [70, 0, -34], RightElbow: [80, 0, 0], Waist: [6, 0, 0], Neck: [-14, 0, 0] }),
		beat(0.3, { RightShoulder: [66, 0, 50], RightElbow: [30, 0, 0], Waist: [8, -16, 0], Neck: [0, -24, 0] }),
		beat(0.3, { RightShoulder: [70, 0, -34], RightElbow: [80, 0, 0], Waist: [6, 0, 0], Neck: [-14, 0, 0] }),
	),
	"look down": once(
		beat(0.8, { Neck: [-40, 0, 0], Waist: [-12, 0, 0], RightHip: [26, 0, 0], RightKnee: [-14, 0, 0] }),
		beat(0.6, { Neck: [-34, 14, 0], Waist: [-10, 0, 0], LeftHip: [26, 0, 0], LeftKnee: [-14, 0, 0] }),
	),
	"slow clap": round(
		beat(0.5, {
			RightShoulder: [54, 0, 14],
			LeftShoulder: [54, 0, -14],
			RightElbow: [56, 0, 0],
			LeftElbow: [56, 0, 0],
			Neck: [-4, 0, 8],
		}),
		beat(0.22, {
			RightShoulder: [58, 0, -20],
			LeftShoulder: [58, 0, 20],
			RightElbow: [54, 0, 0],
			LeftElbow: [54, 0, 0],
			Neck: [-10, 0, 8],
		}),
	),
	inspect: once(
		// Eyes at the height of the felt, thumb and finger a hair apart.
		beat(
			1.6,
			{ ...KNEES, Waist: [-42, 0, 0], Neck: [34, 0, 0], RightShoulder: [78, 0, 0], RightElbow: [70, 0, 0] },
			0.35,
		),
		beat(0.8, { RightShoulder: [76, 0, 10], RightElbow: [96, 0, 0], Neck: [0, 0, 8] }),
	),

	// ── By the jukebox ──
	"side step": round(
		beat(
			0.34,
			{
				Waist: [0, -8, -12],
				Neck: [0, 0, 10],
				RightHip: [0, 0, 20],
				LeftHip: [22, 0, 0],
				LeftKnee: [-40, 0, 0],
				RightElbow: [80, 0, 0],
				LeftElbow: [80, 0, 0],
				RightShoulder: [30, 0, 26],
			},
			0.05,
			0.7,
		),
		beat(0.22, { Waist: [4, 0, 0], RightElbow: [96, 0, 0], LeftElbow: [96, 0, 0] }, -0.06, 0.35),
		beat(
			0.34,
			{
				Waist: [0, 8, 12],
				Neck: [0, 0, -10],
				LeftHip: [0, 0, -20],
				RightHip: [22, 0, 0],
				RightKnee: [-40, 0, 0],
				RightElbow: [80, 0, 0],
				LeftElbow: [80, 0, 0],
				LeftShoulder: [30, 0, -26],
			},
			0.05,
			-0.7,
		),
		beat(0.22, { Waist: [4, 0, 0], RightElbow: [96, 0, 0], LeftElbow: [96, 0, 0] }, -0.06, -0.35),
	),
	shimmy: round(
		beat(
			0.24,
			{
				...KNEES,
				Waist: [10, 26, 8],
				RightShoulder: [20, 0, 54],
				RightElbow: [80, 0, 0],
				LeftShoulder: [20, 0, -54],
				LeftElbow: [80, 0, 0],
			},
			0.35,
			0.2,
		),
		beat(
			0.24,
			{
				Waist: [10, -26, -8],
				RightShoulder: [36, 0, 74],
				RightElbow: [60, 0, 0],
				LeftShoulder: [36, 0, -74],
				LeftElbow: [60, 0, 0],
				RightHip: [16, 0, 0],
				RightKnee: [-28, 0, 0],
			},
			0.06,
			-0.2,
		),
	),
	"two left feet": round(
		beat(0.5, { Waist: [-6, 0, 16], LeftHip: [38, 0, 0], LeftKnee: [-20, 0, 0], RightElbow: [94, 0, 0] }, 0, 0.3),
		beat(0.3, { Waist: [-16, 0, -14], Neck: [-30, 0, 0], RightShoulder: [30, 0, 70], LeftShoulder: [30, 0, -70] }),
		beat(0.6, { Waist: [4, 12, 0], RightHip: [30, 0, 0], RightKnee: [-50, 0, 0], LeftElbow: [94, 0, 0] }, 0, -0.3),
	),

	// ── Open hands ──
	"show left": hold({
		...PALMS,
		LeftShoulder: [82, 0, -4],
		LeftElbow: [16, 0, 0],
		RightShoulder: [26, 0, 30],
		Neck: [-10, 16, 0],
	}),
	"show right": hold({
		...PALMS,
		RightShoulder: [82, 0, 4],
		RightElbow: [16, 0, 0],
		LeftShoulder: [26, 0, -30],
		Neck: [-10, -16, 0],
	}),
	"show none": hold({ ...PALMS, RightShoulder: [50, 0, 44], LeftShoulder: [50, 0, -44], Neck: [0, 0, 12] }),
};
