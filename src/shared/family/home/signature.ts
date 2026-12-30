/**
 * What makes somebody that one person, before anybody reads a name: how they
 * stand, how they lean, how they walk and how they say hello. All of it follows
 * from what is already saved, so it stays the same for life and is never stored.
 */

import { FightPose } from "shared/combat/poses";
import { Recruit, TraitId } from "shared/family/familyTypes";
import { EasePose } from "shared/family/home/beats";
import { GestureId } from "shared/family/home/gestures";

interface Stance {
	/** Follows "Stands". */
	readonly text: string;
	readonly pose: EasePose;
}

/** Their trait shows in how they stand. */
export const STANCES_AT_EASE: Record<TraitId, Stance> = {
	cautious: {
		text: "with one arm across, ready to step back",
		pose: { LeftShoulder: [30, 0, 26], LeftElbow: [92, 0, 0], RightShoulder: [6, 0, 6], Neck: [-4, 0, 0] },
	},
	quick: {
		text: "on their toes, hands never still",
		pose: { Waist: [-6, 0, 0], RightElbow: [70, 0, 0], LeftElbow: [54, 0, 0], RightShoulder: [6, 0, 10] },
	},
	steady: {
		text: "with both feet planted and hands behind the back",
		pose: {
			Waist: [3, 0, 0],
			RightShoulder: [-32, 0, -10],
			RightElbow: [36, 0, 0],
			LeftShoulder: [-32, 0, 10],
			LeftElbow: [36, 0, 0],
		},
	},
	hothead: {
		text: "with fists closed and chin forward",
		pose: {
			Waist: [-8, 0, 0],
			Neck: [8, 0, 0],
			RightShoulder: [4, 0, 22],
			RightElbow: [42, 0, 0],
			LeftShoulder: [4, 0, -22],
			LeftElbow: [42, 0, 0],
		},
	},
	loyal: {
		text: "straight, hands folded, waiting for a word",
		pose: {
			RightShoulder: [22, 0, -22],
			RightElbow: [30, 0, 0],
			LeftShoulder: [22, 0, 22],
			LeftElbow: [30, 0, 0],
			Neck: [2, 0, 0],
		},
	},
	copycat: {
		text: "with their head tilted, watching how others do it",
		pose: { Neck: [2, 0, 16], RightShoulder: [2, 0, 8], LeftShoulder: [30, 0, 20], LeftElbow: [110, 0, 0] },
	},
	loner: {
		text: "turned half away, collar up",
		pose: { Waist: [-4, 26, 0], Neck: [-14, 14, 0], RightShoulder: [10, 0, -6], LeftShoulder: [10, 0, 6] },
	},
	grudge: {
		text: "with crossed arms and a long look",
		pose: {
			RightShoulder: [44, 0, -30],
			RightElbow: [96, 0, 0],
			LeftShoulder: [34, 0, 30],
			LeftElbow: [104, 0, 0],
			Neck: [-10, 0, 0],
		},
	},
	greedy: {
		text: "rubbing two fingers together",
		pose: {
			Waist: [-8, 0, 0],
			Neck: [-8, 0, 0],
			RightShoulder: [34, 0, -6],
			RightElbow: [104, 0, 0],
			LeftShoulder: [28, 0, 10],
			LeftElbow: [86, 0, 0],
		},
	},
	showoff: {
		text: "with a hand on the hip and a shoulder to the light",
		pose: {
			Waist: [6, -20, 0],
			Neck: [8, 14, 0],
			RightShoulder: [0, 0, 44],
			RightElbow: [84, 0, 0],
			LeftShoulder: [-6, 0, -8],
		},
	},
	scaredy: {
		text: "with their shoulders up to the ears",
		pose: {
			Waist: [-12, 0, 0],
			Neck: [10, 0, 0],
			RightShoulder: [52, 0, -14],
			RightElbow: [122, 0, 0],
			LeftShoulder: [52, 0, 14],
			LeftElbow: [122, 0, 0],
		},
	},
	prankster: {
		text: "with something behind their back",
		pose: { Waist: [-4, -10, 0], Neck: [4, 0, -12], RightShoulder: [-30, 0, -12], RightElbow: [48, 0, 0] },
	},
	chatterbox: {
		text: "leaning in, one hand already talking",
		pose: { Waist: [-10, 0, 0], Neck: [8, 0, 6], RightShoulder: [34, 0, 16], RightElbow: [86, 0, 0] },
	},
	sleepyhead: {
		text: "as if the wall will catch them",
		pose: { Waist: [-10, 0, 6], Neck: [-20, 0, 12], RightShoulder: [-4, 0, 0], LeftShoulder: [6, 0, 0] },
	},
};

type Turn = readonly [number, number, number];
/** Which foot carries them. Added to how their trait stands. */
export const LEANS: ReadonlyArray<{ readonly id: string; readonly waist: Turn; readonly pose: EasePose }> = [
	{ id: "level", waist: [0, 0, 0], pose: {} },
	{ id: "left foot", waist: [0, 6, 5], pose: { RightHip: [12, 0, 8], RightKnee: [-22, 0, 0] } },
	{ id: "right foot", waist: [0, -6, -5], pose: { LeftHip: [12, 0, -8], LeftKnee: [-22, 0, 0] } },
	{ id: "wide", waist: [2, 0, 0], pose: { RightHip: [0, 0, 11], LeftHip: [0, 0, -11] } },
	{ id: "crossed", waist: [0, 8, 3], pose: { RightHip: [10, 0, -13], RightKnee: [-14, 0, 0] } },
	{ id: "heels", waist: [6, 0, 0], pose: { RightHip: [5, 0, 4], LeftHip: [5, 0, -4] } },
	{ id: "forward", waist: [-6, 0, 0], pose: { LeftHip: [16, 0, 0], LeftKnee: [-10, 0, 0] } },
];

