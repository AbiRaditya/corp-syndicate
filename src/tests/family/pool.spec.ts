import { describe, expect, it } from "../framework";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { linesFor, placeFor } from "shared/family/pool/aim";
import { calm, cheatOf, errorOf, MINDS, planOf, Temper } from "shared/family/pool/minds";
import {
	Ball,
	EIGHT,
	END,
	FASTEST,
	long,
	minus,
	POCKETS,
	OUTER,
	RADIUS,
	Result,
	Roll,
	SIDE,
	sightAlong,
	Stroke,
	WHITE,
} from "shared/family/pool/physics";
import {
	Foul,
	Frame,
	groupOf,
	hasRoomFor,
	HEAD_LINE,
	judge,
	lateFrame,
	rack,
	targetsOf,
} from "shared/family/pool/rules";
import {
	gapAt,
	practiceShot,
	slopeFor,
	stanceFor,
	standFor,
	STRIKES_AFTER,
	wayAround,
} from "shared/family/pool/stance";
import { moveAfter, movesBefore, readStyle, styleOf, writeStyle } from "shared/family/pool/style";
import { Rng } from "shared/rng";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);

interface Tally {
	shots: number;
	pots: number;
	banks: number;
	force: number;
	won: number;
	fouls: number;
	games: number;
}

/** A whole game between two kinds of people, exactly as in the hall. */
function playOut(a: TraitId, b: TraitId, rng: Rng, start: Frame, tallies?: Map<TraitId, Tally>) {
	let frame = start;
	const tempers: ReadonlyArray<Temper> = [calm(), calm()];
	const who = [a, b];
	let shots = 0;
	while (frame.winner === undefined && shots < 160) {
		const { turn } = frame;
		const { banks, flies, from, pocket, stroke } = planOf(who[turn], frame, tempers[turn], rng);
		if (from !== undefined) {
			expect(hasRoomFor(from, frame.balls, frame.inHand)).toBe(true);
			frame = { ...frame, balls: frame.balls.map((each) => (each.id === WHITE ? { id: WHITE, ...from } : each)) };
		}
		const verdict = judge(frame, new Roll(frame.balls, stroke).finish(), pocket, flies);
		shots += 1;
		const tally = tallies?.get(who[turn]);
		if (tally !== undefined && !frame.breaks) {
			tally.shots += 1;
			tally.pots += verdict.own > 0 || verdict.frame.winner === turn ? 1 : 0;
			tally.banks += banks ? 1 : 0;
			tally.fouls += verdict.foul !== undefined ? 1 : 0;
			tally.force += math.sqrt(stroke.x * stroke.x + stroke.z * stroke.z);
		}
		tempers[turn].misses = verdict.own > 0 ? 0 : tempers[turn].misses + 1;
		tempers[1 - turn].suffered += verdict.own;
		frame = verdict.rerack === true ? rack(rng, verdict.frame.turn) : verdict.frame;
	}
	if (tallies !== undefined)
		who.forEach((id, index) => {
			const tally = tallies.get(id)!;
			tally.games += 1;
			if (frame.winner === index) tally.won += 1;
		});
	return { shots, winner: frame.winner, ends: frame.ends };
}

const hit = (x: number, z: number, side = 0, top = 0): Stroke => ({ x, z, side, top });
const roll = (balls: ReadonlyArray<Ball>, stroke: Stroke): Result => new Roll(balls, stroke).finish();
const at = (id: number, x: number, z: number): Ball => ({ id, x, z });
const whiteOf = ({ left }: Result) => left.find(({ id }) => id === WHITE)!;
const result = (changes: Partial<Result>): Result => ({
	...{ left: [at(WHITE, 0, 0)], potted: [], pockets: [], first: 1, reached: true, spread: 5, seconds: 1 },
	...changes,
});

