/**
 * How bodies move in a fight, as joint angles in degrees. A positive x swings
 * an arm forward or bends it, a positive y on the waist turns the right
 * shoulder forward. Everything is made of a few held poses, and the body
 * eases from one to the next.
 */

import { isBareHanded, MeleeId, OwnMeleeId, Strike } from "shared/combat/weapons";
import { HELD, HeldId, heldTable } from "shared/props/held";

export type Joint = "Waist" | "Neck" | "RightShoulder" | "RightElbow" | "RightWrist" | "LeftShoulder" | "LeftElbow";
export const JOINTS: ReadonlyArray<Joint> = [
	"Waist",
	"Neck",
	"RightShoulder",
	"RightElbow",
	"RightWrist",
	"LeftShoulder",
	"LeftElbow",
];
type Turn = readonly [number, number, number];
export type FightPose = Partial<Record<Joint, Turn>>;

/** Ready for a fight, not yet doing anything. */
const STANCES_OF: Record<Exclude<OwnMeleeId, "knuckles">, FightPose> = {
	fists: {
		Waist: [4, -18, 0],
		RightShoulder: [48, 0, -10],
		RightElbow: [98, 0, 0],
		LeftShoulder: [62, 0, 10],
		LeftElbow: [88, 0, 0],
	},
	bat: {
		Waist: [2, -22, 0],
		RightShoulder: [58, 0, 12],
		RightElbow: [88, 0, 0],
		LeftShoulder: [52, 0, 34],
		LeftElbow: [80, 0, 0],
	},
	crowbar: {
		Waist: [2, -16, 0],
		RightShoulder: [40, 0, 14],
		RightElbow: [96, 0, 0],
		LeftShoulder: [44, 0, 12],
		LeftElbow: [70, 0, 0],
	},
};
/** Something big, in both arms in front of them. */
const HUGS: FightPose = {
	Waist: [-4, 0, 0],
	RightShoulder: [34, 0, -6],
	RightElbow: [54, 0, 0],
	LeftShoulder: [40, 0, 8],
	LeftElbow: [48, 0, 0],
};
/** The same, pushed out at whoever comes. */
const FENDS: FightPose = {
	Waist: [6, 0, 0],
	Neck: [6, 0, 0],
	RightShoulder: [74, 0, -8],
	RightElbow: [22, 0, 0],
	LeftShoulder: [78, 0, 10],
	LeftElbow: [18, 0, 0],
};
/** Up at arm's length, to hide behind. */
const SHIELDS: FightPose = {
	Waist: [6, 18, 0],
	Neck: [4, -14, 0],
	RightShoulder: [68, 0, -22],
	RightElbow: [26, 0, 0],
	LeftShoulder: [66, 0, 14],
	LeftElbow: [96, 0, 0],
};
const SHIELD_LOW: FightPose = {
	Waist: [2, 10, 0],
	RightShoulder: [34, 0, -10],
	RightElbow: [58, 0, 0],
	LeftShoulder: [44, 0, 12],
	LeftElbow: [70, 0, 0],
};
/** Brass knuckles are held, and used, like fists. */
export const STANCES: Record<MeleeId, FightPose> = {
	...heldTable(({ big }, id) => (id === "lid" ? SHIELD_LOW : big ? HUGS : STANCES_OF.crowbar)),
	...STANCES_OF,
	knuckles: STANCES_OF.fists,
};

const GUARDS_OF: Record<Exclude<OwnMeleeId, "knuckles">, FightPose> = {
	fists: {
		Waist: [12, 0, 0],
		Neck: [12, 0, 0],
		RightShoulder: [84, 0, -26],
		RightElbow: [118, 0, 0],
		LeftShoulder: [84, 0, 26],
		LeftElbow: [118, 0, 0],
	},
	bat: {
		Waist: [10, 8, 0],
		Neck: [8, 0, 0],
		RightShoulder: [98, 0, -46],
		RightElbow: [78, 0, 0],
		LeftShoulder: [84, 0, 30],
		LeftElbow: [96, 0, 0],
	},
	crowbar: {
		Waist: [10, 8, 0],
		Neck: [8, 0, 0],
		RightShoulder: [96, 0, -42],
		RightElbow: [84, 0, 0],
		LeftShoulder: [80, 0, 26],
		LeftElbow: [100, 0, 0],
	},
};
/** Brass knuckles are held, and used, like fists. */
export const GUARDS: Record<MeleeId, FightPose> = {
	...heldTable(({ big }, id) => (id === "lid" ? SHIELDS : big ? FENDS : GUARDS_OF.crowbar)),
	...GUARDS_OF,
	knuckles: GUARDS_OF.fists,
};

