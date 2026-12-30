/** What passes between the table and the player's screen. */

import { Ball, FASTEST, Flat } from "shared/family/pool/physics";

/** Everybody nearby sees a shot, so everybody gets how it starts. */
export interface PoolRoll {
	readonly kind: "roll";
	readonly middle: Vector3;
	/** The things on the table, by the number of the ball. */
	readonly things: ReadonlyArray<{ readonly id: number; readonly thing: BasePart }>;
	readonly balls: ReadonlyArray<Ball>;
	readonly push: Flat;
}
/** Only for whoever is playing. */
export interface PoolView {
	readonly kind: "view";
	readonly phase: "yours" | "theirs" | "rolling" | "over";
	readonly middle: Vector3;
	readonly balls: ReadonlyArray<Ball>;
	readonly name: string;
	/** How they play, in one line. */
	readonly plays: string;
	/** Balls still to go, yours and theirs. */
	readonly left: readonly [number, number];
	readonly note: string;
	/** They have fallen asleep over their turn. */
	readonly asleep: boolean;
}
export interface PoolEnd {
	readonly kind: "end";
}
export type PoolNews = PoolRoll | PoolView | PoolEnd;

export type PoolAsk =
	| { readonly kind: "shoot"; readonly x: number; readonly z: number }
	| { readonly kind: "leave" }
	| { readonly kind: "wake" }
	| { readonly kind: "again" };

/** The softest shot that still counts as one. */
export const SOFTEST = 1.5;

/** Whatever a screen sends, only a shot somebody could really play comes out. */
export function readShot(x: unknown, z: unknown): Flat | undefined {
	if (!typeIs(x, "number") || !typeIs(z, "number") || x !== x || z !== z) return undefined;
	const speed = math.sqrt(x * x + z * z);
	if (speed < 0.01 || speed === math.huge) return undefined;
	const kept = math.clamp(speed, SOFTEST, FASTEST) / speed;
	return { x: x * kept, z: z * kept };
}

export function readAsk(value: unknown): PoolAsk | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { kind, x, z } = value as { kind?: unknown; x?: unknown; z?: unknown };
	if (kind === "leave" || kind === "wake" || kind === "again") return { kind };
	const push = kind === "shoot" ? readShot(x, z) : undefined;
	return push !== undefined ? { kind: "shoot", ...push } : undefined;
}