describe("pool, the balls", () => {
	it("roll to the same end every time, however a screen draws them", () => {
		const { balls } = rack(new Rng(4));
		const one = roll(balls, hit(0.7, -24));
		const frames = new Roll(balls, hit(0.7, -24));
		const rng = new Rng(3);
		while (!frames.isOver()) frames.advance(0.004 + rng.nextNumber() * 0.05);
		const other = frames.finish();
		expect(other.left.size()).toBe(one.left.size());
		one.left.forEach((each, index) => {
			expect(each.x).toBe(other.left[index].x);
			expect(each.z).toBe(other.left[index].z);
		});
	});
	it("stay on the table, and out of each other", () => {
		const rng = new Rng(11);
		let slowest = 0;
		for (let i = 0; i < 24; i++) {
			const angle = rng.nextNumber() * math.pi * 2;
			const stroke = hit(
				math.cos(angle) * FASTEST,
				math.sin(angle) * FASTEST,
				rng.nextNumber() * 2 - 1,
				rng.nextNumber() * 2 - 1,
			);
			const { left, potted, seconds } = roll(rack(rng).balls, stroke);
			expect(left.size() + potted.size()).toBe(16);
			slowest = math.max(slowest, seconds);
			for (const each of left) {
				expect(math.abs(each.x) <= SIDE + 0.3 && math.abs(each.z) <= END + 0.3).toBe(true);
				for (const other of left)
					if (other !== each) expect(long(minus(each, other)) > RADIUS * 2 - 0.03).toBe(true);
			}
		}
		expect(slowest < 16.1).toBe(true);
	});
	it("stop, follow and come back the way they do on a real table", () => {
		// Straight on, a yard apart.
		const balls = [at(WHITE, 0, 1.5), at(1, 0, 0.6)];
		const contact = 0.6 + RADIUS * 2;
		const stop = whiteOf(roll(balls, hit(0, -8, 0, -0.12))).z;
		const follow = whiteOf(roll(balls, hit(0, -8, 0, 0.9))).z;
		const draw = whiteOf(roll(balls, hit(0, -8, 0, -0.95))).z;
		expect(math.abs(stop - contact) < 0.35).toBe(true);
		expect(follow < contact - 0.6).toBe(true);
		expect(draw > contact + 0.6).toBe(true);
	});
	it("leave each other at a right angle when the white one slides", () => {
		const one = new Roll([at(WHITE, -0.2, 1.2), at(1, 0, 0.6)], hit(0, -9, 0, -0.3));
		while (one.balls[1].vx === 0 && one.balls[1].vz === 0) one.advance(1 / 240);
		const [white, red] = one.balls;
		const square =
			(white.vx * red.vx + white.vz * red.vz) /
			math.sqrt((white.vx ** 2 + white.vz ** 2) * (red.vx ** 2 + red.vz ** 2));
		expect(math.abs(square) < 0.12).toBe(true);
	});
	it("take side spin off a cushion", () => {
		const off = (side: number) => whiteOf(roll([at(WHITE, 0, 1)], hit(5, 0, side))).z;
		expect(math.abs(off(0) - 1) < 0.05).toBe(true);
		expect(math.abs(off(1) - off(-1)) > 0.5).toBe(true);
	});
	it("fall into a pocket they are sent to, and stay out of one they only just miss", () => {
		POCKETS.forEach(({ mouth }, index) => {
			const from = { x: mouth.x * 0.3, z: mouth.z * 0.5 };
			const way = minus(mouth, from);
			const size = long(way);
			const { pockets } = roll([at(WHITE, from.x, from.z)], hit((way.x / size) * 5, (way.z / size) * 5));
			expect(pockets[0]).toBe(index);
		});
		// Into a corner at an angle, a little farther to the side every time.
		const drops = (speed: number) => {
			const near = POCKETS.findIndex(({ x, z }) => x > 0 && z > 0);
			let times = 0;
			for (let off = -0.6; off <= 0.6; off += 0.02) {
				const [share, away] = [speed * 0.7071, off * 0.7071];
				const { pockets } = roll([at(WHITE, SIDE - 1.5 + away, END - 1.5 - away)], hit(share, share));
				if (pockets[0] === near) times += 1;
			}
			return times;
		};
		const [soft, hard] = [drops(4), drops(16)];
		print(`[pool] a little beside a corner: ${soft} of 61 drop when soft, ${hard} when hard`);
		expect(soft > 5 && soft < 50).toBe(true);
		expect(hard <= soft).toBe(true);
	});
	it("show what the white one is going to meet", () => {
		const sight = sightAlong([at(WHITE, 0, 2), at(1, 0, 0)], { x: 0, z: -1 })!;
		expect(sight.ball?.id).toBe(1);
		expect(math.abs(sight.at.z - RADIUS * 2) < 0.001).toBe(true);
	});
});

