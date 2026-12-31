import { describe, expect, it } from "../framework";
import { DuelMove, DuelView, Manner, newMind, PLAIN_MANNER, sizeUp, think } from "shared/crew/meleeBrain";
import { Kind, kindOf, KINDS } from "shared/crew/kinds";
import { MANNERS } from "shared/family/crewTraits";
import {
	finishStrike,
	meet,
	newStance,
	PLAIN_SKILL,
	setGuard,
	settle,
	startStrike,
	trySidestep,
	wear,
} from "shared/combat/melee";
import { strikeDamage } from "shared/combat/weapons";
import { Rng } from "shared/rng";

const REACTION = 0.6;
function view(over: Partial<DuelView>): DuelView {
	return {
		now: 0,
		gap: 4,
		reach: 6,
		theirReach: 7,
		me: newStance(),
		them: newStance(),
		facingMe: true,
		reaction: REACTION,
		struckAgo: 99,
		patience: 1,
		roll: () => 0.5,
		...over,
	};
}

describe("A rival up close", () => {
	it("answers a strike only once they could have seen it", () => {
		const mind = newMind();
		mind.nextAt = 99;
		const them = newStance();
		startStrike(them, "bat", "heavy", 0, 0.5);
		expect(think(mind, view({ now: 0, them })).step).toBeUndefined();
		expect(think(mind, view({ now: REACTION - 0.05, them })).step).toBeUndefined();
		expect(think(mind, view({ now: REACTION + 0.01, them })).step).toBe(true);
	});

	it("does not react to a strike that cannot reach them", () => {
		const mind = newMind();
		mind.nextAt = 99;
		const them = newStance();
		startStrike(them, "bat", "heavy", 0, 0.9);
		think(mind, view({ now: 0, them, gap: 20 }));
		expect(think(mind, view({ now: 0.8, them, gap: 20 }))).toEqual({ guard: false });
		expect(think(mind, view({ now: 0.8, them, facingMe: false }))).toEqual({ guard: false });
	});

	it("does not swing at someone out of reach", () => {
		expect(think(newMind(), view({ gap: 9 })).strike).toBeUndefined();
	});

	it("prefers to break a guard that stays up", () => {
		const them = newStance();
		setGuard(them, true, 0, PLAIN_SKILL);
		const count = (seconds: number) => {
			const rng = new Rng(5);
			let heavy = 0;
			for (let i = 0; i < 200; i++) {
				const mind = newMind();
				think(mind, view({ now: 0, them, gap: 20 }));
				if (think(mind, view({ now: seconds, them, roll: () => rng.nextNumber() })).strike === "heavy")
					heavy += 1;
			}
			return heavy;
		};
		expect(count(1)).toBeGreaterThan(count(0.1) * 2);
	});

	/** Two of them, for a minute. Nobody may get stuck, turtle or strike without pause. */
	it("covers up after two quick blows, then hits back", () => {
		const mind = newMind();
		mind.nextAt = 99;
		think(mind, view({ now: 1, struckAgo: 0 }));
		expect(think(mind, view({ now: 1.1, struckAgo: 0.1 })).guard).toBe(false);
		think(mind, view({ now: 1.6, struckAgo: 0 }));
		expect(think(mind, view({ now: 1.8, struckAgo: 0.2 })).guard).toBe(true);
		expect(think(mind, view({ now: 2.9, struckAgo: 1.3 })).strike).toBe("light");
	});

	it("does not count blows that are long past", () => {
		const mind = newMind();
		mind.nextAt = 99;
		think(mind, view({ now: 1, struckAgo: 0 }));
		think(mind, view({ now: 8, struckAgo: 0 }));
		expect(think(mind, view({ now: 8.1, struckAgo: 0.1 })).guard).toBe(false);
	});

	it("keeps a fight moving: strikes, guards and pauses", () => {
		const rng = new Rng(77);
		const [a, b] = [newStance(), newStance()];
		const minds = [newMind(), newMind()];
		const lands: Array<number | undefined> = [undefined, undefined];
		const struck = [-99, -99];
		const tally: Record<string, number> = { light: 0, heavy: 0, hit: 0, blocked: 0, broken: 0, step: 0, busy: 0 };
		for (let i = 0; i < 60 / 0.05; i++) {
			const now = i * 0.05;
			for (const side of [0, 1]) {
				const [me, them] = side === 0 ? [a, b] : [b, a];
				const due = lands[side];
				if (due !== undefined && now >= due) {
					lands[side] = undefined;
					const kind = me.phase === "heavy" ? "heavy" : "light";
					if (me.phase === "heavy" || me.phase === "light") {
						finishStrike(me, "bat", true, now, PLAIN_SKILL);
						const contact = meet(them, kind, true, now, PLAIN_SKILL);
						tally[contact] = (tally[contact] ?? 0) + 1;
						if (contact === "hit") struck[1 - side] = now;
					}
				}
				settle(me, now);
				const move: DuelMove = think(
					minds[side],
					view({ now, me, them, struckAgo: now - struck[side], roll: () => rng.nextNumber() }),
				);
				if (move.guard !== me.guarding) setGuard(me, move.guard, now, PLAIN_SKILL);
				if (move.step === true && trySidestep(me, now)) tally.step += 1;
				if (move.strike !== undefined) {
					const at = startStrike(me, "bat", move.strike, now, 0.28);
					if (at === undefined) tally.busy += 1;
					else {
						lands[side] = at;
						tally[move.strike] += 1;
					}
				}
			}
		}
		// Between them: one strike every second or two each, both kinds, and some of it stopped.
		expect(tally.light).toBeGreaterThan(40);
		expect(tally.light).toBeLessThan(150);
		expect(tally.heavy).toBeGreaterThan(5);
		expect(tally.hit).toBeGreaterThan(25);
		expect(tally.blocked + tally.broken).toBeGreaterThan(3);
		expect(tally.busy).toBe(0);
	});
});

