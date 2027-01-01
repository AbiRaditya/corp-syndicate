/** What you leave behind you: things knocked over, and a door that drops. Times and places only. */

import { Box, overlap, rectBox } from "shared/chase/boxes";
import { Rect, Spot } from "shared/world/districtLayout";

/** Slower than this it only leans on the thing. */
export const TOPPLES_AT = 11;
/** From the knock to lying in the road, how long it tumbles about, and when somebody has cleared it away. */
export const FALLS_SECONDS = 0.45;
export const TUMBLES_SECONDS = 1.9;
export const LIES_SECONDS = 16;
/** Nobody drives faster than this over what lies there. */
export const OVER_IT = 15;
/** What it costs whoever clips it, and how near is near enough. */
export const CLIP_TAKES = 0.05;
const CLIPS = 1.1;

export interface Spill {
	readonly rect: Rect;
	readonly knockedAt: number;
	/** Who has already met it while it tumbled. Once is enough. */
	readonly met: Set<number>;
}

export function clips(car: Box, post: Spot): boolean {
	return overlap(car, { at: post, yaw: 0, long: CLIPS, wide: CLIPS }) !== undefined;
}

/** What it does to a car in it: nothing, slow it down, or stop its driver for a moment. */
export function spillDoes(spill: Spill, car: Box, now: number): "nothing" | "slows" | "dazes" {
	const since = now - spill.knockedAt;
	if (since < FALLS_SECONDS || since > LIES_SECONDS) return "nothing";
	if (overlap(car, rectBox(spill.rect)) === undefined) return "nothing";
	return since < FALLS_SECONDS + TUMBLES_SECONDS ? "dazes" : "slows";
}

/** How high a door hangs this long after it was let go. */
export function doorHeight(
	since: number,
	{ full, drops, stays, rises }: { full: number; drops: number; stays: number; rises: number },
): number {
	if (since < drops) return full * (1 - math.max(0, since / drops) ** 2);
	if (since < drops + stays) return 0;
	return full * math.min(1, (since - drops - stays) / rises);
}