describe("pool, the rules", () => {
	const frame: Frame = {
		balls: [at(WHITE, 0, 2), at(1, 1, 1), at(2, -1, 1), at(9, 0, -1), at(EIGHT, 0, -2)],
		...{ turn: 0, breaks: false, inHand: "no", groups: ["solids", "stripes"] },
	};
	const without = (...ids: Array<number>) => frame.balls.filter(({ id }) => !ids.includes(id));
	it("rack the eight in the middle, and one of each in the corners", () => {
		for (let seed = 1; seed < 20; seed++) {
			const { balls } = rack(new Rng(seed));
			expect(balls.size()).toBe(16);
			const back = balls.filter(({ id }) => id !== WHITE).map(({ z }) => z);
			const last = math.min(...back);
			const row = balls.filter(({ id, z }) => id !== WHITE && z < last + 0.1);
			expect(row.size()).toBe(5);
			row.sort((a, b) => a.x < b.x);
			expect(groupOf(row[0].id) !== groupOf(row[4].id)).toBe(true);
			const third = balls.filter(({ id, z }) => id !== WHITE && math.abs(z - (-HEAD_LINE - 2 * 0.2459)) < 0.05);
			third.sort((a, b) => a.x < b.x);
			expect(third[1].id).toBe(EIGHT);
			for (const a of balls)
				for (const b of balls) if (a !== b) expect(long(minus(a, b)) >= RADIUS * 2 - 0.004).toBe(true);
		}
	});
	it("ask four balls to a cushion of a break, or one in a pocket", () => {
		const start = rack(new Rng(2));
		expect(judge(start, result({ spread: 3 })).rerack).toBe(true);
		expect(judge(start, result({ spread: 4 })).rerack).toBe(false);
		const lucky = judge(start, result({ potted: [3], pockets: [0], spread: 1 }));
		expect(lucky.again).toBe(true);
		// The table is still open after a break.
		expect(lucky.frame.groups).toBeUndefined();
	});
	it("put the eight back when it drops on the break, and the white one behind the head string after a foul", () => {
		const start = rack(new Rng(2));
		const eight = judge(start, result({ potted: [EIGHT], pockets: [1] }));
		expect(eight.frame.winner).toBeUndefined();
		expect(eight.frame.balls.some(({ id }) => id === EIGHT)).toBe(true);
		const foul = judge(start, result({ left: [], potted: [WHITE], pockets: [1] }));
		expect(foul.frame.inHand).toBe("head");
		expect(hasRoomFor({ x: 0, z: HEAD_LINE - 0.5 }, [], "head")).toBe(false);
	});
	it("give whoever pots first their group, and the other one the rest", () => {
		const open = { ...frame, groups: undefined, turn: 1 as const };
		const {
			again,
			chosen,
			frame: after,
		} = judge(open, result({ left: without(9), potted: [9], pockets: [0], first: 9 }));
		expect(chosen).toBe("stripes");
		expect(again).toBe(true);
		expect(after.groups?.[1]).toBe("stripes");
		expect(after.groups?.[0]).toBe("solids");
		expect(judge(open, result({ first: EIGHT })).foul).toBe("wrong");
	});
	it("call every foul, and put the white ball in the other one's hand", () => {
		const fouls: ReadonlyArray<readonly [Partial<Result>, Foul]> = [
			[{ potted: [WHITE], pockets: [0], left: without(WHITE) }, "white"],
			[{ first: 9 }, "wrong"],
			[{ first: 1, reached: false }, "cushion"],
		];
		for (const [changes, foul] of fouls) {
			const verdict = judge(frame, result({ left: frame.balls, ...changes }));
			expect(verdict.foul).toBe(foul);
			expect(verdict.frame.turn).toBe(1);
			expect(verdict.frame.inHand).toBe("anywhere");
			expect(verdict.frame.balls.some(({ id }) => id === WHITE)).toBe(true);
		}
		expect(judge(frame, roll(frame.balls, hit(0, 1))).foul).toBe("nothing");
		expect(judge(frame, result({ left: frame.balls }), undefined, true).foul).toBe("table");
	});
	it("end with the eight: too early, on a foul, in the wrong pocket, or as it should", () => {
		const eight = { potted: [EIGHT], pockets: [2], first: EIGHT };
		expect(judge(frame, result({ ...eight, first: 1, left: without(EIGHT) })).frame.ends).toBe("early");
		const last = { ...frame, balls: without(1, 2) };
		const after = last.balls.filter(({ id }) => id !== EIGHT);
		expect(targetsOf(last)[0].id).toBe(EIGHT);
		const good = judge(last, result({ ...eight, left: after }), 2).frame;
		expect(good.winner).toBe(0);
		expect(good.ends).toBe("eight");
		const wrong = judge(last, result({ ...eight, left: after }), 3).frame;
		expect(wrong.winner).toBe(1);
		expect(wrong.ends).toBe("wrong pocket");
		const both = result({ potted: [EIGHT, WHITE], pockets: [2, 1], first: EIGHT, left: [at(9, 0, -1)] });
		expect(judge(last, both, 2).frame.ends).toBe("foul");
	});
});

