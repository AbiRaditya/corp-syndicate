/**
 * A heavy bag on a chain and a small one under a board. Both are pendulums,
 * and only ever swing on each player's own screen. What counts is how many
 * clean hits somebody lands one after the other, and it only counts for them.
 */

import { Point } from "shared/carry/carryRules";
import { finishStrike, MeleeSkill, Stance } from "shared/combat/melee";
import { MeleeId, Strike } from "shared/combat/weapons";
import { BagId } from "shared/family/home/toyNews";

export interface BagPlace {
	readonly id: BagId;
	/** Where it hangs, and how high the hook is. */
	readonly hook: Point;
	readonly height: number;
	/** From the hook to the middle of the bag. */
	readonly drop: number;
	/** Where somebody stands to hit it. */
	readonly stand: Point;
	readonly label: string;
}

export const BAGS: ReadonlyArray<BagPlace> = [
	{
		...{ id: "heavy", hook: { x: 79.6, z: -141.5 }, height: 9.6, drop: 5 },
		...{ stand: { x: 79.6, z: -144.4 }, label: "Work the heavy bag" },
	},
	{
		...{ id: "speed", hook: { x: 84.7, z: -149.6 }, height: 6.5, drop: 0.95 },
		...{ stand: { x: 82.4, z: -149.6 }, label: "Work the speed bag" },
	},
];

interface Feel {
	/** How strongly it comes back, and how quickly it calms down. */
	readonly pull: number;
	readonly calms: number;
	/** What a light and a heavy strike do to it, in radians a second. */
	readonly push: Record<Strike, number>;
	/** It cannot go farther than this. The small one hits its board there. */
	readonly most: number;
	/** How much of its speed it keeps when it does. */
	readonly bounces: number;
}

export const FEELS: Record<BagId, Feel> = {
	heavy: { pull: 9.4, calms: 1.7, push: { light: 0.85, heavy: 2.5 }, most: 0.85, bounces: 0 },
	speed: { pull: 150, calms: 2, push: { light: 24, heavy: 36 }, most: 1.2, bounces: 0.86 },
};

/** How far it hangs out of line along x and z, in radians, and how fast that changes. */
export interface Swing {
	x: number;
	z: number;
	vx: number;
	vz: number;
}

export function atRest(): Swing {
	return { x: 0, z: 0, vx: 0, vz: 0 };
}

/** `way` has a length of one. */
export function strikeBag(swing: Swing, id: BagId, way: Point, strike: Strike): void {
	const size = FEELS[id].push[strike];
	swing.vx += way.x * size;
	swing.vz += way.z * size;
}

const LONGEST_STEP = 1 / 60;
const STILL = 0.004;

/** Moves it on. Returns how hard it met its board, or 0. */
export function swingOn(swing: Swing, id: BagId, dt: number): number {
	const { bounces, calms, most, pull } = FEELS[id];
	let knock = 0;
	let left = math.min(dt, 0.1);
	while (left > 0) {
		const step = math.min(left, LONGEST_STEP);
		left -= step;
		const slower = math.exp(-calms * step);
		swing.vx = (swing.vx - swing.x * pull * step) * slower;
		swing.vz = (swing.vz - swing.z * pull * step) * slower;
		swing.x += swing.vx * step;
		swing.z += swing.vz * step;
		const far = math.sqrt(swing.x * swing.x + swing.z * swing.z);
		if (far <= most) continue;
		const [nx, nz] = [swing.x / far, swing.z / far];
		const out = swing.vx * nx + swing.vz * nz;
		[swing.x, swing.z] = [nx * most, nz * most];
		if (out <= 0) continue;
		knock = math.max(knock, out);
		swing.vx -= nx * out * (1 + bounces);
		swing.vz -= nz * out * (1 + bounces);
	}
	return knock;
}

export function isStill({ vx, vz, x, z }: Swing): boolean {
	return math.abs(x) + math.abs(z) + (math.abs(vx) + math.abs(vz)) * 0.2 < STILL;
}

/** A fist goes this far past the hook, and not much to the side. */
const REACH: Record<BagId, number> = { heavy: 4.6, speed: 3.9 };
const IN_FRONT = 0.45;

/** Whether a strike from here, going this way, meets the bag. */
export function meetsBag({ hook, id }: Pick<BagPlace, "hook" | "id">, from: Point, way: Point): boolean {
	const [dx, dz] = [hook.x - from.x, hook.z - from.z];
	const far = math.sqrt(dx * dx + dz * dz);
	if (far > REACH[id] || far < 0.1) return false;
	return (dx * way.x + dz * way.z) / far > IN_FRONT;
}

/** Leather stops a fist as well as anybody does. A swing that seemed to meet nothing but air counts as one that landed. */
export function landsOnBag(
	stance: Stance,
	weapon: MeleeId,
	strike: Strike,
	step: number,
	now: number,
	skill: MeleeSkill,
): void {
	if (stance.phase !== "recover") return;
	stance.phase = strike;
	stance.chain = step;
	finishStrike(stance, weapon, true, now, skill);
}

/** Longer than this between two hits, and it starts from one again. */
export const KEEPS_UP = 1.5;

/** Hits in a row, and the most there have been this evening. */
export class Streak {
	public count = 0;
	public best = 0;
	private last = -math.huge;

	/** Returns whether that was more than ever before. */
	public hit(now: number): boolean {
		this.count = now - this.last <= KEEPS_UP ? this.count + 1 : 1;
		this.last = now;
		if (this.count <= this.best) return false;
		this.best = this.count;
		return true;
	}

	public isOver(now: number): boolean {
		return now - this.last > KEEPS_UP;
	}
}
