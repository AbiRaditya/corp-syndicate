import { beforeEach, describe, expect, it } from "../framework";
import {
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
	trySidestep,
} from "shared/combat/melee";
import { MeleeId } from "shared/combat/weapons";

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

	it("break a guard for half a second without hurting, even a fresh one", () => {
		setGuard(them, true, 0, PLAIN_SKILL);
		expect(meet(them, "heavy", true, 0.05, PLAIN_SKILL)).toBe("broken");
		expect(isExposed(them)).toBe(true);
		expect(startStrike(them, "bat", "light", 0.3)).toBeUndefined();
		settle(them, 0.56);
		// They never let go of the button, so it goes straight back up, with nothing left in it.
		expect(them.phase).toBe("guard");
		expect(meet(them, "light", true, 0.9, PLAIN_SKILL)).toBe("broken");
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

	it("works in the first fifth of a second of a guard, and leaves the attacker open for half a second", () => {
		setGuard(them, true, 1, PLAIN_SKILL);
		expect(meet(them, "light", true, 1.2, PLAIN_SKILL)).toBe("parried");
		knockOpen(me, 1.2);
		expect(startStrike(me, "bat", "light", 1.6)).toBeUndefined();
		expect(startStrike(me, "bat", "light", 1.71)).toBeDefined();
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
});