describe("pool, the people", () => {
	it("find shots that really go in", () => {
		const rng = new Rng(21);
		let [tried, dropped] = [0, 0];
		for (let i = 0; i < 140; i++) {
			const balls = [WHITE, 1, 9].map((id) =>
				at(id, (rng.nextNumber() - 0.5) * 3.8, (rng.nextNumber() - 0.5) * 8),
			);
			if (balls.some((a) => balls.some((b) => a !== b && long(minus(a, b)) < 0.5))) continue;
			const line = linesFor(balls, [balls[1]]).filter(({ full, toPocket }) => full > 0.55 && toPocket < 3.5)[0];
			if (line === undefined) continue;
			tried += 1;
			const { pocket, speed, way } = line;
			const { pockets, potted } = roll(balls, hit(way.x * speed, way.z * speed));
			if (pockets[potted.indexOf(1)] === pocket) dropped += 1;
		}
		print(`[pool] a perfect aim pots ${dropped} of ${tried}`);
		expect(tried > 30).toBe(true);
		expect(dropped / tried > 0.88).toBe(true);
	});
	it("put a white ball in hand behind something easy", () => {
		const frame: Frame = { ...lateFrame(new Rng(8)), inHand: "anywhere" };
		const place = placeFor(frame, targetsOf(frame))!;
		expect(hasRoomFor(place, frame.balls)).toBe(true);
	});
	it("finish what they start, whoever plays", () => {
		const rng = new Rng(77);
		let [most, sum, games] = [0, 0, 0];
		const ends = new Map<string, number>();
		for (let i = 0; i < ALL.size(); i++) {
			const [a, b] = [ALL[i], ALL[(i + 5) % ALL.size()]];
			const { shots, winner, ends: how } = playOut(a, b, rng, rack(rng));
			expect(`${a} ${b} ${winner !== undefined}`).toBe(`${a} ${b} true`);
			most = math.max(most, shots);
			sum += shots;
			games += 1;
			ends.set(how!, (ends.get(how!) ?? 0) + 1);
		}
		const list = new Array<string>();
		for (const [how, times] of ends) list.push(`${how} ${times}`);
		print(
			`[pool] ${games} full games, ${"%.0f".format(sum / games)} shots each, at most ${most}: ${list.join(", ")}`,
		);
		expect(sum / games < 70).toBe(true);
	});
	it("play in their own way", () => {
		const rng = new Rng(9);
		const tallies = new Map<TraitId, Tally>();
		for (const id of ALL) tallies.set(id, { shots: 0, pots: 0, banks: 0, force: 0, won: 0, fouls: 0, games: 0 });
		for (const a of ALL) for (const b of ALL) if (a !== b) playOut(a, b, rng, lateFrame(rng), tallies);
		for (const [id, { shots, pots, banks, force, won, fouls, games }] of tallies)
			print(
				"[pool] %-11s pots %2.0f%%  fouls %2.0f%%  banks %2.0f%%  force %4.1f  wins %2.0f%%".format(
					id,
					(pots / shots) * 100,
					(fouls / shots) * 100,
					(banks / shots) * 100,
					force / shots,
					(won / games) * 100,
				),
			);
		const of = (id: TraitId) => tallies.get(id)!;
		const rate = (id: TraitId) => of(id).pots / of(id).shots;
		for (const id of ALL) if (id !== "loner") expect(rate("loner") >= rate(id) - 0.05).toBe(true);
		expect(of("showoff").banks / of("showoff").shots > 0.2).toBe(true);
		for (const id of ALL)
			if (id !== "hothead")
				expect(of("hothead").force / of("hothead").shots > of(id).force / of(id).shots).toBe(true);
	});
	it("are changed by a game", () => {
		const temper = calm();
		const before = errorOf("hothead", temper, false);
		temper.misses = 3;
		expect(errorOf("hothead", temper, false) > before).toBe(true);
		temper.misses = 0;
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
	it("stand where they can reach the ball, and never on the table", () => {
		const rng = new Rng(12);
		let farthest = 0;
		for (let i = 0; i < 400; i++) {
			const white = { x: (rng.nextNumber() - 0.5) * 4, z: (rng.nextNumber() - 0.5) * 8 };
			const angle = rng.nextNumber() * math.pi * 2;
			const way = { x: math.cos(angle), z: math.sin(angle) };
			const place = standFor(white, way);
			const outside = ({ x, z }: { x: number; z: number }, room: number) =>
				math.abs(x) >= OUTER.x + room - 0.01 || math.abs(z) >= OUTER.z + room - 0.01;
			expect(outside(place, 1.5)).toBe(true);
			// Never in front of the ball.
			const from = minus(place, white);
			expect(from.x * way.x + from.z * way.z < 0.5).toBe(true);
			const { at: hips, turned } = stanceFor(white, way, place);
			expect(outside(hips, 0.5)).toBe(true);
			expect(math.abs(turned) < 70).toBe(true);
			farthest = math.max(farthest, long(minus(hips, white)));
			expect(slopeFor(white, way) < 0.43).toBe(true);
		}
		print(`[pool] nobody stands farther than ${"%.1f".format(farthest)} from the white ball`);
		expect(farthest < 7).toBe(true);
	});
	it("walk around the table, and never across it", () => {
		const rng = new Rng(31);
		const edge = () => {
			const [x, z] = [(rng.nextNumber() - 0.5) * 9.2, (rng.nextNumber() - 0.5) * 13.2];
			return rng.nextNumber() < 0.5 ? { x: x > 0 ? 4.6 : -4.6, z } : { x, z: z > 0 ? 6.6 : -6.6 };
		};
		for (let i = 0; i < 300; i++) {
			const [from, to] = [edge(), edge()];
			let [at, far] = [from, 0];
			for (const next2 of wayAround(from, to)) {
				for (let share = 0; share <= 1; share += 0.1) {
					const x = at.x + (next2.x - at.x) * share;
					const z = at.z + (next2.z - at.z) * share;
					expect(math.abs(x) > 4.5 || math.abs(z) > 6.5).toBe(true);
				}
				far += long(minus(next2, at));
				at = next2;
			}
			expect(long(minus(at, to)) < 0.01).toBe(true);
			// Half of the way round, at most.
			expect(far < 22.5).toBe(true);
		}
	});
	it("practise with the white ball right in front of them", () => {
		const { balls } = lateFrame(new Rng(5));
		for (const from of [
			{ x: 4.6, z: 1 },
			{ x: -4.6, z: -1.5 },
			{ x: 0, z: -6.6 },
		]) {
			const { way, white } = practiceShot(balls, from)!;
			expect(math.abs(long(minus(white, from)) - 3.9) < 0.01).toBe(true);
			expect(hasRoomFor(white, balls)).toBe(true);
			expect(
				sightAlong([at(WHITE, white.x, white.z), ...balls.filter(({ id }) => id !== WHITE)], way)?.ball !==
					undefined,
			).toBe(true);
		}
	});
	it("touch the ball exactly when it leaves", () => {
		expect(gapAt(true, STRIKES_AFTER * 0.55) > 0.8).toBe(true);
		expect(math.abs(gapAt(true, STRIKES_AFTER)) < 0.01).toBe(true);
		expect(gapAt(true, 2) < -0.5).toBe(true);
		for (let since = 0; since < 4; since += 0.05) expect(gapAt(false, since) > 0.05).toBe(true);
	});
	it("can be told apart without a word", () => {
		const seen = new Map<string, TraitId>();
		for (const id of ALL) {
			const look = [
				writeStyle(styleOf(id, calm())),
				...movesBefore(id, calm()).map(({ act }) => act.gesture ?? "none"),
				...(["pot", "miss", "foul"] as const).map(
					(outcome) => moveAfter(id, outcome, calm()).act.gesture ?? "none",
				),
			].join(" ");
			expect(seen.get(look)).toBeUndefined();
			seen.set(look, id);
			// Whatever they do with the cue, it meets the ball at the same moment.
			const style = styleOf(id, calm());
			expect(math.abs(gapAt(true, STRIKES_AFTER, readStyle(writeStyle(style)))) < 0.01).toBe(true);
			for (let since = 0; since < 4; since += 0.1) expect(gapAt(false, since, style) >= 0.09).toBe(true);
		}
	});
	it("show what the game does to them", () => {
		const angry = calm();
		const before = styleOf("hothead", angry);
		const rituals = movesBefore("hothead", angry).size();
		angry.misses = 2;
		expect(styleOf("hothead", angry).seconds < before.seconds - 0.5).toBe(true);
		expect(styleOf("hothead", angry).swing > before.swing).toBe(true);
		expect(movesBefore("hothead", angry).size() < rituals).toBe(true);
		const scared = calm();
		scared.startled = true;
		expect(styleOf("scaredy", scared).shake > styleOf("scaredy", calm()).shake * 2).toBe(true);
		const copied = calm();
		copied.lastForce = 1;
		expect(styleOf("copycat", copied).pace < styleOf("copycat", calm()).pace).toBe(true);
	});
	it("only slide a ball as far as a hand does, and not through another one", () => {
		const rng = new Rng(44);
		let times = 0;
		for (let i = 0; i < 200; i++) {
			const frame = lateFrame(rng, 1);
			const move = cheatOf(frame);
			if (move === undefined) continue;
			times += 1;
			const { from, to } = move;
			expect(groupOf(from.id)).toBe("stripes");
			expect(long(minus(to, from)) < 1.31).toBe(true);
			for (const each of frame.balls)
				if (each.id !== from.id) expect(long(minus(each, to)) > RADIUS * 2).toBe(true);
			const near = POCKETS.some(({ mouth }) => long(minus(mouth, to)) < long(minus(mouth, from)) - 0.5);
			expect(near).toBe(true);
		}
		print(`[pool] a Prankster finds something to help along in ${times} of 200 games`);
		expect(times > 60).toBe(true);
	});
});
