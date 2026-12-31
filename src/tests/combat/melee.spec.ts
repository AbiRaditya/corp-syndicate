import { beforeEach, describe, expect, it } from "../framework";
import {
	balanceLeft,
	blocksLeft,
	chainStep,
	dropStrike,
	finishStrike,
	isExposed,
	isFront,
	knockOpen,
	meet,
	newStance,
	PLAIN_SKILL,
	setGuard,
	settle,
	Stance,
	startStrike,
	stun,
	wear,
	maySidestep,
	trySidestep,
	turnTowards,
} from "shared/combat/melee";
import { answerTo, sideOf } from "shared/combat/poses";
import { MeleeId, MELEE } from "shared/combat/weapons";

let me: Stance;
let them: Stance;

/** One light strike from start to finish. Returns when the next one may start. */
function light(stance: Stance, weapon: MeleeId, now: number, contact = true): number {
	const lands = startStrike(stance, weapon, "light", now)!;
	expect(lands).toBeDefined();
	finishStrike(stance, weapon, contact, lands, PLAIN_SKILL);
	return stance.until;
}

describe("Light strikes", () => {
	beforeEach(() => {
		me = newStance();
		them = newStance();
	});

	it("come three in a row at the weapon's own pace, and then give the other side their turn", () => {
		const second = light(me, "bat", 0);
		expect(second).toBeCloseTo(0.55, 5);
		expect(chainStep(me)).toBe(1);
		const third = light(me, "bat", second);
		expect(third).toBeCloseTo(1.1, 5);
		expect(chainStep(me)).toBe(2);
		const after = light(me, "bat", third);
		expect(after - third).toBeCloseTo(0.22 + 0.55, 5);
		expect(chainStep(me)).toBe(0);
		expect(startStrike(me, "bat", "light", after - 0.01)).toBeUndefined();
		expect(startStrike(me, "bat", "light", after)).toBeDefined();
	});

	it("start over when the next one comes too late", () => {
		const second = light(me, "fists", 0);
		light(me, "fists", second);
		expect(chainStep(me)).toBe(2);
		startStrike(me, "fists", "light", me.until + 0.61);
		expect(chainStep(me)).toBe(0);
	});

	it("end cleanly when the hands fill up halfway, so the next one still works", () => {
		for (const strike of ["light", "heavy"] as const) {
			const mine = newStance();
			const lands = startStrike(mine, "bat", strike, 0)!;
			dropStrike(mine);
			settle(mine, lands + 5);
			expect(mine.phase).toBe("ready");
			expect(startStrike(mine, "bat", "light", lands + 5)).toBeDefined();
		}
		// Somebody who was knocked open stays open.
		knockOpen(me, 0);
		dropStrike(me);
		expect(isExposed(me)).toBe(true);
	});

	it("leave an opening when they hit nothing", () => {
		const landed = startStrike(me, "fists", "light", 0)!;
		finishStrike(me, "fists", false, landed, PLAIN_SKILL);
		expect(me.until - landed).toBeCloseTo(0.55, 5);
	});

	it("cannot be thrown while another is under way", () => {
		startStrike(me, "bat", "light", 0);
		expect(startStrike(me, "bat", "light", 0.1)).toBeUndefined();
		expect(startStrike(me, "bat", "heavy", 0.1)).toBeUndefined();
	});
});

describe("Heavy strikes", () => {
	beforeEach(() => {
		me = newStance();
		them = newStance();
	});

	it("land 0.3 seconds after committing, and a miss leaves them open for 0.75", () => {
		const lands = startStrike(me, "crowbar", "heavy", 1)!;
		expect(lands).toBeCloseTo(1.3, 5);
		finishStrike(me, "crowbar", false, lands, PLAIN_SKILL);
		expect(me.until - lands).toBeCloseTo(0.75, 5);
	});

	it("can be seen coming for longer when it is not a player", () => {
		expect(startStrike(me, "bat", "heavy", 0, 0.28)).toBeCloseTo(0.58, 5);
	});

	it("break a guard for most of a second without hurting, even a fresh one", () => {
		setGuard(them, true, 0, PLAIN_SKILL);
		expect(meet(them, "heavy", true, 0.05, PLAIN_SKILL)).toBe("broken");
		expect(isExposed(them)).toBe(true);
		expect(startStrike(them, "bat", "light", 0.3)).toBeUndefined();
		settle(them, 0.86);
		// They never let go of the button, so it goes straight back up, with nothing left in it.
		expect(them.phase).toBe("guard");
		expect(meet(them, "light", true, 1.2, PLAIN_SKILL)).toBe("broken");
	});
});

