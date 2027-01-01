import { beforeEach, describe, expect, it } from "../framework";
import {
	applyDamage,
	canHurt,
	createFighter,
	draw,
	equip,
	fallVelocity,
	Fighter,
	inMeleeReach,
	issue,
	isUp,
	postureOf,
	recover,
	roundsLeft,
	tickReload,
	tryReload,
	tryShoot,
} from "shared/combat/combatRules";
import {
	GUNS,
	isBareHanded,
	isGun,
	MELEE,
	MeleeId,
	nextMelee,
	pelletDamageAt,
	pelletPaths,
	strikeDamage,
	WeaponId,
} from "shared/combat/weapons";
import { attackAllowed, crosses, isCombatSpot } from "shared/combat/zones";
import { ATTACK_START, HOME, LOOKOUT_POST, STANDBY, VAN_DROP, WAREHOUSE_POST } from "shared/world/districtLayout";

const ALL: ReadonlyArray<WeaponId> = [
	"fists",
	"knuckles",
	"bat",
	"crowbar",
	"revolver",
	"pistol",
	"sawnoff",
	"shotgun",
];
const { revolver, pistol, sawnoff, shotgun } = GUNS;
let boss: Fighter;
let rival: Fighter;

describe("Weapons match the GDD", () => {
	it("has the table's melee damage, reach and speed", () => {
		const row = (id: MeleeId) => [MELEE[id].light, MELEE[id].heavy, MELEE[id].reach, MELEE[id].interval];
		expect(row("fists")).toEqual([15, 28, 4, 0.35]);
		expect(row("bat")).toEqual([20, 35, 7, 0.55]);
		expect(row("crowbar")).toEqual([25, 42, 5, 0.75]);
		expect(row("knuckles")).toEqual([18, 34, 4, 0.38]);
	});

	it("rounds strength once, before armor", () => {
		expect([100, 101, 102].map((strength) => strikeDamage("bat", "heavy", strength))).toEqual([35, 35, 36]);
	});

	it("follows the range table for guns", () => {
		expect([45, 46, 75, 76].map((range) => pelletDamageAt(pistol, range))).toEqual([55, 35, 35, 0]);
		expect([12, 13, 25, 26].map((range) => pelletDamageAt(shotgun, range))).toEqual([20, 8, 8, 0]);
		expect([pistol.magazine, pistol.carried, pistol.interval, pistol.reload]).toEqual([6, 12, 0.45, 1.5]);
		expect([30, 31, 55, 56].map((range) => pelletDamageAt(revolver, range))).toEqual([60, 30, 30, 0]);
		expect([7, 8, 14, 15].map((range) => pelletDamageAt(sawnoff, range))).toEqual([22, 6, 6, 0]);
		expect([revolver.magazine, revolver.reload, sawnoff.magazine, sawnoff.reload]).toEqual([6, 3, 2, 2]);
		expect([shotgun.magazine, shotgun.carried, shotgun.interval, shotgun.reload]).toEqual([2, 4, 0.9, 2]);
	});

	it("fells anyone without a vest with a whole shell up close, and nobody in one", () => {
		for (const gun of [shotgun, sawnoff]) {
			const shell = pelletPaths(gun).size() * pelletDamageAt(gun, 5);
			expect(applyDamage(createFighter("t", "T", "b", 1, "fists"), shell, 0)).toBe(true);
			const vested = createFighter("v", "V", "b", 1, "fists");
			vested.armor = 30;
			expect(applyDamage(vested, shell, 0)).toBe(false);
		}
	});

	it("never fires a melee weapon, and never swings a gun", () => {
		expect(ALL.filter((each) => isGun(each))).toEqual(["revolver", "pistol", "sawnoff", "shotgun"]);
		expect(ALL.filter((each) => isBareHanded(each))).toEqual(["fists", "knuckles"]);
	});

	it("knocks down an unarmored target with two close pistol hits, and leaves 20 health through a vest", () => {
		const bare = createFighter("t", "T", "b", 1, "fists");
		expect(applyDamage(bare, pelletDamageAt(pistol, 20), 0)).toBe(false);
		expect(applyDamage(bare, pelletDamageAt(pistol, 20), 0)).toBe(true);
		const vest = createFighter("v", "V", "b", 1, "fists");
		vest.maxArmor = 30;
		vest.armor = 30;
		for (let i = 0; i < 2; i++) expect(applyDamage(vest, pelletDamageAt(pistol, 20), 0)).toBe(false);
		expect([vest.armor, vest.health]).toEqual([0, 20]);
	});

	it("goes round the three free weapons", () => {
		expect([nextMelee("bat"), nextMelee("crowbar"), nextMelee("fists")]).toEqual(["crowbar", "fists", "bat"]);
		// Brass knuckles come round only for somebody who bought them, and are left behind by anyone else.
		expect([nextMelee("fists", true), nextMelee("knuckles", true)]).toEqual(["knuckles", "bat"]);
		expect(nextMelee("knuckles")).toBe("bat");
	});
});