/** The guard has been knocked aside. */
export const BROKEN: FightPose = {
	Waist: [-20, 0, 0],
	Neck: [-16, 0, 0],
	RightShoulder: [52, 0, 82],
	RightElbow: [26, 0, 0],
	LeftShoulder: [52, 0, -82],
	LeftElbow: [26, 0, 0],
};

/** A strike that bounced off a parry. */
export const OPEN: FightPose = {
	Waist: [-10, -48, 0],
	Neck: [-8, 20, 0],
	RightShoulder: [118, 0, 74],
	RightElbow: [34, 0, 0],
	LeftShoulder: [20, 0, -36],
	LeftElbow: [30, 0, 0],
};

/** All four of them in the air. */
export const SPRAWLS: FightPose = {
	Waist: [-16, 0, 0],
	Neck: [-10, 0, 0],
	RightShoulder: [142, 0, 62],
	RightElbow: [30, 0, 0],
	LeftShoulder: [142, 0, -62],
	LeftElbow: [30, 0, 0],
};

/** Drawn back, the moment of contact, and where the swing carries them. */
export interface Swing {
	readonly back: FightPose;
	readonly hit: FightPose;
	readonly through: FightPose;
}

/** Wide, from the side: from behind, a straight punch hides behind their own head. */
const HOOK: Swing = {
	back: {
		Waist: [2, -54, 0],
		RightShoulder: [62, 0, 78],
		RightElbow: [96, 0, 0],
		LeftShoulder: [70, 0, 18],
		LeftElbow: [108, 0, 0],
	},
	hit: {
		Waist: [6, 34, 0],
		RightShoulder: [92, 0, 4],
		RightElbow: [80, 0, 0],
		LeftShoulder: [56, 0, 14],
		LeftElbow: [112, 0, 0],
	},
	through: {
		Waist: [6, 62, 0],
		RightShoulder: [90, 0, -34],
		RightElbow: [84, 0, 0],
		LeftShoulder: [50, 0, 10],
		LeftElbow: [104, 0, 0],
	},
};
function mirrored(pose: FightPose): FightPose {
	const turn = (angles: Turn | undefined): Turn | undefined => angles && [angles[0], -angles[1], -angles[2]];
	return {
		Waist: turn(pose.Waist),
		Neck: turn(pose.Neck),
		RightShoulder: turn(pose.LeftShoulder),
		RightElbow: turn(pose.LeftElbow),
		LeftShoulder: turn(pose.RightShoulder),
		LeftElbow: turn(pose.RightElbow),
	};
}
/** The same with the other hand. */
const LEFT_HOOK: Swing = {
	back: mirrored(HOOK.back),
	hit: mirrored(HOOK.hit),
	through: mirrored(HOOK.through),
};
const HAYMAKER: Swing = {
	back: {
		Waist: [-8, -66, 0],
		Neck: [0, 30, 0],
		RightShoulder: [-28, 0, 40],
		RightElbow: [112, 0, 0],
		LeftShoulder: [76, 0, 24],
		LeftElbow: [60, 0, 0],
	},
	hit: {
		Waist: [14, 40, 0],
		RightShoulder: [98, 0, -4],
		RightElbow: [6, 0, 0],
		LeftShoulder: [20, 0, -20],
		LeftElbow: [70, 0, 0],
	},
	through: {
		Waist: [20, 72, 0],
		RightShoulder: [78, 0, -42],
		RightElbow: [28, 0, 0],
		LeftShoulder: [10, 0, -30],
		LeftElbow: [60, 0, 0],
	},
};
/** From the right shoulder across to the left. */
const FOREHAND: Swing = {
	back: {
		RightWrist: [10, 0, 0],
		Waist: [0, -56, 0],
		Neck: [0, 26, 0],
		RightShoulder: [78, 0, 74],
		RightElbow: [58, 0, 0],
		LeftShoulder: [70, 0, 46],
		LeftElbow: [70, 0, 0],
	},
	hit: {
		RightWrist: [-72, 0, 0],
		Waist: [6, 14, 0],
		RightShoulder: [84, 0, -4],
		RightElbow: [8, 0, 0],
		LeftShoulder: [70, 0, 34],
		LeftElbow: [44, 0, 0],
	},
	through: {
		RightWrist: [-60, 0, 0],
		Waist: [6, 56, 0],
		Neck: [0, -20, 0],
		RightShoulder: [78, 0, -52],
		RightElbow: [24, 0, 0],
		LeftShoulder: [40, 0, 6],
		LeftElbow: [60, 0, 0],
	},
};
/** And back again. */
const BACKHAND: Swing = {
	back: {
		RightWrist: [0, 0, 0],
		Waist: [0, 54, 0],
		Neck: [0, -22, 0],
		RightShoulder: [84, 0, -58],
		RightElbow: [66, 0, 0],
		LeftShoulder: [44, 0, 8],
		LeftElbow: [70, 0, 0],
	},
	hit: {
		RightWrist: [-72, 0, 0],
		Waist: [6, -8, 0],
		RightShoulder: [84, 0, 2],
		RightElbow: [6, 0, 0],
		LeftShoulder: [36, 0, -8],
		LeftElbow: [54, 0, 0],
	},
	through: {
		RightWrist: [-50, 0, 0],
		Waist: [4, -46, 0],
		Neck: [0, 18, 0],
		RightShoulder: [78, 0, 64],
		RightElbow: [20, 0, 0],
		LeftShoulder: [24, 0, -20],
		LeftElbow: [44, 0, 0],
	},
};
const CHOP: Swing = {
	back: {
		RightWrist: [20, 0, 0],
		Waist: [-12, -20, 0],
		RightShoulder: [168, 0, 8],
		RightElbow: [58, 0, 0],
		LeftShoulder: [138, 0, 30],
		LeftElbow: [66, 0, 0],
	},
	hit: {
		RightWrist: [-70, 0, 0],
		Waist: [18, 12, 0],
		RightShoulder: [74, 0, -4],
		RightElbow: [8, 0, 0],
		LeftShoulder: [66, 0, 32],
		LeftElbow: [30, 0, 0],
	},
	through: {
		RightWrist: [-80, 0, 0],
		Waist: [28, 20, 0],
		RightShoulder: [36, 0, -14],
		RightElbow: [10, 0, 0],
		LeftShoulder: [36, 0, 24],
		LeftElbow: [26, 0, 0],
	},
};
/** Hooked down across them, from high on the right. The end of the bar leads. */
const RAKE: Swing = {
	back: {
		RightWrist: [24, 0, 0],
		Waist: [-10, -48, 8],
		Neck: [0, 24, 0],
		RightShoulder: [142, 0, 52],
		RightElbow: [72, 0, 0],
		LeftShoulder: [58, 0, -18],
		LeftElbow: [76, 0, 0],
	},
	hit: {
		RightWrist: [-64, 0, 0],
		Waist: [14, 16, -6],
		RightShoulder: [88, 0, -12],
		RightElbow: [10, 0, 0],
		LeftShoulder: [30, 0, -14],
		LeftElbow: [80, 0, 0],
	},
	through: {
		RightWrist: [-74, 0, 0],
		Waist: [24, 52, -10],
		Neck: [0, -18, 0],
		RightShoulder: [44, 0, -48],
		RightElbow: [20, 0, 0],
		LeftShoulder: [16, 0, -26],
		LeftElbow: [70, 0, 0],
	},
};
/** And ripped back up, from low on the left. */
const RIP: Swing = {
	back: {
		RightWrist: [-10, 0, 0],
		Waist: [22, 56, -8],
		Neck: [0, -24, 0],
		RightShoulder: [34, 0, -56],
		RightElbow: [48, 0, 0],
		LeftShoulder: [30, 0, 10],
		LeftElbow: [84, 0, 0],
	},
	hit: {
		RightWrist: [-60, 0, 0],
		Waist: [4, -4, 4],
		RightShoulder: [88, 0, 4],
		RightElbow: [8, 0, 0],
		LeftShoulder: [26, 0, -16],
		LeftElbow: [70, 0, 0],
	},
	through: {
		RightWrist: [-30, 0, 0],
		Waist: [-12, -44, 10],
		Neck: [0, 18, 0],
		RightShoulder: [140, 0, 52],
		RightElbow: [26, 0, 0],
		LeftShoulder: [14, 0, -28],
		LeftElbow: [54, 0, 0],
	},
};
/** The one you see coming: all the way round, and everything behind it. */
const BIG_SWING: Swing = {
	back: {
		RightWrist: [20, 0, 0],
		Waist: [-8, -78, 0],
		Neck: [0, 42, 0],
		RightShoulder: [112, 0, 88],
		RightElbow: [76, 0, 0],
		LeftShoulder: [96, 0, 58],
		LeftElbow: [62, 0, 0],
	},
	hit: {
		RightWrist: [-78, 0, 0],
		Waist: [12, 20, 0],
		RightShoulder: [82, 0, -6],
		RightElbow: [4, 0, 0],
		LeftShoulder: [74, 0, 36],
		LeftElbow: [30, 0, 0],
	},
	through: {
		RightWrist: [-60, 0, 0],
		Waist: [16, 84, 0],
		Neck: [0, -30, 0],
		RightShoulder: [70, 0, -70],
		RightElbow: [22, 0, 0],
		LeftShoulder: [44, 0, -10],
		LeftElbow: [50, 0, 0],
	},
};