describe("Guarding", () => {
	beforeEach(() => {
		me = newStance();
		them = newStance();
	});

	it("stops two light strikes, and the third breaks it", () => {
		setGuard(them, true, 0, PLAIN_SKILL);
		expect(meet(them, "light", true, 1, PLAIN_SKILL)).toBe("blocked");
		expect(meet(them, "light", true, 2, PLAIN_SKILL)).toBe("blocked");
		expect(blocksLeft(them, 2, PLAIN_SKILL)).toBe(0);
		expect(meet(them, "light", true, 3, PLAIN_SKILL)).toBe("broken");
	});

	it("stops three with hand wraps", () => {
		const wrapped = { ...PLAIN_SKILL, blocks: 3 };
		setGuard(them, true, 0, wrapped);
		for (let i = 1; i <= 3; i++) expect(meet(them, "light", true, i, wrapped)).toBe("blocked");
		expect(meet(them, "light", true, 4, wrapped)).toBe("broken");
	});

	it("gets its strength back after a second of rest, not by tapping", () => {
		setGuard(them, true, 0, PLAIN_SKILL);
		meet(them, "light", true, 1, PLAIN_SKILL);
		meet(them, "light", true, 1.5, PLAIN_SKILL);
		setGuard(them, false, 2, PLAIN_SKILL);
		setGuard(them, true, 2.5, PLAIN_SKILL);
		expect(meet(them, "light", true, 2.9, PLAIN_SKILL)).toBe("broken");
		setGuard(them, false, 4, PLAIN_SKILL);
		setGuard(them, true, 5.1, PLAIN_SKILL);
		expect(meet(them, "light", true, 6, PLAIN_SKILL)).toBe("blocked");
	});

	it("does nothing against a strike from behind", () => {
		setGuard(them, true, 0, PLAIN_SKILL);
		expect(isFront({ x: 0, z: -1 }, { x: 0, z: -1 })).toBe(true);
		expect(isFront({ x: 0, z: -1 }, { x: 0.8, z: -0.6 })).toBe(true);
		expect(isFront({ x: 0, z: -1 }, { x: 0, z: 1 })).toBe(false);
		expect(meet(them, "light", false, 1, PLAIN_SKILL)).toBe("hit");
	});

	it("goes down when they strike, and cannot be raised in the middle of a swing", () => {
		setGuard(them, true, 0, PLAIN_SKILL);
		const lands = startStrike(them, "fists", "light", 1)!;
		expect(meet(them, "light", true, 1.05, PLAIN_SKILL)).toBe("hit");
		setGuard(them, true, 1.06, PLAIN_SKILL);
		expect(them.phase).toBe("light");
		finishStrike(them, "fists", true, lands, PLAIN_SKILL);
		settle(them, them.until);
		expect(them.phase).toBe("guard");
	});
});

describe("Parrying", () => {
	beforeEach(() => {
		me = newStance();
		them = newStance();
	});

	it("works in the first fifth of a second of a guard, and leaves the attacker open long enough", () => {
		setGuard(them, true, 1, PLAIN_SKILL);
		expect(meet(them, "light", true, 1.2, PLAIN_SKILL)).toBe("parried");
		knockOpen(me, 1.2);
		expect(startStrike(me, "bat", "light", 1.95)).toBeUndefined();
		expect(startStrike(me, "bat", "light", 2.01)).toBeDefined();
	});

	it("is only a block when it comes too early", () => {
		setGuard(them, true, 1, PLAIN_SKILL);
		expect(meet(them, "light", true, 1.25, PLAIN_SKILL)).toBe("blocked");
	});

	it("lasts a little longer with the Enforcer's perk", () => {
		setGuard(them, true, 1, PLAIN_SKILL);
		expect(meet(them, "light", true, 1.24, { ...PLAIN_SKILL, parrySeconds: 0.25 })).toBe("parried");
	});

	it("cannot be had by tapping Guard over and over", () => {
		setGuard(them, true, 1, PLAIN_SKILL);
		setGuard(them, false, 1.1, PLAIN_SKILL);
		setGuard(them, true, 1.2, PLAIN_SKILL);
		expect(meet(them, "light", true, 1.25, PLAIN_SKILL)).toBe("blocked");
	});
});

