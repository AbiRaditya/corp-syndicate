/**
 * A short game of pool. Everybody has a color. Clear yours, then the black one,
 * and that is it. Nothing can be lost in one stroke: a black ball that drops too
 * early simply comes back.
 */

import { Ball, BLACK, END, long, minus, RADIUS, Result, SIDE, WHITE } from "shared/family/pool/physics";
import { Rng } from "shared/rng";

/** Who is at the table: the one who began, or the other. */
export type Turn = 0 | 1;
export const COLORS = ["red", "gold"] as const;
const OF: ReadonlyArray<ReadonlyArray<number>> = [
	[1, 2, 3],
	[4, 5, 6],
];

export interface Frame {
	readonly balls: ReadonlyArray<Ball>;
	readonly turn: Turn;
	/** Whether the black one is in it. Without it the game is over when a color is gone. */
	readonly black: boolean;
	readonly winner?: Turn;
}

export interface Verdict {
	readonly frame: Frame;
	/** Their own balls that went in, and the other one's. */
	readonly own: number;
	readonly gift: number;
	/** The white ball went in, or touched nothing. */
	readonly foul: boolean;
	/** They stay at the table. */
	readonly again: boolean;
}

/** Where the white one lies at the start, and wherever it comes back. */
const HEAD = { x: 0, z: 2.7 };
const FOOT = { x: 0, z: -1.7 };

export function ownBalls(turn: Turn, balls: ReadonlyArray<Ball>): ReadonlyArray<Ball> {
	return balls.filter(({ id }) => OF[turn].includes(id));
}

/** What they may play now: their own color, or the black one when that is all there is left. */
export function targetsOf({ balls, turn }: Frame): ReadonlyArray<Ball> {
	const own = ownBalls(turn, balls);
	return own.size() > 0 ? own : balls.filter(({ id }) => id === BLACK);
}

/** A few balls close together, never twice the same. */
export function newFrame(rng: Rng, each: 1 | 2 | 3, black: boolean, turn: Turn = 0): Frame {
	const ids = new Array<number>();
	for (let i = 0; i < each; i++) ids.push(OF[0][i], OF[1][i]);
	if (black) ids.insert(math.min(3, ids.size()), BLACK);
	const balls: Array<Ball> = [{ id: WHITE, ...HEAD }];
	const wide = RADIUS * 2 + 0.03;
	let [row, column] = [0, 0];
	for (const id of ids) {
		const loose = () => (rng.nextNumber() - 0.5) * 0.02;
		balls.push({ id, x: FOOT.x + (column - row / 2) * wide + loose(), z: FOOT.z - row * wide * 0.88 + loose() });
		column += 1;
		if (column > row) [row, column] = [row + 1, 0];
	}
	return { balls, turn, black };
}

/** The nearest free place to where a ball belongs. */
function putBack(id: number, balls: ReadonlyArray<Ball>): Ball {
	const spot = id === WHITE ? HEAD : FOOT;
	for (let ring = 0; ring < 12; ring++) {
		for (let i = 0; i < 8; i++) {
			const angle = (i * math.pi) / 4;
			const x = spot.x + math.cos(angle) * ring * 0.24;
			const z = spot.z + math.sin(angle) * ring * 0.24;
			const fits = math.abs(x) < SIDE - 0.3 && math.abs(z) < END - 0.3;
			if (fits && balls.every((each) => long(minus(each, { x, z })) > RADIUS * 2 + 0.02)) return { id, x, z };
		}
	}
	return { id, ...spot };
}

/** What a shot has come to. `missing` is a white ball that has left the table altogether. */
export function judge(frame: Frame, { left, potted, first }: Result, missing = false): Verdict {
	const { turn, black } = frame;
	const other: Turn = turn === 0 ? 1 : 0;
	const own = potted.filter((id) => OF[turn].includes(id)).size();
	const gift = potted.filter((id) => OF[other].includes(id)).size();
	const foul = missing || potted.includes(WHITE) || first === undefined;
	let balls = left;
	const cleared = (who: Turn) => ownBalls(who, balls).size() === 0;
	let winner: Turn | undefined;
	if (!black) winner = cleared(turn) ? turn : cleared(other) ? other : undefined;
	else if (potted.includes(BLACK)) {
		if (cleared(turn) && !foul) winner = turn;
		else balls = [...balls, putBack(BLACK, balls)];
	}
	if (!balls.some(({ id }) => id === WHITE)) balls = [...balls, putBack(WHITE, balls)];
	const again = winner === undefined && own > 0 && !foul;
	return { frame: { balls, black, winner, turn: again ? turn : other }, own, gift, foul, again };
}
