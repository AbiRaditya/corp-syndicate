/** Finding a shot: every way a ball can go into a pocket, straight or off a cushion, and where to put the white one. */

import {
	along,
	Ball,
	dot,
	FASTEST,
	Flat,
	long,
	minus,
	onSlate,
	POCKETS,
	RADIUS,
	Roll,
	ROLLS,
	SIDE,
	unit,
	WHITE,
} from "shared/family/pool/physics";
import { Frame, HEAD_LINE, hasRoomFor } from "shared/family/pool/rules";

const WIDE = RADIUS * 2;
/** Anything thinner than this is not a shot anybody would try. */
const THINNEST = 0.24;
/** How straight a ball has to come at a middle pocket. */
const MIDDLE_ANGLE = 0.62;
/** Still this fast when it gets to the pocket. */
const ARRIVES = 2.4;

export interface Line {
	readonly target: Ball;
	/** By its number in POCKETS. */
	readonly pocket: number;
	/** Which way the white ball sets off. */
	readonly way: Flat;
	/** How hard, in studs a second, to get it there with a little to spare. */
	readonly speed: number;
	/** 1 is dead straight, 0 only brushes past. */
	readonly full: number;
	/** How far everything has to roll. */
	readonly far: number;
	readonly toPocket: number;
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
	// Backwards. A ball loses two sevenths of its speed before it rolls, and the rest to the cloth.
	const rolls = math.sqrt(ARRIVES * ARRIVES + 2 * ROLLS * toPocket);
	const leaves = rolls * 1.25;
	const hits = leaves / math.max(full, THINNEST) / 0.975;
	const sets = math.sqrt(hits * hits + 2 * ROLLS * toBall) * 1.12;
	return math.min(FASTEST * 0.62, banks ? sets * 1.2 : sets);
}

export function linesFor(balls: ReadonlyArray<Ball>, targets: ReadonlyArray<Ball>, banks = false): Array<Line> {
	const out = new Array<Line>();
	const white = balls.find(({ id }) => id === WHITE);
	if (white === undefined) return out;
	for (const target of targets) {
		const others = balls.filter(({ id }) => id !== WHITE && id !== target.id);
		const isFree = (from: Flat, to: Flat) => others.every((each) => gapTo(each, from, to) >= WIDE - 0.004);
		POCKETS.forEach(({ middle, mouth, x }, pocket) => {
			const leaves = unit(minus(mouth, target));
			const contact = along(target, leaves, -WIDE);
			const toPocket = long(minus(mouth, target));
			if (middle && leaves.x * math.sign(x) < MIDDLE_ANGLE) return;
			if (!onSlate(contact) || !isFree(target, mouth)) return;
			const add = (from: Flat, first: Flat, before: number, off: boolean) => {
				const full = dot(unit(minus(contact, from)), leaves);
				if (full < THINNEST || !isFree(from, contact)) return;
				const toBall = before + long(minus(contact, from));
				const speed = speedFor(toBall, toPocket, full, off);
				const way = unit(minus(first, white));
				out.push({ target, pocket, way, speed, full, far: toBall + toPocket, toPocket, banks: off });
			};
			add(white, contact, 0, false);
			if (!banks) return;
			for (const rail of [-SIDE + RADIUS, SIDE - RADIUS]) {
				const [deep, away] = [math.abs(rail - white.x), math.abs(rail - contact.x)];
				if (deep < 0.3 || away < 0.3) continue;
				const cushion = { x: rail, z: white.z + ((contact.z - white.z) * deep) / (deep + away) };
				if (math.abs(cushion.z) < 0.7 || !isFree(white, cushion)) continue;
				add(cushion, cushion, long(minus(cushion, white)), true);
			}
		});
	}
	return out;
}

/** A cushion never gives back exactly what it gets, so a shot off one is tried out a few times first. */
export function trueBank(line: Line, balls: ReadonlyArray<Ball>): Line | undefined {
	const white = balls.find(({ id }) => id === WHITE)!;
	const { pocket, speed, target, way } = line;
	const contact = along(target, unit(minus(POCKETS[pocket].mouth, target)), -WIDE);
	let best = way;
	let least = math.huge;
	for (let off = -9; off <= 9; off += 1) {
		const angle = math.rad(off);
		const tried = {
			x: way.x * math.cos(angle) - way.z * math.sin(angle),
			z: way.x * math.sin(angle) + way.z * math.cos(angle),
		};
		const alone = new Roll([white], { x: tried.x * speed, z: tried.z * speed, side: 0, top: 0 });
		const [ball] = alone.balls;
		let near = math.huge;
		for (let i = 0; i < 160 && !alone.isOver(); i++) {
			alone.advance(1 / 90);
			near = math.min(near, long(minus(ball, contact)));
		}
		if (near < least) [best, least] = [tried, near];
	}
	if (least >= 0.16) return undefined;
	const { first } = new Roll(balls, { x: best.x * speed, z: best.z * speed, side: 0, top: 0 }).finish();
	return first === target.id ? { ...line, way: best } : undefined;
}

/** The best place to put a white ball that is in hand: straight behind something easy. */
export function placeFor(frame: Frame, targets: ReadonlyArray<Ball>): Flat | undefined {
	const { balls, inHand } = frame;
	const others = balls.filter(({ id }) => id !== WHITE);
	let best: Flat | undefined;
	let most = -math.huge;
	for (const target of targets) {
		for (const { middle, mouth, x } of POCKETS) {
			const leaves = unit(minus(mouth, target));
			if (middle && leaves.x * math.sign(x) < MIDDLE_ANGLE) continue;
			if (others.some((each) => each.id !== target.id && gapTo(each, target, mouth) < WIDE)) continue;
			for (const back of [0.9, 1.4, 2, 3]) {
				const at = along(target, leaves, -back);
				if (!hasRoomFor(at, others, inHand)) continue;
				if (others.some((each) => each.id !== target.id && gapTo(each, at, target) < WIDE)) continue;
				const value = -long(minus(mouth, target)) - math.abs(back - 1.4) * 0.3;
				if (value > most) [best, most] = [at, value];
			}
		}
	}
	return best;
}

/** Somewhere allowed, if nothing better comes to mind. */
export function anyPlace({ balls, inHand }: Frame): Flat {
	for (let z = HEAD_LINE + 0.2; z < 4; z += 0.3)
		for (const x of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) if (hasRoomFor({ x, z }, balls, inHand)) return { x, z };
	return { x: 0, z: HEAD_LINE + 0.2 };
}