describe("Being hit", () => {
	beforeEach(() => {
		me = newStance();
		them = newStance();
	});

	it("stops a swing that had begun, so whoever is first wins", () => {
		startStrike(them, "bat", "light", 0, 0.3);
		expect(stun(them, "bat", "light", 0.2)).toBe(true);
		expect(startStrike(them, "bat", "light", 0.35)).toBeUndefined();
		expect(startStrike(them, "bat", "light", 0.41)).toBeDefined();
	});

	it("does not stop a heavy strike in its last moment, unless it is a heavy one or a bullet", () => {
		const lands = startStrike(them, "bat", "heavy", 0, 0.3)!;
		expect(stun(them, "bat", "light", lands - 0.25)).toBe(false);
		expect(them.phase).toBe("heavy");
		expect(stun(them, "fists", "light", lands - 0.25)).toBe(true);
		for (const by of ["bat", "pistol"] as const) {
			const other = newStance();
			const at = startStrike(other, "bat", "heavy", 0, 0.3)!;
			expect(stun(other, by, by === "bat" ? "heavy" : "light", at - 0.05)).toBe(true);
		}
	});

	it("does nothing to somebody sturdy unless it is heavy", () => {
		startStrike(them, "bat", "light", 0, 0.3);
		expect(stun(them, "fists", "light", 0.1, true)).toBe(false);
		expect(them.phase).toBe("light");
		expect(stun(them, "bat", "heavy", 0.2, true)).toBe(true);
	});

	it("never holds anybody up for ever", () => {
		for (const at of [0, 0.4, 0.8]) stun(them, "bat", "light", at);
		settle(them, 1.1);
		const lands = startStrike(them, "bat", "light", 1.1, 0.3)!;
		expect(stun(them, "bat", "light", 1.2)).toBe(false);
		expect(them.phase).toBe("light");
		expect(lands).toBeGreaterThan(1.2);
	});

	it("leaves room to land a second strike before they are back, with every weapon", () => {
		for (const weapon of ["fists", "bat", "crowbar"] as const) {
			const [a, b] = [newStance(), newStance()];
			const first = startStrike(a, weapon, "light", 0)!;
			finishStrike(a, weapon, true, first, PLAIN_SKILL);
			stun(b, weapon, "light", first);
			const second = startStrike(a, weapon, "light", a.until)!;
			const theirs = startStrike(b, "bat", "light", b.until, 0.34)!;
			expect(second).toBeLessThan(theirs);
		}
	});

	it("gives whoever breaks a guard time for one more, with every weapon", () => {
		for (const weapon of ["fists", "bat", "crowbar"] as const) {
			const [a, b] = [newStance(), newStance()];
			setGuard(b, true, 0, PLAIN_SKILL);
			const lands = startStrike(a, weapon, "heavy", 0)!;
			finishStrike(a, weapon, true, lands, PLAIN_SKILL);
			expect(meet(b, "heavy", true, lands, PLAIN_SKILL, weapon)).toBe("broken");
			expect(a.until + MELEE[weapon].windup).toBeLessThan(b.until);
		}
	});
});

describe("Losing one's balance", () => {
	const RIVAL = { ...PLAIN_SKILL, balance: 50 };
	beforeEach(() => {
		me = newStance();
		them = newStance();
	});

	it("takes a parry and two strikes, and leaves time for a heavy one", () => {
		knockOpen(them, 0);
		expect(wear(them, "parry", 0, RIVAL)).toBe(false);
		expect(balanceLeft(them, 0, RIVAL)).toBeCloseTo(0.3, 5);
		expect(wear(them, "light", 0.4, RIVAL)).toBe(false);
		expect(wear(them, "light", 0.9, RIVAL)).toBe(true);
		expect(them.reeling).toBe(true);
		expect(balanceLeft(them, 1, RIVAL)).toBe(0);
		// Half a second to notice, and then the whole heavy strike.
		expect(them.until - 0.9).toBeGreaterThan(0.5 + 0.4 + 0.3);
		settle(them, them.until);
		expect(them.reeling).toBe(false);
		expect(balanceLeft(them, them.until, RIVAL)).toBe(1);
	});

	it("comes back when they are left alone", () => {
		wear(them, "heavy", 0, RIVAL);
		expect(balanceLeft(them, 2, RIVAL)).toBeCloseTo(0.6, 5);
		expect(balanceLeft(them, 3.5, RIVAL)).toBeCloseTo(0.9, 5);
		expect(balanceLeft(them, 9, RIVAL)).toBe(1);
	});

	it("never happens to somebody who has none to lose", () => {
		for (let i = 0; i < 20; i++) expect(wear(them, "heavy", i, PLAIN_SKILL)).toBe(false);
		expect(balanceLeft(them, 20, PLAIN_SKILL)).toBe(1);
	});
});

