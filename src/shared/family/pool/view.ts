/** What passes between the table and the player's screen. */

import { Ball, FASTEST, Flat, POCKETS, Stroke } from "shared/family/pool/physics";
import { Frame } from "shared/family/pool/rules";

/** Everybody nearby sees a shot, so everybody gets how it starts. */
export interface PoolRoll {
	readonly kind: "roll";
	readonly middle: Vector3;
	/** The things on the table, by the number of the ball. */
	readonly things: ReadonlyArray<{ readonly id: number; readonly thing: PVInstance }>;
	readonly balls: ReadonlyArray<Ball>;
	readonly stroke: Stroke;
	/** Whose cue it is, and how long that takes to get to the ball. Both are drawn from this one message. */
	readonly by?: Model;
	readonly after: number;
}
/** Only for whoever is playing. The Boss is always 0 in the frame. */
export interface PoolView {
	readonly kind: "view";
	/** "after" is the moment in which everybody takes in what has just happened. */
	readonly phase: "yours" | "theirs" | "rolling" | "after" | "over";
	readonly middle: Vector3;
	/** Halfway between the two tables, along x. The camera hangs there. */
	readonly aisle: number;
	readonly frame: Frame;
	readonly name: string;
	/** How they play, in one line. */
	readonly plays: string;
	readonly note: string;
	/** They have fallen asleep over their turn. */
	readonly asleep: boolean;
	/** Themselves, so the camera knows where to look. */
	readonly body?: Model;
}
export interface PoolEnd {
	readonly kind: "end";
}
export type PoolNews = PoolRoll | PoolView | PoolEnd;

export interface PoolShot {
	readonly stroke: Stroke;
	/** Where the white ball was put first. */
	readonly from?: Flat;
	/** The pocket that was called for the eight. */
	readonly pocket?: number;
}
export type PoolAsk =
	| ({ readonly kind: "shoot" } & PoolShot)
	/** Only so the Boss can walk to where they will need to stand. */
	| ({ readonly kind: "aim" } & PoolShot)
	| { readonly kind: "leave" }
	| { readonly kind: "wake" }
	| { readonly kind: "again" };

/** The softest shot that still counts as one. */
export const SOFTEST = 0.8;
/** Only a break is hit with everything somebody has. */
export const HARDEST = FASTEST * 0.75;

function isNumber(value: unknown): value is number {
	return typeIs(value, "number") && value === value && math.abs(value) < 1000;
}

/** Whatever a screen sends, only a shot somebody could really play comes out. */
export function readShot(value: unknown): PoolShot | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { stroke, from, pocket } = value as { stroke?: unknown; from?: unknown; pocket?: unknown };
	if (!typeIs(stroke, "table")) return undefined;
	const { x, z, side, top } = stroke as Partial<Record<keyof Stroke, unknown>>;
	if (!isNumber(x) || !isNumber(z) || !isNumber(side) || !isNumber(top)) return undefined;
	const speed = math.sqrt(x * x + z * z);
	if (speed < 0.01) return undefined;
	const kept = math.clamp(speed, SOFTEST, FASTEST) / speed;
	// The tip slips off anywhere beyond the edge of a round.
	const off = math.max(1, math.sqrt(side * side + top * top));
	const put = typeIs(from, "table") ? (from as { x?: unknown; z?: unknown }) : undefined;
	return {
		stroke: { x: x * kept, z: z * kept, side: side / off, top: top / off },
		from: put !== undefined && isNumber(put.x) && isNumber(put.z) ? { x: put.x, z: put.z } : undefined,
		pocket: isNumber(pocket) && pocket % 1 === 0 && pocket >= 0 && pocket < POCKETS.size() ? pocket : undefined,
	};
}

export function readAsk(value: unknown): PoolAsk | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { kind } = value as { kind?: unknown };
	if (kind === "leave" || kind === "wake" || kind === "again") return { kind };
	const shot = kind === "shoot" || kind === "aim" ? readShot(value) : undefined;
	return shot !== undefined ? { kind: kind === "aim" ? "aim" : "shoot", ...shot } : undefined;
}
