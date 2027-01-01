import { describe, expect, it } from "../framework";
import {
	jolt,
	MOST_JOLT,
	meetShield,
	newStance,
	PLAIN_SKILL,
	settle,
	setGuard,
	startHurl,
	startStrike,
	stun,
} from "shared/combat/melee";
import { createFighter, draw, equip, issue, letGo, pickUp } from "shared/combat/combatRules";
import { HEAVY_WAY, isImprovised, MELEE, MELEE_ORDER, nextMelee, paceWith } from "shared/combat/weapons";
import { HELD, HELD_IDS } from "shared/props/held";
import { BIG, BigId, labelOf, sizeOf, ThingId } from "shared/props/kinds";
import { GRIPS, LOOKS } from "shared/props/looks";
import { MOST_TEXT } from "shared/tags";

const BIGS = new Array<BigId>();
for (const [id] of pairs(BIG)) BIGS.push(id);
const ALL: Array<ThingId> = [...HELD_IDS, ...BIGS];

describe("Things in a room", () => {
	it("never hurt as much as a bat in good hands", () => {
		for (const id of HELD_IDS) {
			const { heavy, light, thrown } = HELD[id];
			if (light > MELEE.bat.light || heavy >= MELEE.bat.heavy || thrown.hurts >= MELEE.bat.heavy) throw id;
		}
		for (const id of BIGS) if (BIG[id].hurts >= MELEE.bat.heavy) throw id;
	});

	it("are spent after a blow or two, and a lid after three", () => {
		for (const id of HELD_IDS) expect(HELD[id].blows <= (id === "lid" ? 3 : 2)).toBe(true);
		expect(HELD.lid.blows).toBe(3);
	});

	it("slow people down when they are heavy, and hit wide", () => {
		expect(paceWith("crate") < paceWith("chair")).toBe(true);
		expect(paceWith("chair") < 1).toBe(true);
		expect(paceWith("bat")).toBe(1);
		for (const id of HELD_IDS) if (HELD[id].pace < 0.9 && !HEAVY_WAY[id].sweeps) throw `${id} is heavy for nothing`;
	});

	it("say what a hand does with them, short enough for the button", () => {
		for (const id of ALL) {
			if (labelOf(id).size() > 22 || labelOf(id).size() > MOST_TEXT) throw labelOf(id);
			if (LOOKS[id].shapes.size() === 0) throw `${id} looks like nothing`;
		}
		for (const id of HELD_IDS) if (GRIPS[id] === undefined) throw `nobody can hold the ${id}`;
	});

	it("are as large as they look", () => {
		for (const id of ALL) {
			const [w, h, d] = sizeOf(id);
			for (const { at, size, turn } of LOOKS[id].shapes) {
				if (turn !== undefined) continue;
				for (const [half, where, long] of [
					[w / 2, at[0], size[0]],
					[h / 2, at[1], size[1]],
					[d / 2, at[2], size[2]],
				])
					if (math.abs(where) + long / 2 > half + 0.25) throw `${id} sticks out of its box`;
			}
		}
	});
});

describe("Something in somebody's hands", () => {
	it("takes the place of their own weapon until it is gone", () => {
		const boss = createFighter("a", "A", "us", 1, "crowbar");
		pickUp(boss, "chair");
		expect(boss.weapon).toBe("chair");
		expect(isImprovised(boss.weapon)).toBe(true);
		pickUp(boss, "pan");
		letGo(boss);
		expect(boss.weapon).toBe("crowbar");
		expect(boss.melee).toBe("crowbar");
		letGo(boss);
		expect(boss.melee).toBe("crowbar");
	});

	it("has a gun put away, and gives it back with every round", () => {
		const boss = createFighter("a", "A", "us", 1, "bat");
		issue(boss, "pistol", 9);
		draw(boss, true);
		pickUp(boss, "crate");
		expect(boss.weapon).toBe("crate");
		letGo(boss);
		expect(boss.weapon).toBe("bat");
		expect(boss.gun).toBe("pistol");
		expect(boss.ammo + boss.reserve).toBe(9);
	});

	it("does not keep them from choosing another weapon for later, and is never one to choose", () => {
		const boss = createFighter("a", "A", "us", 1, "bat");
		pickUp(boss, "wrench");
		equip(boss, "fists");
		expect(boss.weapon).toBe("wrench");
		letGo(boss);
		expect(boss.weapon).toBe("fists");
		for (const own of MELEE_ORDER) expect(isImprovised(nextMelee(own, true))).toBe(false);
	});
});

describe("Being hit by the room", () => {
	it("holds somebody up once, and then they stand firm for a while", () => {
		const them = newStance();
		expect(jolt(them, 0.9, 10)).toBe(true);
		expect(them.phase).toBe("recover");
		expect(jolt(them, 0.9, 10.5)).toBe(false);
		settle(them, 10.91);
		expect(them.phase).toBe("ready");
		expect(jolt(them, 0.9, 11)).toBe(false);
		expect(jolt(them, 0.9, 12.6)).toBe(true);
	});

	it("never takes more than its share of a fight, whatever flies about", () => {
		for (const fists of [false, true]) {
			const them = newStance();
			let [held, longest, run] = [0, 0, 0];
			for (let tick = 0; tick < 6000; tick++) {
				const now = tick / 100;
				settle(them, now);
				jolt(them, 5, now);
				// Somebody hammers away at them at the same time.
				if (fists && tick % 35 === 0) stun(them, "fists", "light", now);
				run = them.phase === "recover" ? run + 1 : 0;
				if (run > 0) held += 1;
				longest = math.max(longest, run / 100);
			}
			if (longest > MOST_JOLT + 0.3) throw `held for ${longest} seconds`;
			if (held / 6000 > 0.66) throw `held for ${held / 60} percent of the time`;
		}
	});

	it("adds nothing for whoever already stands open", () => {
		const them = newStance();
		them.phase = "broken";
		them.until = 11;
		expect(jolt(them, 0.9, 10)).toBe(false);
		expect(them.until).toBe(11);
	});
});

describe("A bin lid", () => {
	it("stops what would break any other guard, and still parries", () => {
		const me = newStance();
		setGuard(me, true, 10, PLAIN_SKILL);
		expect(meetShield(me, "heavy", 10.05, PLAIN_SKILL)).toBe("blocked");
		expect(meetShield(me, "light", 10.1, PLAIN_SKILL)).toBe("parried");
		expect(meetShield(me, "light", 11, PLAIN_SKILL)).toBe("blocked");
		expect(me.phase).toBe("guard");
	});
});

describe("Drawing back to throw", () => {
	it("keeps their hands busy until it is out of them, and is spoiled by a hit", () => {
		const me = newStance();
		const leaves = startHurl(me, 10, 0.26, 0.3);
		expect(leaves).toBeCloseTo(10.26, 5);
		expect(startStrike(me, "bat", "light", 10.3)).toBeUndefined();
		const planned = me.until;
		stun(me, "bat", "heavy", 10.2);
		expect(me.until === planned).toBe(false);
		expect(startHurl(me, 10.25, 0.26, 0.3)).toBeUndefined();
	});
});