describe("Sides", () => {
	it("are answered from the other side, whatever both of them hold", () => {
		// Their right is your left, so an answer from your own right goes in on the other side.
		for (const theirs of ["fists", "bat", "crowbar"] as const)
			for (const mine of ["bat", "crowbar"] as const)
				for (const step of [0, 1, 2]) {
					const side = sideOf(theirs, step);
					expect(sideOf(mine, answerTo(side, mine))).toBe(side);
				}
	});

	it("show in the very next strike, and only in that one", () => {
		me = newStance();
		me.side = 2;
		const lands = startStrike(me, "bat", "light", 0)!;
		expect(chainStep(me)).toBe(2);
		finishStrike(me, "bat", true, lands, PLAIN_SKILL);
		expect(chainStep(me)).toBe(1);
	});
});

describe("A crowbar", () => {
	it("gets through a guard in half the strikes", () => {
		them = newStance();
		setGuard(them, true, 0, PLAIN_SKILL);
		expect(meet(them, "light", true, 1, PLAIN_SKILL, "crowbar")).toBe("blocked");
		expect(meet(them, "light", true, 2, PLAIN_SKILL, "crowbar")).toBe("broken");
	});
});

describe("Stepping aside", () => {
	it("works every second and a quarter, from a guard too, but never in the middle of a swing", () => {
		me = newStance();
		expect(trySidestep(me, 0)).toBe(true);
		expect(trySidestep(me, 1.2)).toBe(false);
		setGuard(me, true, 1.2, PLAIN_SKILL);
		expect(trySidestep(me, 1.25)).toBe(true);
		startStrike(me, "bat", "heavy", 3);
		expect(trySidestep(me, 3.1)).toBe(false);
	});

	it("lets a player out of the last part of a recovery, but not into the next strike any sooner", () => {
		for (const [strike, from] of [
			["light", 0.2],
			["heavy", 0.35],
		] as const) {
			me = newStance();
			const lands = startStrike(me, "bat", strike, 1)!;
			expect(maySidestep(me, lands - 0.01)).toBe(false);
			finishStrike(me, "bat", false, lands, PLAIN_SKILL);
			expect(maySidestep(me, lands + from - 0.02)).toBe(false);
			expect(maySidestep(me, lands + from + 0.01)).toBe(true);
			expect(startStrike(me, "bat", "light", lands + from + 0.01)).toBeUndefined();
		}
	});

	it("keeps recruits and rivals to the whole recovery", () => {
		me = newStance();
		const lands = startStrike(me, "bat", "heavy", 1)!;
		finishStrike(me, "bat", false, lands, PLAIN_SKILL);
		expect(trySidestep(me, lands + 0.5)).toBe(false);
	});
});

describe("Keeping a swing on its course", () => {
	it("turns the short way round, a little in every step", () => {
		expect(turnTowards(0, 90, 25)).toBe(25);
		expect(turnTowards(170, -170, 25)).toBe(190);
		expect(turnTowards(-170, 170, 25)).toBe(-190);
	});

	it("stops exactly where it should", () => {
		expect(turnTowards(80, 90, 25)).toBe(90);
		expect(turnTowards(90, 90, 25)).toBe(90);
	});

	it("gets half way round before the quickest punch lands", () => {
		let heading = 0;
		for (let step = 0; step < math.floor(0.14 * 60); step++) heading = turnTowards(heading, 179);
		expect(heading).toBe(179);
	});
});