describe("Shooting", () => {
	beforeEach(() => {
		boss = createFighter("a", "Boss", "a", 1, "pistol");
		rival = createFighter("b", "Rival", "b", 1, "bat");
	});

	it("carries twelve rounds, six at a time, and then has none", () => {
		let now = 0;
		const empty = () => {
			for (let i = 0; i < 6; i++) {
				expect(tryShoot(boss, now, false)).toBe("ok");
				now += pistol.interval;
			}
			expect(tryShoot(boss, now, false)).toBe("empty");
		};
		empty();
		expect(tryReload(boss, now, false)).toBe(true);
		expect(tryShoot(boss, now + 1, false)).toBe("reloading");
		expect(tickReload(boss, now + 1.49)).toBe(false);
		expect(tickReload(boss, now + 1.5)).toBe(true);
		expect([boss.ammo, boss.reserve]).toEqual([6, 0]);
		now += 1.5;
		empty();
		expect(tryReload(boss, now, false)).toBe(false);
		expect(roundsLeft(boss)).toBe(0);
		expect(draw(boss, true)).toBe(false);
		draw(boss, false);
		expect(boss.weapon).toBe("bat");
	});

	it("only loads what is missing", () => {
		tryShoot(boss, 0, false);
		tryShoot(boss, 1, false);
		tryReload(boss, 2, false);
		tickReload(boss, 4);
		expect([boss.ammo, boss.reserve]).toEqual([6, 4]);
	});

	it("reloads sooner with practice", () => {
		tryShoot(boss, 0, false);
		tryReload(boss, 1, false, 0.2);
		expect(boss.reloadEndsAt).toBeCloseTo(2.3, 5);
	});

	it("refuses to fire faster than the weapon allows", () => {
		tryShoot(boss, 0, false);
		expect(tryShoot(boss, 0.1, false)).toBe("cooldown");
		expect(boss.ammo).toBe(5);
	});

	it("does nothing with full hands, with a bat or while down", () => {
		expect(tryShoot(boss, 0, true)).toBe("carrying");
		expect(tryShoot(rival, 0, false)).toBe("unarmed");
		applyDamage(boss, 100, 0);
		expect(tryShoot(boss, 9, false)).toBe("down");
	});

	it("cancels a reload when the gun is put away", () => {
		tryShoot(boss, 0, false);
		tryReload(boss, 0, false);
		draw(boss, false);
		expect(boss.reloadEndsAt).toBeUndefined();
		expect(tryReload(boss, 0, false)).toBe(false);
	});

	it("never hands out more than can be carried, and nobody without a gun can draw one", () => {
		issue(rival, "shotgun", 99);
		expect([rival.ammo, rival.reserve]).toEqual([2, 2]);
		expect(rival.weapon).toBe("bat");
		expect(draw(rival, true)).toBe(true);
		equip(rival, "crowbar");
		expect(rival.weapon).toBe("shotgun");
		issue(rival, undefined, 0);
		expect(rival.weapon).toBe("crowbar");
		expect(draw(rival, true)).toBe(false);
	});
});

