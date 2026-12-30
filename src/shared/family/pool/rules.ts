/**
 * Eight-ball by the rules of the World Pool-Billiard Association, minus the
 * paperwork. Break, and the table is open. Whoever pots first after that has
 * solids or stripes. Clear them, and then the eight, in the pocket you said.
 * Too early, in the wrong pocket or on a foul, and the rack is lost. After any
 * other foul the other one puts the white ball wherever they like.
 *
 * What is left out: only the eight has to be called, and after a break that
 * does not count the other one breaks again, without being asked.
 */

import {
	along,
	Ball,
	EIGHT,
	END,
	Flat,
	long,
	minus,
	onSlate,
	RADIUS,
	Result,
	SIDE,
	Turned,
	WHITE,
} from "shared/family/pool/physics";
import { Rng } from "shared/rng";

/** Who is at the table: the one who broke, or the other. */
export type Turn = 0 | 1;
export type Group = "solids" | "stripes";
export type Foul = "white" | "nothing" | "wrong" | "cushion" | "table";
export type Ends = "eight" | "early" | "foul" | "wrong pocket";

export interface Frame {
	readonly balls: ReadonlyArray<Ball>;
	readonly turn: Turn;
	/** Nobody has played yet. */
	readonly breaks: boolean;
	/** Whose are whose. Missing while the table is open. */
	readonly groups?: readonly [Group, Group];
	/** Whoever is on may put the white ball down first: anywhere, or only behind the head string. */
	readonly inHand: "no" | "anywhere" | "head";
	readonly winner?: Turn;
	readonly ends?: Ends;
}

export interface Verdict {
	readonly frame: Frame;
	/** Their own balls that went in, and the other one's. */
	readonly own: number;
	readonly gift: number;
	readonly foul?: Foul;
	/** They stay at the table. */
	readonly again: boolean;
	/** This shot decided who has what. */
	readonly chosen?: Group;
	/** The break did not count, and everything is racked again. */
	readonly rerack?: boolean;
}

export const HEAD_LINE = END / 2;
const HEAD: Flat = { x: 0, z: HEAD_LINE };
const FOOT: Flat = { x: 0, z: -HEAD_LINE };
const WIDE = RADIUS * 2;
/** A break has to pot something, or send this many to a cushion. */
const BREAK_SPREADS = 4;

export function groupOf(id: number): Group | undefined {
	if (id === WHITE || id === EIGHT) return undefined;
	return id < EIGHT ? "solids" : "stripes";
}

const otherGroup = (group: Group): Group => (group === "solids" ? "stripes" : "solids");
const otherTurn = (turn: Turn): Turn => (turn === 0 ? 1 : 0);

export function ownBalls({ balls, groups }: Pick<Frame, "balls" | "groups">, who: Turn): ReadonlyArray<Ball> {
	const group = groups?.[who];
	return balls.filter(({ id }) => (group !== undefined ? groupOf(id) === group : groupOf(id) !== undefined));
}

/** What whoever is on may touch first. */
export function targetsOf(frame: Frame): ReadonlyArray<Ball> {
	const own = ownBalls(frame, frame.turn);
	return own.size() > 0 ? own : frame.balls.filter(({ id }) => id === EIGHT);
}

/** Whether the white ball may be put down here. */
export function hasRoomFor(at: Flat, balls: ReadonlyArray<Ball>, inHand: Frame["inHand"] = "anywhere"): boolean {
	const gap = 0.01;
	if (inHand === "no" || (inHand === "head" && at.z < HEAD_LINE)) return false;
	return onSlate(at) && balls.every((each) => each.id === WHITE || long(minus(each, at)) > WIDE + gap);
}

/** Nobody racks them with all the numbers up. */
function anyWay(rng: Rng): Turned {
	const [a, b, c, d] = [
		rng.nextNumber() - 0.5,
		rng.nextNumber() - 0.5,
		rng.nextNumber() - 0.5,
		rng.nextNumber() - 0.5,
	];
	const size = math.max(0.01, math.sqrt(a * a + b * b + c * c + d * d));
	return [a / size, b / size, c / size, d / size];
}