interface Walk {
	readonly id: string;
	/** Follows "walks". */
	readonly text: string;
	/** Studs a second. */
	readonly pace: number;
	readonly pose: FightPose;
	/** Degrees the shoulders roll with every step. */
	readonly roll: number;
}
export const WALKS: ReadonlyArray<Walk> = [
	{ id: "stroll", text: "in no hurry", pace: 7.2, pose: {}, roll: 0 },
	{ id: "swagger", text: "shoulders first", pace: 7.4, pose: { Waist: [6, 0, 0], Neck: [6, 0, 0] }, roll: 11 },
	{ id: "brisk", text: "like they are late", pace: 9.6, pose: { Waist: [-10, 0, 0] }, roll: 0 },
	{
		id: "shuffle",
		text: "without lifting their feet",
		pace: 5.8,
		pose: { Waist: [-9, 0, 0], Neck: [-10, 0, 0] },
		roll: 4,
	},
	{
		id: "pockets",
		text: "with both hands in their pockets",
		pace: 7,
		pose: { RightShoulder: [-6, 0, 12], RightElbow: [40, 0, 0], LeftShoulder: [-6, 0, -12], LeftElbow: [40, 0, 0] },
		roll: 3,
	},
	{
		id: "march",
		text: "as if somebody were counting",
		pace: 8.4,
		pose: { Waist: [5, 0, 0], Neck: [4, 0, 0] },
		roll: 0,
	},
	{
		id: "behind",
		text: "with their hands behind their back",
		pace: 6.6,
		pose: {
			RightShoulder: [-34, 0, -10],
			RightElbow: [40, 0, 0],
			LeftShoulder: [-34, 0, 10],
			LeftElbow: [40, 0, 0],
		},
		roll: 0,
	},
	{ id: "bounce", text: "with a spring in every step", pace: 8.2, pose: { Neck: [6, 0, 0] }, roll: 7 },
];

interface Greeting {
	readonly gesture: GestureId;
	/** Follows "says hello with". */
	readonly text: string;
}
const GREETINGS: ReadonlyArray<Greeting> = [
	{ gesture: "nod", text: "a short nod" },
	{ gesture: "wave", text: "a big wave" },
	{ gesture: "salute", text: "two fingers to the forehead" },
	{ gesture: "point", text: "a finger pointed right at you" },
	{ gesture: "open arms", text: "open arms" },
	{ gesture: "chin up", text: "a lift of the chin" },
	{ gesture: "bow", text: "a bow nobody asked for" },
	{ gesture: "clap", text: "a round of applause" },
];
const TIPS_HAT: Greeting = { gesture: "tip hat", text: "a tip of the hat" };

export interface Signature {
	readonly stance: Stance;
	readonly lean: number;
	readonly walk: number;
	readonly greeting: Greeting;
}

/**
 * Everyone in a family has a number of their own, handed out once. Seven leans
 * and eight walks share no divisor, so it takes fifty-six more people before
 * the same two come up again, and by then the greeting has moved on.
 */
export function signatureOf({ id, trait, wardrobe }: Pick<Recruit, "id" | "trait" | "wardrobe">): Signature {
	const said = id * 3 + math.floor(id / GREETINGS.size()) + math.floor(id / (LEANS.size() * WALKS.size()));
	const greeting = GREETINGS[said % GREETINGS.size()];
	// Whoever wears a hat and would only have nodded does better.
	const tips = greeting.gesture === "nod" && wardrobe.home.hat !== "none";
	return {
		stance: STANCES_AT_EASE[trait],
		lean: (id * 3) % LEANS.size(),
		walk: (id * 5) % WALKS.size(),
		greeting: tips ? TIPS_HAT : greeting,
	};
}

/** For their file, in one breath. */
export function describeSignature(recruit: Pick<Recruit, "id" | "trait" | "wardrobe">): string {
	const { greeting, stance, walk } = signatureOf(recruit);
	return `Stands ${stance.text}. Walks ${WALKS[walk].text}. Says hello with ${greeting.text}.`;
}

/** Short enough to be written on a body, for every screen to draw. */
export function mannerOf(recruit: Pick<Recruit, "id" | "trait" | "wardrobe">): string {
	const { lean, walk } = signatureOf(recruit);
	return `${recruit.trait}/${lean}/${walk}`;
}

export interface Manner {
	/** Standing still, trait and foot together. */
	readonly rest: EasePose;
	readonly walk: Walk;
}

const known = new Map<string, Manner>();

export function readManner(value: unknown): Manner | undefined {
	if (!typeIs(value, "string")) return undefined;
	const before = known.get(value);
	if (before !== undefined) return before;
	const [trait, leanAt, walkAt] = value.split("/");
	const stance = STANCES_AT_EASE[trait as TraitId] as Stance | undefined;
	const lean = LEANS[tonumber(leanAt) ?? -1];
	const walk = WALKS[tonumber(walkAt) ?? -1];
	if (stance === undefined || lean === undefined || walk === undefined) return undefined;
	const [x, y, z] = stance.pose.Waist ?? [0, 0, 0];
	const [dx, dy, dz] = lean.waist;
	const manner: Manner = { rest: { ...stance.pose, ...lean.pose, Waist: [x + dx, y + dy, z + dz] }, walk };
	known.set(value, manner);
	return manner;
}