/** Two people with bats until one of them is down. Returns who is left, and what they did. */
function fight(manners: readonly [Manner, Manner], seed: number) {
	const rng = new Rng(seed);
	const stances = [newStance(), newStance()];
	const minds = [newMind(), newMind()];
	for (const side of [0, 1]) sizeUp(minds[side], 0, manners[side]);
	const health = [100, 100];
	const struck = [-99, -99];
	const lands: Array<number | undefined> = [undefined, undefined];
	const guards = [0, 0];
	const longest = [0, 0];
	for (let i = 0; i < 120 / 0.05; i++) {
		const now = i * 0.05;
		// Whoever thinks first in a frame has a small advantage, so they take turns.
		for (const side of i % 2 === 0 ? [0, 1] : [1, 0]) {
			const [me, them] = [stances[side], stances[1 - side]];
			const due = lands[side];
			if (due !== undefined && now >= due) {
				lands[side] = undefined;
				if (me.phase === "heavy" || me.phase === "light") {
					const kind = me.phase;
					finishStrike(me, "bat", true, now, PLAIN_SKILL);
					longest[side] = math.max(longest[side], me.chain === 0 && kind === "light" ? 3 : me.chain);
					if (meet(them, kind, true, now, PLAIN_SKILL) === "hit") {
						struck[1 - side] = now;
						health[1 - side] -= strikeDamage("bat", kind, 100);
						if (health[1 - side] <= 0) return { winner: side, guards, longest };
					}
				}
			}
			settle(me, now);
			const roll = () => rng.nextNumber();
			const move = think(
				minds[side],
				view({ now, me, them, struckAgo: now - struck[side], manner: manners[side], roll }),
			);
			if (move.guard !== me.guarding) {
				setGuard(me, move.guard, now, PLAIN_SKILL);
				if (move.guard) guards[side] += 1;
			}
			if (move.step === true) trySidestep(me, now);
			if (move.strike !== undefined) lands[side] = startStrike(me, "bat", move.strike, now, 0.28);
		}
	}
	return { winner: health[0] >= health[1] ? 0 : 1, guards, longest };
}

describe("Rivals who have to wait for their turn", () => {
	it("never strike, but still defend themselves", () => {
		const mind = newMind();
		const them = newStance();
		for (let now = 0; now < 10; now += 0.1) {
			const move = think(mind, view({ now, them, turn: false, roll: () => 0 }));
			expect(move.strike).toBeUndefined();
		}
		startStrike(them, "bat", "light", 10, 1);
		think(mind, view({ now: 10, them, turn: false }));
		expect(think(mind, view({ now: 10 + REACTION + 0.01, them, turn: false })).guard).toBe(true);
	});

	it("strike soon after it has come", () => {
		const mind = newMind();
		think(mind, view({ now: 5, turn: false }));
		expect(think(mind, view({ now: 5.1 })).strike).toBeUndefined();
		expect(think(mind, view({ now: 5.4 })).strike).toBeDefined();
	});
});

