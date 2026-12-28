import { describe, expect, it } from "../framework";
import { DuelMove, DuelView, newMind, think } from "shared/crew/meleeBrain";
import {
	finishStrike,
	meet,
	newStance,
	PLAIN_SKILL,
	setGuard,
	settle,
	startStrike,
	trySidestep,
} from "shared/combat/melee";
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
		expect(tally.heavy).toBeGreaterThan(8);
		expect(tally.hit).toBeGreaterThan(25);
		expect(tally.blocked + tally.broken).toBeGreaterThan(3);
		expect(tally.busy).toBe(0);
	});
});
