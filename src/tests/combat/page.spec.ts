/** The examples written out on the combat page, with the numbers it gives. */

import { beforeEach, describe, expect, it } from "../framework";
import {
	applyDamage,
	createFighter,
	draw,
	Fighter,
	issue,
	isUp,
	roundsLeft,
	tickReload,
	tryReload,
	tryShoot,
} from "shared/combat/combatRules";
import { finishStrike, meet, MeleeSkill, newStance, PLAIN_SKILL, setGuard } from "shared/combat/melee";
import { GUNS, pelletDamageAt, pelletPaths, strikeDamage } from "shared/combat/weapons";

const { pistol, shotgun } = GUNS;
let target: Fighter;

describe("The combat page's examples", () => {
	beforeEach(() => {
		target = createFighter("t", "T", "b", 1, "bat");
	});

	it("wears down 30 armor and 100 health with two pistol hits and a bat", () => {
		target.armor = 30;
		expect(applyDamage(target, pelletDamageAt(pistol, 10), 1)).toBe(false);
		expect([target.armor, target.health]).toEqual([0, 75]);
		expect(applyDamage(target, pelletDamageAt(pistol, 10), 2)).toBe(false);
		expect(target.health).toBe(20);
		expect(applyDamage(target, strikeDamage("bat", "light"), 3)).toBe(true);
		expect([isUp(target), target.downSince]).toEqual([false, 3]);
	});

	it("goes down once, however much more arrives", () => {
		expect(applyDamage(target, 1000, 5)).toBe(true);
		expect(applyDamage(target, 1000, 6)).toBe(false);
		expect(target.downSince).toBe(5);
	});

	it("does 100 with a whole shell up close, 40 further off and nothing beyond", () => {
		const total = (range: number) => pelletPaths(shotgun).size() * pelletDamageAt(shotgun, range);
		expect([total(12), total(12.1), total(25), total(25.1)]).toEqual([100, 40, 40, 0]);
	});

	it("loses reach at 45 and 75 studs with the pistol", () => {
		const close = pelletDamageAt(pistol, 45);
		expect(pelletDamageAt(pistol, 45.1)).toBeLessThan(close);
		expect(pelletDamageAt(pistol, 75)).toBe(pelletDamageAt(pistol, 45.1));
		expect(pelletDamageAt(pistol, 75.1)).toBe(0);
	});

	it("spreads five pellets the same way every time, one of them straight ahead", () => {
		const paths = pelletPaths(shotgun);
		expect(paths).toEqual(pelletPaths(shotgun));
		expect(paths.size()).toBe(5);
		expect(paths[0].tilt).toBe(0);
		const turns = paths.filter(({ tilt }) => tilt > 0).map(({ turn }) => turn);
		expect(turns).toEqual([45, 135, 225, 315]);
		expect(pelletPaths(pistol)).toEqual([{ turn: 0, tilt: 0 }]);
	});

	it("only takes a round when a shot really leaves the gun", () => {
		issue(target, "pistol", 7);
		draw(target, true);
		expect(tryShoot(target, 10, false)).toBe("ok");
		expect(tryShoot(target, 10, false)).toBe("cooldown");
		expect(roundsLeft(target)).toBe(6);
		expect(tryReload(target, 11, false)).toBe(true);
		expect(tryReload(target, 11.1, false)).toBe(false);
		tickReload(target, 11 + pistol.reload);
		tickReload(target, 12 + pistol.reload);
		expect(roundsLeft(target)).toBe(6);
	});

	it("cannot parry a heavy strike, and breaks through on the fourth light one against wraps", () => {
		const stance = newStance();
		setGuard(stance, true, 1, PLAIN_SKILL);
		expect(meet(stance, "heavy", true, 1.01, PLAIN_SKILL)).toBe("broken");
		const wraps: MeleeSkill = { ...PLAIN_SKILL, blocks: 3 };
		const second = newStance();
		setGuard(second, true, 0, wraps);
		const met = [1, 2, 3, 4].map((at) => meet(second, "light", true, at, wraps));
		expect(met).toEqual(["blocked", "blocked", "blocked", "broken"]);
	});

	it("leaves a missed heavy open for half a second at the very least", () => {
		const stance = newStance();
		stance.phase = "heavy";
		finishStrike(stance, "bat", false, 2, { ...PLAIN_SKILL, heavyMissSeconds: 0.5 });
		expect(stance.until).toBeCloseTo(2.5, 5);
	});
});