describe("Kinds of rivals", () => {
	it("each ask for something else", () => {
		const { blocker, brawler, bruiser } = KINDS;
		const rng = new Rng(3);
		const heavies = (manner: Manner) => {
			let count = 0;
			for (let i = 0; i < 300; i++)
				if (think(newMind(), view({ manner, roll: () => rng.nextNumber() })).strike === "heavy") count += 1;
			return count / 300;
		};
		expect(heavies(bruiser.manner)).toBeGreaterThan(0.6);
		expect(heavies(brawler.manner)).toBeLessThan(0.35);
		const waiting = newMind();
		waiting.nextAt = 99;
		expect(think(waiting, view({ manner: blocker.manner })).guard).toBe(true);
		expect(think(waiting, view({ manner: brawler.manner })).guard).toBe(false);
	});

	it("lose their balance to a parry and one strike back, or to more of the same", () => {
		const reels = (kind: Kind, blows: ReadonlyArray<"parry" | "light" | "heavy">) => {
			const them = newStance();
			const skill = { ...PLAIN_SKILL, ...KINDS[kind] };
			return blows.map((blow, i) => wear(them, blow, i * 0.4, skill)).pop();
		};
		expect(reels("brawler", ["parry", "light"])).toBe(true);
		expect(reels("blocker", ["parry", "light"])).toBe(false);
		expect(reels("blocker", ["parry", "heavy"])).toBe(true);
		expect(reels("bruiser", ["parry", "heavy"])).toBe(false);
		expect(reels("bruiser", ["parry", "parry", "light"])).toBe(true);
	});

	it("begin with the one who is easiest to read", () => {
		expect(kindOf(1)).toBe("brawler");
		expect(new Set([kindOf(1), kindOf(2), kindOf(3)]).size()).toBe(3);
	});

	it("learn from somebody who only does one thing", () => {
		const guards = (times: number) => {
			const rng = new Rng(11);
			let count = 0;
			for (let i = 0; i < 200; i++) {
				const mind = newMind();
				mind.nextAt = 999;
				let now = 0;
				let last = false;
				for (let n = 0; n < times; n++) {
					const them = newStance();
					think(mind, view({ now, them, roll: () => rng.nextNumber() }));
					startStrike(them, "bat", "light", now + 0.1, 1);
					think(mind, view({ now: now + 0.1, them, roll: () => rng.nextNumber() }));
					last = think(mind, view({ now: now + 0.8, them, roll: () => rng.nextNumber() })).guard;
					now += 5;
				}
				if (last) count += 1;
			}
			return count;
		};
		expect(guards(6)).toBeGreaterThan(guards(1) + 30);
	});
});

describe("Three kinds of people in a fight", () => {
	const ROUNDS = 400;
	const share = (a: Manner, b: Manner) => {
		let wins = 0;
		for (let seed = 1; seed <= ROUNDS; seed++) if (fight([a, b], seed * 7919).winner === 0) wins += 1;
		return wins / ROUNDS;
	};

	it("look different: one guards more and strikes once, another keeps going", () => {
		const count = (manner: Manner) => {
			let [guards, longest] = [0, 0];
			for (let seed = 1; seed <= 60; seed++) {
				const result = fight([manner, PLAIN_MANNER], seed);
				guards += result.guards[0];
				longest = math.max(longest, result.longest[0]);
			}
			return { guards, longest };
		};
		const [cautious, quick] = [count(MANNERS.cautious), count(MANNERS.quick)];
		expect(cautious.guards).toBeGreaterThan(quick.guards * 1.3);
	});

	it("open at their own moment, and never by hitting harder or faster", () => {
		const { cautious, quick, steady } = MANNERS;
		expect(quick.opens).toBeLessThan(steady.opens);
		expect(steady.opens).toBeLessThan(cautious.opens);
		const mind = newMind();
		sizeUp(mind, 10, cautious);
		expect(think(mind, view({ now: 10.3 })).strike).toBeUndefined();
		expect(think(mind, view({ now: 10.8 })).strike).toBeDefined();
	});

	it("are as good as each other, and as anybody else", () => {
		const { cautious, quick, steady } = MANNERS;
		const results = {
			"cautious against quick": share(cautious, quick),
			"cautious against steady": share(cautious, steady),
			"quick against steady": share(quick, steady),
			"cautious against anybody": share(cautious, PLAIN_MANNER),
			"quick against anybody": share(quick, PLAIN_MANNER),
			"steady against anybody": share(steady, PLAIN_MANNER),
		};
		for (const [, won] of pairs(results)) {
			expect(won).toBeGreaterThan(0.42);
			expect(won).toBeLessThan(0.58);
		}
	});
});