/** With a whole arm behind it, over the shoulder. */
const HURL: Swing = {
	back: {
		RightWrist: [30, 0, 0],
		Waist: [-10, -46, 0],
		Neck: [0, 34, 0],
		RightShoulder: [136, 0, 44],
		RightElbow: [98, 0, 0],
		LeftShoulder: [84, 0, 6],
		LeftElbow: [14, 0, 0],
	},
	hit: {
		RightWrist: [-30, 0, 0],
		Waist: [14, 30, 0],
		RightShoulder: [112, 0, 0],
		RightElbow: [8, 0, 0],
		LeftShoulder: [20, 0, -24],
		LeftElbow: [50, 0, 0],
	},
	through: {
		RightWrist: [-40, 0, 0],
		Waist: [26, 58, 0],
		Neck: [0, -24, 0],
		RightShoulder: [44, 0, -46],
		RightElbow: [20, 0, 0],
		LeftShoulder: [6, 0, -34],
		LeftElbow: [46, 0, 0],
	},
};
/** Right over their head, and away with it. */
const HEAVE: Swing = {
	back: {
		Waist: [-18, 0, 0],
		Neck: [10, 0, 0],
		RightShoulder: [172, 0, -8],
		RightElbow: [44, 0, 0],
		LeftShoulder: [172, 0, 8],
		LeftElbow: [44, 0, 0],
	},
	hit: {
		Waist: [14, 0, 0],
		RightShoulder: [118, 0, -6],
		RightElbow: [4, 0, 0],
		LeftShoulder: [118, 0, 6],
		LeftElbow: [4, 0, 0],
	},
	through: {
		Waist: [32, 0, 0],
		Neck: [-14, 0, 0],
		RightShoulder: [56, 0, -8],
		RightElbow: [6, 0, 0],
		LeftShoulder: [56, 0, 8],
		LeftElbow: [6, 0, 0],
	},
};
export function throwOf(thing: HeldId): Swing {
	// A lid goes off from across the chest, like a plate.
	if (thing === "lid") return BACKHAND;
	return HELD[thing].big ? HEAVE : HURL;
}

