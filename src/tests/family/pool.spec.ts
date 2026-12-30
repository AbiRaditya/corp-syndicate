import { describe, expect, it } from "../framework";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { linesFor } from "shared/family/pool/aim";
import { calm, errorOf, MINDS, planOf, standFor, Temper } from "shared/family/pool/minds";
import {
	Ball,
	BLACK,
	END,
	FASTEST,
	long,
	minus,
	RADIUS,
	Roll,
	SIDE,
	sightAlong,
	WHITE,
} from "shared/family/pool/physics";
import { Frame, judge, newFrame, ownBalls, targetsOf } from "shared/family/pool/rules";
import { Rng } from "shared/rng";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);

interface Tally {
	shots: number;
	pots: number;
	banks: number;
	force: number;
	won: number;
}

/** A whole game between two kinds of people, exactly as in the hall. */
function playOut(a: TraitId, b: TraitId, rng: Rng, tallies?: Map<TraitId, Tally>): { shots: number; winner?: number } {
	let frame = newFrame(rng, 3, true);
	const tempers: ReadonlyArray<Temper> = [calm(), calm()];
	const who = [a, b];
	let shots = 0;
	while (frame.winner === undefined && shots < 150) {
		const { turn } = frame;
		const plan = planOf(who[turn], frame, tempers[turn], rng);
		const { x, z } = plan.way;
		const result = new Roll(frame.balls, { x: x * plan.speed, z: z * plan.speed }).finish();
		const verdict = judge(frame, result, plan.flies);
		shots += 1;
		const tally = tallies?.get(who[turn]);
		if (tally !== undefined) {
			tally.shots += 1;
			tally.pots += verdict.own;
			tally.banks += plan.banks ? 1 : 0;
			tally.force += plan.speed;
			if (verdict.frame.winner === turn) tally.won += 1;
		}
		tempers[turn].misses = verdict.own > 0 ? 0 : tempers[turn].misses + 1;
		tempers[1 - turn].suffered += verdict.own;
		frame = verdict.frame;
	}
	return { shots, winner: frame.winner };
}

const TABLE: ReadonlyArray<Ball> = [
	{ id: WHITE, x: 0, z: 2.7 },
	{ id: 1, x: 0, z: 0 },
	{ id: 4, x: 1.4, z: -3 },
];

describe("pool, the table", () => {
	it("rolls to the same end every time", () => {
		const one = new Roll(TABLE, { x: 0.4, z: -9 }).finish();
		const frames = new Roll(TABLE, { x: 0.4, z: -9 });
		// A screen draws in uneven frames, and still sees the same shot.
		const rng = new Rng(3);
		while (!frames.isOver()) frames.advance(0.004 + rng.nextNumber() * 0.05);
		const other = frames.finish();
		expect(other.left.size()).toBe(one.left.size());
		one.left.forEach((each, index) => {
			expect(each.x).toBe(other.left[index].x);
			expect(each.z).toBe(other.left[index].z);
		});
	});
	it("keeps every ball on the slate, and none inside another", () => {
		const rng = new Rng(11);
		for (let i = 0; i < 60; i++) {
			const { balls } = newFrame(rng, 3, true);
			const angle = rng.nextNumber() * math.pi * 2;
			const push = { x: math.cos(angle) * FASTEST, z: math.sin(angle) * FASTEST };
			const { left, potted, seconds } = new Roll(balls, push).finish();
			expect(left.size() + potted.size()).toBe(8);
			expect(seconds < 12).toBe(true);
			for (const each of left) {
				expect(math.abs(each.x) <= SIDE + 0.01 && math.abs(each.z) <= END + 0.01).toBe(true);
				for (const other of left)
					if (other !== each) expect(long(minus(each, other)) > RADIUS * 2 - 0.06).toBe(true);
			}
		}
	});
	it("shows what the white ball is going to meet", () => {
		const sight = sightAlong(TABLE, { x: 0, z: -1 })!;
		expect(sight.ball?.id).toBe(1);
		expect(math.abs(sight.at.z - RADIUS * 2) < 0.001).toBe(true);
		expect(sightAlong(TABLE, { x: 1, z: 0 })!.ball).toBeUndefined();
	});
});

