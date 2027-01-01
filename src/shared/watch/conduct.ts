/** What somebody in borrowed work clothes may do, and what makes people look twice. */

import { At, STOREY } from "shared/watch/senses";

export interface Conduct {
	readonly fights: boolean;
	readonly carries: boolean;
	readonly tosses: boolean;
	readonly runs: boolean;
	/** Where nobody in these clothes has any business. */
	readonly offLimits: boolean;
	/** Close in front of somebody who knows everybody who works here. */
	readonly faced: boolean;
	/** How many others stand around them. */
	readonly among: number;
}

export type Slip = "fights" | "carries" | "tosses" | "runs" | "offLimits" | "faced";
const WORST_FIRST: ReadonlyArray<Slip> = ["fights", "carries", "tosses", "offLimits", "runs", "faced"];
/** How much of a stranger they look like then. */
const LOOKS: Record<Slip, number> = { fights: 1, carries: 0.8, tosses: 0.8, offLimits: 0.7, runs: 0.6, faced: 0.6 };
/** Nobody knows every face in a crowd. */
const IN_A_CROWD = 0.5;
const CROWD = 2;

/** This near, in front of them, they get a good look at a face. */
export const FACE_REACH = 8;
/** This near to somebody you are one of them. */
export const CROWD_REACH = 9;

/** The worst thing about them, if anything is wrong at all. */
export function slipOf(conduct: Conduct): Slip | undefined {
	return WORST_FIRST.find((slip) => conduct[slip]);
}

/** How much of what would be seen of a stranger is seen of them: 0 while they fit in. */
export function standsOut(conduct: Conduct): number {
	const slip = slipOf(conduct);
	if (slip === undefined) return 0;
	const hides = conduct.among >= CROWD && (slip === "faced" || slip === "runs");
	return LOOKS[slip] * (hides ? IN_A_CROWD : 1);
}

export function countNear(at: At, others: ReadonlyArray<At>, reach = CROWD_REACH): number {
	let near = 0;
	for (const { x, y, z } of others)
		if (math.abs(y - at.y) < STOREY && (x - at.x) ** 2 + (z - at.z) ** 2 <= reach * reach) near += 1;
	return near;
}
