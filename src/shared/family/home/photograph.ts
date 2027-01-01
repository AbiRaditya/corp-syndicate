/** The family in front of the back wall, in two rows, each in their own way. */

import { Point } from "shared/carry/carryRules";
import { Posed, TraitId } from "shared/family/familyTypes";
import { Guest, Room } from "shared/family/home/freeTime";
import { GestureId } from "shared/family/home/gestures";
import { hasRoom, isClear } from "shared/family/home/hall";
import { Cue, Part, Scene } from "shared/family/home/scenes";

/** The camera stands by itself, and looks along +x. */
export const TRIPOD: Point = { x: 69.6, z: -96.6 };
/** Behind it, under the cloth. */
export const BEHIND_CAMERA: Point = { x: 66.9, z: -97.2 };
/** The middle of the front row. */
export const FRONT: Point = { x: 77.4, z: -94.6 };
const ROWS_APART = 2.6;
const ELBOW_ROOM = 2.7;
/** To the right of the middle as the camera sees it, which is towards +z. The Boss's place is left open. */
const PLACES: ReadonlyArray<readonly [number, number]> = [
	[-1, 0],
	[1, 0],
	[-0.5, 1],
	[0.5, 1],
	[-1.5, 1],
	[1.5, 1],
	[2, 0],
	[-2, 0],
];
export const MOST_IN_PICTURE = 7;
/** Whoever stands in here when it flashes is in it, whether they meant to be or not. */
export const IN_FRAME = { x0: 74, x1: 83.5, z0: -101.5, z1: -87.5 };
/** From pressing the button until the light, when everybody is there. Enough to run round to the front. */
export const COUNTS_FROM = 5;

/** How everybody stands when it matters. */
export const POSES: Record<TraitId, GestureId> = {
	cautious: "look round",
	quick: "two thumbs",
	steady: "shoulders in",
	hothead: "fists",
	loyal: "salute",
	copycat: "say cheese",
	loner: "sulk",
	grudge: "watching you",
	greedy: "count",
	showoff: "posing",
	scaredy: "hide",
	prankster: "show none",
	chatterbox: "chatting",
	sleepyhead: "dozing",
};
/** What the Boss does when nobody can wait any longer. */
export const BOSS_POSE: GestureId = "say cheese";

const SAYS: ReadonlyArray<string> = [
	"Nobody blink. I mean it.",
	"Which one's my good side? Trick question.",
	"Is it going to flash? Tell me when it— oh.",
	"Move in! Closer! Not you.",
	"Mind the hat.",
];

/** A place in it, across and back, as a place in the hall. */
function placeAt(across: number, back: number): Point {
	return { x: FRONT.x + back, z: FRONT.z + across };
}

export function isInFrame({ x, z }: Point): boolean {
	return x > IN_FRAME.x0 && x < IN_FRAME.x1 && z > IN_FRAME.z0 && z < IN_FRAME.z1;
}

/** Where somebody stood, for the one who develops it. */
export function posed(id: number, pose: string, { x, z }: Point): Posed {
	const round = (value: number) => math.floor(value * 10 + 0.5) / 10;
	return { id, pose, across: round(z - FRONT.z), back: round(x - FRONT.x) };
}

/** Everybody who can come, and when to hold still. Nothing when there is nobody. */
export function sitting(room: Room, line: number): Scene | undefined {
	const comes = room.guests.filter((each) => each.busy !== true && each.engaged !== true);
	const ids = comes.map(({ id }) => id);
	const others = { guests: room.guests.filter(({ id }) => !ids.includes(id)) };
	const cast = new Array<Part>();
	const cues = new Array<Cue>();
	for (const [across, back] of PLACES) {
		const guest: Guest | undefined = comes[cast.size()];
		if (guest === undefined || cast.size() >= MOST_IN_PICTURE) break;
		const at = placeAt(across * ELBOW_ROOM, back * ROWS_APART);
		if (!isClear(at) || !hasRoom(at, guest.id, others)) continue;
		const index = cast.size();
		cast.push({ id: guest.id, at, facing: -90, prop: "none" });
		const says = index === 0 ? SAYS[line % SAYS.size()] : undefined;
		const act = { seconds: 20, gesture: POSES[guest.trait], line: says };
		cues.push({ at: 0.3 + index * 0.35, who: guest.id, act });
	}
	if (cast.size() === 0) return undefined;
	return { id: "photograph", cast, cues, length: 40 };
}
