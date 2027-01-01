/**
 * A place where jobs happen, as plain data in studs: what is solid, where
 * people walk, hide and work. Seen from the street x grows to the right and z
 * shrinks going in. Floors are boxes too, so there can be one above another.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";

export type Span = readonly [number, number];

/** Something solid. What is clear can be seen and shot through, like a railing or a window. */
export interface Solid extends Block {
	readonly clear?: boolean;
	/** Only there to be walked into: a finished model shows what it is. */
	readonly unseen?: boolean;
	/** A step: seen, but feet walk on the slope over it. */
	readonly step?: boolean;
}

/** What feet walk on where there are stairs. Drawn as steps, and smooth to run up. */
export interface Slope {
	readonly from: Vector3;
	readonly to: Vector3;
	readonly width: number;
}

/** A spot on any floor. */
export interface High extends Spot {
	readonly y?: number;
}

export interface Opening {
	readonly from: number;
	readonly to: number;
	/** From the floor of the wall. */
	readonly height?: number;
	readonly above?: number;
}

const WALL = 2;
const DOOR = 13;
const RAIL = 3.4;
/** A flight of stairs climbs this much with every step, and every step is this deep. */
const RISE = 1;
const RUN = 1.5;

export interface WallStyle {
	readonly look?: Look;
	readonly thick?: number;
	/** The floor it stands on. */
	readonly from?: number;
	readonly clear?: boolean;
}

/** Puts a place together. Everything ends up in `solids`, in the order it was built. */
export class Plan {
	public readonly solids = new Array<Solid>();
	public readonly slopes = new Array<Slope>();

	public box(
		name: string,
		look: Look,
		x: Span,
		z: Span,
		y: Span,
		more: Partial<Pick<Solid, "clear" | "unseen" | "step">> = {},
	): void {
		this.solids.push({ name, look, x0: x[0], x1: x[1], y0: y[0], y1: y[1], z0: z[0], z1: z[1], ...more });
	}

	/** A straight wall along x or z, with openings that go through it at any height. */
	public wall(
		name: string,
		axis: "x" | "z",
		at: number,
		along: Span,
		height: number,
		openings: ReadonlyArray<Opening> = [],
		{ look = "brick", thick = WALL, from = 0, clear }: WallStyle = {},
	): void {
		const put = (part: string, run: Span, y: Span) => {
			if (run[1] - run[0] < 0.05 || y[1] - y[0] < 0.05) return;
			const across: Span = [at, at + thick];
			if (axis === "x") this.box(name + part, look, run, across, y, { clear });
			else this.box(name + part, look, across, run, y, { clear });
		};
		let cursor = along[0];
		for (const each of openings) {
			const sill = from + (each.above ?? 0);
			const head = sill + (each.height ?? DOOR);
			put("", [cursor, each.from], [from, from + height]);
			put("Sill", [each.from, each.to], [from, sill]);
			put("Lintel", [each.from, each.to], [head, from + height]);
			cursor = each.to;
		}
		put("", [cursor, along[1]], [from, from + height]);
	}

	/** A floor up in the air, with its top at `y`. */
	public deck(name: string, x: Span, z: Span, y: number, look: Look = "metal"): void {
		this.box(name, look, x, z, [y - 1, y]);
	}

	/** Keeps people from falling, and hides nobody. */
	public rail(name: string, axis: "x" | "z", at: number, along: Span, y: number): void {
		const style: WallStyle = { look: "metal", thick: 0.4, from: y, clear: true };
		this.wall(name, axis, at - 0.2, along, RAIL, [], style);
	}

	/** From one floor to a higher one. `foot` is where it starts, and it climbs towards `way`. Returns how long it is. */
	public stairs(
		name: string,
		across: Span,
		foot: number,
		axis: "x" | "z",
		way: 1 | -1,
		y: Span,
		look: Look = "metal",
		heap = false,
		/** How deep every step is. Deep ones make a ramp that cars could use as well. */
		run = RUN,
	): number {
		const steps = math.ceil((y[1] - y[0]) / RISE);
		for (let i = 0; i < steps; i++) {
			const [near, far] = [foot + way * i * run, foot + way * (i + 1) * run];
			const along: Span = [math.min(near, far), math.max(near, far)];
			const top = math.min(y[1], y[0] + (i + 1) * RISE);
			// A heap is solid. Stairs are only where they are low, so that one can walk below the upper half.
			const rise: Span = [heap || top - y[0] < 7 ? y[0] : top - 1.4, top];
			if (axis === "z") this.box(name, look, across, along, rise, { step: true });
			else this.box(name, look, along, across, rise, { step: true });
		}
		const middle = (across[0] + across[1]) / 2;
		// From half a step before the first edge, so that the slope touches every edge.
		const [start, finish] = [foot - way * run, foot + way * (steps - 1) * run];
		const spot = (at: number, height: number) =>
			axis === "z" ? new Vector3(middle, height, at) : new Vector3(at, height, middle);
		this.slopes.push({ from: spot(start, y[0]), to: spot(finish, y[1]), width: across[1] - across[0] });
		return steps * run;
	}
}

/** The same solids with a way through those of one name: `hole` from above, up to `top`. */
export function cutThrough(
	solids: ReadonlyArray<Solid>,
	name: string,
	hole: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number },
	top: number,
): ReadonlyArray<Solid> {
	const out = new Array<Solid>();
	for (const each of solids) {
		const { x0, x1, y1, z0, z1 } = each;
		const inside = x0 < hole.x1 && x1 > hole.x0 && z0 < hole.z1 && z1 > hole.z0;
		if (each.name !== name || !inside) {
			out.push(each);
			continue;
		}
		const alongX = x1 - x0 > z1 - z0;
		const left = alongX ? { ...each, x1: hole.x0 } : { ...each, z1: hole.z0 };
		const right = alongX ? { ...each, x0: hole.x1 } : { ...each, z0: hole.z1 };
		const over = alongX
			? { ...each, name: `${name}Lintel`, x0: hole.x0, x1: hole.x1, y0: top }
			: { ...each, name: `${name}Lintel`, z0: hole.z0, z1: hole.z1, y0: top };
		for (const part of [left, right]) if (part.x1 - part.x0 > 0.05 && part.z1 - part.z0 > 0.05) out.push(part);
		if (y1 - top > 0.05) out.push(over);
	}
	return out;
}

/** What a place has to say about itself, for any job that is set in it. */
export interface Place {
	readonly name: string;
	readonly bounds: Rect;
	readonly solids: ReadonlyArray<Solid>;
	readonly slopes: ReadonlyArray<Slope>;
}