describe("Who can be hurt", () => {
	beforeEach(() => {
		boss = createFighter("a", "Boss", "a", 1, "pistol");
		rival = createFighter("b", "Rival", "b", 1, "bat");
	});

	it("never hurts teammates, outsiders or anyone already down", () => {
		expect(canHurt(boss, rival)).toBe(true);
		expect(canHurt(boss, createFighter("c", "Lou", "a", 1, "bat"))).toBe(false);
		expect(canHurt(createFighter("d", "Third", "d", 2, "bat"), rival)).toBe(false);
		rival.encounter = 0;
		boss.encounter = 0;
		expect(canHurt(boss, rival)).toBe(false);
		rival.encounter = 1;
		boss.encounter = 1;
		applyDamage(rival, 100, 0);
		expect(canHurt(boss, rival)).toBe(false);
		expect(applyDamage(rival, 20, 1)).toBe(false);
	});

	it("gets up healthy, but with neither armor nor bullets back", () => {
		boss.maxArmor = 30;
		boss.armor = 10;
		tryShoot(boss, 0, false);
		applyDamage(boss, 200, 0);
		recover(boss);
		expect(isUp(boss)).toBe(true);
		expect([boss.health, boss.armor, boss.ammo]).toEqual([100, 0, 5]);
	});

	it("only swings at what is in front and in reach", () => {
		const here = { x: 0, z: 0 };
		const ahead = { x: 0, z: -1 };
		expect(inMeleeReach(here, ahead, { x: 0, z: -7 }, 7)).toBe(true);
		expect(inMeleeReach(here, ahead, { x: 0, z: -8 }, 7)).toBe(false);
		expect(inMeleeReach(here, ahead, { x: 0, z: 5 }, 7)).toBe(false);
	});
});

describe("Protected areas", () => {
	it("allows fighting on the street, at the van, at home and at the posts", () => {
		for (const spot of [ATTACK_START, VAN_DROP, HOME, LOOKOUT_POST, WAREHOUSE_POST]) {
			expect(isCombatSpot(spot)).toBe(true);
		}
		for (const spot of STANDBY) expect(isCombatSpot(spot)).toBe(false);
	});

	it("keeps the memorial garden and the Strip out of it", () => {
		expect(isCombatSpot({ x: 115, z: -100 })).toBe(false);
		expect(isCombatSpot({ x: 0, z: 10 })).toBe(false);
		expect(attackAllowed({ x: 0, z: -50 }, { x: 0, z: 10 })).toBe(false);
	});

	it("stops a shot that would pass over the garden", () => {
		expect(attackAllowed({ x: 115, z: -60 }, { x: 115, z: -140 })).toBe(false);
		expect(attackAllowed({ x: 0, z: -20 }, { x: 0, z: -180 })).toBe(true);
	});

	it("measures crossings, not just end points", () => {
		const box = { x0: 0, x1: 10, z0: 0, z1: 10 };
		expect(crosses(box, { x: -5, z: 5 }, { x: 15, z: 5 })).toBe(true);
		expect(crosses(box, { x: -5, z: 5 }, { x: -1, z: 5 })).toBe(false);
		expect(crosses(box, { x: -5, z: 12 }, { x: 15, z: 12 })).toBe(false);
	});
});

describe("Going down", () => {
	it("goes limp when knocked down, and never while carried or once rescued", () => {
		const fighter = createFighter("t", "T", "b", 1, "bat");
		expect(postureOf(fighter, false)).toBe("standing");
		applyDamage(fighter, 1000, 5);
		expect(postureOf(fighter, false)).toBe("limp");
		expect(postureOf(fighter, true)).toBe("carried");
		fighter.downSince = undefined;
		fighter.sittingOut = true;
		expect(postureOf(fighter, false)).toBe("sitting");
		recover(fighter);
		expect(postureOf(fighter, false)).toBe("standing");
	});

	it("falls away from the attacker, but never across the room", () => {
		for (const weapon of ALL) {
			const { x, y, z } = fallVelocity(weapon, true, { x: 10, z: 10 }, { x: 10, z: 4 });
			expect(x).toBe(0);
			expect(z).toBeLessThan(0);
			expect(y).toBeGreaterThan(0);
			// Even the hardest blow only carries someone a few steps.
			expect(-z).toBeLessThan(42);
			expect(y).toBeLessThan(36);
		}
	});

	it("just drops when the attacker stands in the same spot", () => {
		const { x, z } = fallVelocity("bat", false, { x: 1, z: 1 }, { x: 1, z: 1 });
		expect([x, z]).toEqual([0, 0]);
	});
});