describe("pool, the rules", () => {
	const frame: Frame = { balls: TABLE, turn: 0, black: true };
	it("lets whoever pots one of their own go on", () => {
		const left = TABLE.filter(({ id }) => id !== 1);
		const verdict = judge(
			{ ...frame, balls: [...TABLE, { id: 2, x: 1, z: 1 }] },
			{
				...{ left: [...left, { id: 2, x: 1, z: 1 }], potted: [1], first: 1, seconds: 1 },
			},
		);
		expect(verdict.again).toBe(true);
		expect(verdict.frame.turn).toBe(0);
	});
	it("gives the table away after a foul, and brings the white ball back", () => {
		const left = TABLE.filter(({ id }) => id !== WHITE);
		const verdict = judge(frame, { left, potted: [WHITE], first: 1, seconds: 1 });
		expect(verdict.foul).toBe(true);
		expect(verdict.frame.turn).toBe(1);
		expect(verdict.frame.balls.some(({ id }) => id === WHITE)).toBe(true);
	});
	it("puts a black ball back that went in too early, and ends the game when it is time", () => {
		const balls = [...TABLE, { id: BLACK, x: 1, z: 1 }];
		const early = judge({ ...frame, balls }, { left: TABLE, potted: [BLACK], first: BLACK, seconds: 1 });
		expect(early.frame.winner).toBeUndefined();
		expect(early.frame.balls.some(({ id }) => id === BLACK)).toBe(true);
		const last = balls.filter(({ id }) => id !== 1);
		expect(targetsOf({ ...frame, balls: last })[0].id).toBe(BLACK);
		const won = judge(
			{ ...frame, balls: last },
			{ left: last.filter(({ id }) => id !== BLACK), potted: [BLACK], first: BLACK, seconds: 1 },
		);
		expect(won.frame.winner).toBe(0);
	});
	it("starts with everything in its place", () => {
		const { balls } = newFrame(new Rng(5), 3, true);
		expect(balls.size()).toBe(8);
		expect(ownBalls(0, balls).size()).toBe(3);
		for (const a of balls) for (const b of balls) if (a !== b) expect(long(minus(a, b)) > RADIUS * 2).toBe(true);
	});
});

describe("pool, the people", () => {
	it("finds shots that really go in", () => {
		const rng = new Rng(21);
		let [tried, dropped] = [0, 0];
		for (let i = 0; i < 80; i++) {
			const balls: Array<Ball> = [WHITE, 1, 4].map((id) => ({
				id,
				x: (rng.nextNumber() - 0.5) * 3.6,
				z: (rng.nextNumber() - 0.5) * 7,
			}));
			if (balls.some((a) => balls.some((b) => a !== b && long(minus(a, b)) < 0.7))) continue;
			const line = linesFor(balls, [balls[1]]).filter(({ banks, full }) => !banks && full > 0.6)[0];
			if (line === undefined) continue;
			tried += 1;
			const { way, speed } = line;
			const { potted } = new Roll(balls, { x: way.x * speed, z: way.z * speed }).finish();
			if (potted.includes(1)) dropped += 1;
		}
		expect(tried > 25).toBe(true);
		expect(dropped / tried > 0.9).toBe(true);
	});
	it("finishes every game, whoever plays", () => {
		const rng = new Rng(77);
		let [most, sum, games] = [0, 0, 0];
		for (const a of ALL)
			for (const b of ALL) {
				const { shots, winner } = playOut(a, b, rng);
				expect(`${a} ${b} ${winner !== undefined}`).toBe(`${a} ${b} true`);
				most = math.max(most, shots);
				sum += shots;
				games += 1;
			}
		print(`[pool] ${games} games, ${"%.1f".format(sum / games)} shots each, at most ${most}`);
		expect(sum / games < 32).toBe(true);
	});
	it("lets everybody play in their own way", () => {
		const rng = new Rng(9);
		const tallies = new Map<TraitId, Tally>();
		for (const id of ALL) tallies.set(id, { shots: 0, pots: 0, banks: 0, force: 0, won: 0 });
		for (let round = 0; round < 4; round++)
			for (const a of ALL) for (const b of ALL) if (a !== b) playOut(a, b, rng, tallies);
		for (const [id, { shots, pots, banks, force, won }] of tallies)
			print(
				"[pool] %-11s pots %2.0f%%  banks %2.0f%%  force %4.1f  wins %2.0f%%".format(
					id,
					(pots / shots) * 100,
					(banks / shots) * 100,
					force / shots,
					(won / 104) * 100,
				),
			);
		const of = (id: TraitId) => tallies.get(id)!;
		const rate = (id: TraitId) => of(id).pots / of(id).shots;
		for (const id of ALL) if (id !== "loner") expect(rate("loner") >= rate(id) - 0.03).toBe(true);
		expect(of("showoff").banks / of("showoff").shots > 0.35).toBe(true);
		for (const id of ALL)
			if (id !== "hothead")
				expect(of("hothead").force / of("hothead").shots > of(id).force / of(id).shots).toBe(true);
	});
	it("lets a game change them", () => {
		const temper = calm();
		const before = errorOf("hothead", temper, false);
		temper.misses = 3;
		expect(errorOf("hothead", temper, false) > before).toBe(true);
		temper.suffered = 3;
		expect(errorOf("grudge", temper, false) < MINDS.grudge.slip).toBe(true);
		expect(errorOf("loyal", temper, true) > errorOf("loyal", temper, false)).toBe(true);
		temper.startled = true;
		expect(errorOf("scaredy", temper, false) > MINDS.scaredy.slip).toBe(true);
		[temper.seen, temper.seenIn] = [4, 4];
		const good = errorOf("copycat", temper, false);
		temper.seenIn = 0;
		expect(errorOf("copycat", temper, false) > good).toBe(true);
	});
	it("puts them behind the white ball, outside the table", () => {
		const at = standFor({ x: 0, z: 2 }, { x: 0, z: -1 });
		expect(at.z > 4).toBe(true);
		expect(math.abs(at.x) > 3 || math.abs(at.z) > 5).toBe(true);
	});
});
