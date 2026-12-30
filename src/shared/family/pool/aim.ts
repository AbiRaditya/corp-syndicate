/** Finding a shot: every way a ball can go into a pocket, straight or off a cushion. */

import {
	along,
	Ball,
	dot,
	FASTEST,
	Flat,
	FRICTION,
	long,
	minus,
	onSlate,
	POCKETS,
	RADIUS,
	SIDE,
	unit,
	WHITE,
} from "shared/family/pool/physics";

const WIDE = RADIUS * 2;
/** Anything thinner than this is not a shot anybody would try. */
const THINNEST = 0.28;

export interface Line {
	readonly target: Ball;
	/** Which way the white ball sets off. */
	readonly way: Flat;
	/** How hard, in studs a second, to get it there with a little to spare. */
	readonly speed: number;
	/** 1 is dead straight, 0 only brushes past. */
	readonly full: number;
	/** How far everything has to roll. */
	readonly far: number;
	readonly banks: boolean;
}

/** How close a ball lies to a straight line between two places. */
function gapTo(ball: Flat, from: Flat, to: Flat): number {
	const way = minus(to, from);
	const size = dot(way, way);
	const share = size > 0 ? math.clamp(dot(minus(ball, from), way) / size, 0, 1) : 0;
	return long(minus(ball, along(from, way, share)));
}

function speedFor(toBall: number, toPocket: number, full: number, banks: boolean): number {
	// Backwards: enough at the pocket, what the other ball needs, and what the white one loses on its way.
	const leaves = math.sqrt(2 * FRICTION * toPocket + 6);
	const hits = leaves / math.max(full, THINNEST) / 0.975;
	const sets = math.sqrt(hits * hits + 2 * FRICTION * toBall);
	return math.min(FASTEST, banks ? sets * 1.25 : sets);
}

export function linesFor(balls: ReadonlyArray<Ball>, targets: ReadonlyArray<Ball>): Array<Line> {
	const out = new Array<Line>();
	const white = balls.find(({ id }) => id === WHITE);
	if (white === undefined) return out;
	for (const target of targets) {
		const others = balls.filter(({ id }) => id !== WHITE && id !== target.id);
		const isFree = (from: Flat, to: Flat) => others.every((each) => gapTo(each, from, to) >= WIDE - 0.01);
		for (const pocket of POCKETS) {
			const leaves = unit(minus(pocket, target));
			const contact = along(target, leaves, -WIDE);
			const toPocket = long(minus(pocket, target));
			// A middle pocket does not take anything that comes along the cushion.
			if (!onSlate(contact) || !isFree(target, pocket) || (pocket.z === 0 && math.abs(leaves.x) < 0.6)) continue;
			const add = (from: Flat, first: Flat, before: number, banks: boolean) => {
				const full = dot(unit(minus(contact, from)), leaves);
				if (full < THINNEST || !isFree(from, contact)) return;
				const toBall = before + long(minus(contact, from));
				const speed = speedFor(toBall, toPocket, full, banks);
				out.push({ target, way: unit(minus(first, white)), speed, full, far: toBall + toPocket, banks });
			};
			add(white, contact, 0, false);
			for (const rail of [-SIDE, SIDE]) {
				// A cushion gives back less than it gets, so the way out is flatter than the way in.
				const [deep, wayOut] = [math.abs(rail - white.x), math.abs(rail - contact.x)];
				if (deep < 0.3 || wayOut < 0.3) continue;
				const share = deep / (deep + wayOut / 0.74);
				const cushion = { x: rail, z: white.z + (contact.z - white.z) * share };
				if (math.abs(cushion.z) < 0.6 || !isFree(white, cushion)) continue;
				add(cushion, cushion, long(minus(cushion, white)), true);
			}
		}
	}
	return out;
}