const LIGHTS: Record<MeleeId, ReadonlyArray<Swing>> = {
	...heldTable(({ big }) => (big ? [FOREHAND, BACKHAND, CHOP] : [RAKE, RIP, CHOP])),
	fists: [LEFT_HOOK, HOOK, LEFT_HOOK],
	knuckles: [LEFT_HOOK, HOOK, LEFT_HOOK],
	bat: [FOREHAND, BACKHAND, CHOP],
	crowbar: [RAKE, RIP, CHOP],
};
/** Where each of them comes from, as whoever throws it sees it. */
export type Side = "left" | "right" | "above";
const SIDES: Record<MeleeId, ReadonlyArray<Side>> = {
	...heldTable((): ReadonlyArray<Side> => ["right", "left", "above"]),
	fists: ["left", "right", "left"],
	knuckles: ["left", "right", "left"],
	bat: ["right", "left", "above"],
	crowbar: ["right", "left", "above"],
};
const HEAVIES: Record<MeleeId, Swing> = {
	...heldTable(({ big }) => (big ? BIG_SWING : CHOP)),
	fists: HAYMAKER,
	knuckles: HAYMAKER,
	bat: BIG_SWING,
	crowbar: CHOP,
};

export function swingOf(weapon: MeleeId, strike: Strike, step: number): Swing {
	return strike === "heavy" ? HEAVIES[weapon] : LIGHTS[weapon][step % LIGHTS[weapon].size()];
}