/** Fifteen in a triangle: the eight in the middle, and one of each in the far corners. */
export function rack(rng: Rng, turn: Turn = 0): Frame {
	const mixed = new Array<number>();
	for (let id = 1; id <= 15; id++) if (id !== EIGHT) mixed.push(id);
	for (let i = mixed.size() - 1; i > 0; i--) {
		const j = rng.nextInteger(0, i);
		[mixed[i], mixed[j]] = [mixed[j], mixed[i]];
	}
	// Place 4 is the middle of the third row, 10 and 14 are the corners.
	const order = new Array<number>();
	const take = (wanted?: Group) => {
		const at = wanted === undefined ? 0 : mixed.findIndex((id) => groupOf(id) === wanted);
		return mixed.remove(at)!;
	};
	const corners: readonly [Group, Group] = rng.nextNumber() < 0.5 ? ["solids", "stripes"] : ["stripes", "solids"];
	const [left, right] = [take(corners[0]), take(corners[1])];
	for (let i = 0; i < 15; i++) order.push(i === 4 ? EIGHT : i === 10 ? left : i === 14 ? right : take());
	const balls: Array<Ball> = [{ id: WHITE, x: 0, z: HEAD.z + 0.3 }];
	let [row, column] = [0, 0];
	for (const id of order) {
		// Never quite tight, so no two breaks are the same.
		const loose = () => (rng.nextNumber() - 0.5) * 0.004;
		const x = (column - row / 2) * (WIDE + 0.004) + loose();
		balls.push({ id, turn: anyWay(rng), x, z: FOOT.z - row * (WIDE + 0.004) * 0.8661 + loose() });
		column += 1;
		if (column > row) [row, column] = [row + 1, 0];
	}
	return { balls, turn, breaks: true, inHand: "head" };
}

/** A game that has been going on for a while: two or three each, and the eight. */
export function lateFrame(rng: Rng, turn: Turn = 0): Frame {
	const balls = new Array<Ball>();
	const lay = (id: number) => {
		for (let i = 0; i < 40; i++) {
			const at = { x: (rng.nextNumber() - 0.5) * SIDE * 1.7, z: (rng.nextNumber() - 0.5) * END * 1.7 };
			if (balls.every((each) => long(minus(each, at)) > WIDE + 0.25)) {
				balls.push({ id, turn: anyWay(rng), ...at });
				return;
			}
		}
	};
	for (const id of [WHITE, EIGHT, 2, 6, 11, 13]) lay(id);
	return { balls, turn, breaks: false, inHand: "no", groups: ["solids", "stripes"] };
}

/** The nearest free place to where a ball belongs, towards the end of the table. */
function putBack(id: number, balls: ReadonlyArray<Ball>): Ball {
	const spot = id === WHITE ? HEAD : FOOT;
	const way = { x: 0, z: spot.z > 0 ? 1 : -1 };
	for (let far = 0; far < 2; far += 0.05) {
		const at = along(spot, way, far);
		if (balls.every((each) => long(minus(each, at)) > WIDE + 0.01)) return { id, ...at };
	}
	return { id, ...along(spot, way, -0.5) };
}

/**
 * What a shot has come to. `called` is the pocket they said for the eight, and
 * `missing` is a white ball that has left the table altogether.
 */
export function judge(frame: Frame, result: Result, called?: number, missing = false): Verdict {
	const { breaks, groups, turn } = frame;
	const { first, left, pockets, potted, reached, spread } = result;
	const other = otherTurn(turn);
	const allowed = targetsOf(frame);
	const onEight = groups !== undefined && ownBalls(frame, turn).size() === 0;
	const white = potted.includes(WHITE);
	const foul: Foul | undefined = missing
		? "table"
		: white
			? "white"
			: first === undefined
				? "nothing"
				: !breaks && !allowed.some(({ id }) => id === first)
					? "wrong"
					: !reached && potted.size() === 0
						? "cushion"
						: undefined;
	const colored = potted.filter((id) => groupOf(id) !== undefined);
	// The first one that drops fairly decides, but never on the break.
	const chosen = !breaks && groups === undefined && foul === undefined ? groupOf(colored[0] ?? WHITE) : undefined;
	const mine = groups?.[turn] ?? chosen;
	let now = groups;
	if (chosen !== undefined) now = turn === 0 ? [chosen, otherGroup(chosen)] : [otherGroup(chosen), chosen];
	const own = mine !== undefined ? colored.filter((id) => groupOf(id) === mine).size() : colored.size();
	const gift = colored.size() - own;

	let balls = left;
	let winner: Turn | undefined;
	let ends: Ends | undefined;
	if (potted.includes(EIGHT)) {
		if (breaks) balls = [...balls, putBack(EIGHT, balls)];
		else if (!onEight) [winner, ends] = [other, "early"];
		else if (foul !== undefined) [winner, ends] = [other, "foul"];
		else if (called !== undefined && pockets[potted.indexOf(EIGHT)] !== called)
			[winner, ends] = [other, "wrong pocket"];
		else [winner, ends] = [turn, "eight"];
	}
	if (!balls.some(({ id }) => id === WHITE)) balls = [...balls, putBack(WHITE, balls)];
	const again = winner === undefined && foul === undefined && own > 0;
	const rerack = breaks && foul === undefined && potted.size() === 0 && spread < BREAK_SPREADS;
	const after: Frame = {
		...{ balls, groups: now, breaks: false, winner, ends },
		turn: again ? turn : other,
		inHand: winner !== undefined || foul === undefined ? "no" : breaks ? "head" : "anywhere",
	};
	return { frame: after, own, gift, foul, again, chosen, rerack };
}
