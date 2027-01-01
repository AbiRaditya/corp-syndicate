/** The cat from number four. Nobody owns her. She sleeps where she likes, somewhere else every day, and comes when there is something in it for her. */

import { Point } from "shared/carry/carryRules";

export interface Nest extends Point {
	readonly id: string;
	/** How high it is over the floor. */
	readonly y: number;
	readonly facing: number;
	/** Where she jumps up from, and lands again. */
	readonly foot: Point;
}

export const NESTS: ReadonlyArray<Nest> = [
	{ id: "on the piano", x: 39, y: 4.38, z: -78.9, facing: 60, foot: { x: 42, z: -82.6 } },
	{ id: "on the safe", x: 82.2, y: 7.15, z: -105.6, facing: -90, foot: { x: 78.6, z: -101.4 } },
	{ id: "on the counter", x: 41.4, y: 3.92, z: -133.4, facing: 20, foot: { x: 41.4, z: -129.8 } },
	{ id: "under the plant", x: 79.3, y: 0.1, z: -124.4, facing: -60, foot: { x: 78.2, z: -123.4 } },
	{ id: "on the bin outside", x: 28.1, y: 3.52, z: -82.5, facing: -90, foot: { x: 25.2, z: -82.5 } },
	{ id: "on the newspaper box", x: 28.3, y: 3.94, z: -126, facing: -90, foot: { x: 25.2, z: -126 } },
	{ id: "on somebody's car", x: -20, y: 5.62, z: -109.5, facing: 90, foot: { x: -14, z: -109.5 } },
	{ id: "on the crates", x: -22.8, y: 2.5, z: -89.3, facing: 90, foot: { x: -19.6, z: -89.3 } },
	{ id: "on the window sill", x: 3.4, y: 3.52, z: -194.2, facing: 180, foot: { x: 3.4, z: -190.6 } },
];

/** Beside the plant, away from both doors. */
export const SAUCER: Point = { x: 77.6, z: -133.4 };
/** Where she sits while she drinks, and where somebody stands to fill it. */
export const AT_SAUCER: Point = { x: 77.4, z: -131.9 };

/** A new place every day, and never the same two days running. The block decides where the round begins. */
export function nestOn(day: number, block: number): Nest {
	const count = NESTS.size();
	// Four and nine have nothing in common, so she gets everywhere before she starts over.
	return NESTS[(((math.floor(day) * 4 + block * 7) % count) + count) % count];
}

export const TROTS = 11;
export const DRINKS_FOR = 7;
/** Then she washes, and is open to being touched. */
export const STAYS_FOR = 40;
/** Nobody has more than this much milk. */
export const HUNGRY_AGAIN = 30;

export const PETTED: ReadonlyArray<string> = [
	"She allows it.",
	"Two strokes. The third one will cost you.",
	"She has decided that you live here.",
	"A very small engine starts up.",
];