export function sideOf(weapon: MeleeId, step: number): Side {
	return SIDES[weapon][step % SIDES[weapon].size()];
}

/** The light strike that answers a parried one. Theirs came at one side of them, so it goes in on the other. */
export function answerTo(theirs: Side, weapon: MeleeId): number {
	return math.max(0, SIDES[weapon].indexOf(theirs));
}

/** Which hand does the work. Weapons are always held in the right one. */
export function handOf(weapon: MeleeId, strike: Strike, step: number): "LeftHand" | "RightHand" {
	return isBareHanded(weapon) && strike === "light" && step % 2 === 0 ? "LeftHand" : "RightHand";
}

export const PISTOL_LOW: FightPose = {
	RightShoulder: [38, 0, -8],
	RightElbow: [42, 0, 0],
	LeftShoulder: [40, 0, 22],
	LeftElbow: [52, 0, 0],
};
export const PISTOL_UP: FightPose = {
	Waist: [0, 14, 0],
	RightShoulder: [90, 0, -8],
	RightElbow: [0, 0, 0],
	LeftShoulder: [82, 0, 40],
	LeftElbow: [22, 0, 0],
};
export const SHOTGUN_LOW: FightPose = {
	Waist: [0, 12, 0],
	RightShoulder: [30, 0, -6],
	RightElbow: [60, 0, 0],
	LeftShoulder: [58, 0, 34],
	LeftElbow: [34, 0, 0],
};
export const SHOTGUN_UP: FightPose = {
	Waist: [0, 26, 0],
	Neck: [4, -20, 0],
	RightShoulder: [68, 0, 8],
	RightElbow: [22, 0, 0],
	LeftShoulder: [86, 0, 44],
	LeftElbow: [16, 0, 0],
};
/** One hand steadies the gun while the other goes for a round. */
export const RELOADING: FightPose = {
	Waist: [8, 6, 0],
	Neck: [16, 0, 0],
	RightShoulder: [54, 0, -16],
	RightElbow: [74, 0, 0],
	LeftShoulder: [50, 0, 28],
	LeftElbow: [92, 0, 0],
};
/** And that other hand at the belt, for the next one. */
export const RELOADING_BELT: FightPose = {
	...RELOADING,
	LeftShoulder: [4, 0, -10],
	LeftElbow: [62, 0, 0],
};

/**
 * Putting somebody to sleep from behind, without a scratch: one arm round them, the other hand strokes their hair, and
 * both rock from side to side. They fight it for a moment, and then it is really rather nice.
 */
export const LULLS: ReadonlyArray<FightPose> = [
	{
		Waist: [-6, 8, 9],
		Neck: [-10, 0, -12],
		RightShoulder: [88, 0, -30],
		RightElbow: [64, 0, 0],
		LeftShoulder: [138, 0, 8],
		LeftElbow: [58, 0, 0],
	},
	{
		Waist: [-6, -8, -9],
		Neck: [-10, 0, 12],
		RightShoulder: [88, 0, -30],
		RightElbow: [64, 0, 0],
		LeftShoulder: [120, 0, -6],
		LeftElbow: [40, 0, 0],
	},
];
/** Wide awake, not so sure any more, and gone. */
export const NODS_OFF: readonly [FightPose, FightPose, FightPose] = [
	{
		Waist: [6, 0, 0],
		Neck: [16, 0, 0],
		RightShoulder: [70, 0, 74],
		RightElbow: [70, 0, 0],
		LeftShoulder: [70, 0, -74],
		LeftElbow: [70, 0, 0],
	},
	{
		Waist: [2, 0, 10],
		Neck: [4, 0, 18],
		RightShoulder: [24, 0, 30],
		RightElbow: [30, 0, 0],
		LeftShoulder: [24, 0, -30],
		LeftElbow: [30, 0, 0],
	},
	{
		Waist: [-12, 0, -10],
		Neck: [-34, 0, -20],
		RightShoulder: [2, 0, 6],
		RightElbow: [6, 0, 0],
		LeftShoulder: [2, 0, -6],
		LeftElbow: [6, 0, 0],
	},
];
/** Both hands round the mouth, and everything behind it. */
export const HOLLERS: FightPose = {
	Waist: [12, 0, 0],
	Neck: [20, 0, 0],
	RightShoulder: [96, 0, 16],
	RightElbow: [122, 0, 0],
	LeftShoulder: [96, 0, -16],
	LeftElbow: [122, 0, 0],
};
