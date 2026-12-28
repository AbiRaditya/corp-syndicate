import { beforeEach, describe, expect, it } from "../framework";
import {
	applyDamage,
	canHurt,
	createFighter,
	equip,
	fallVelocity,
	Fighter,
	inMeleeReach,
	isUp,
	postureOf,
	recover,
	stagger,
	tickReload,
	tryAttack,
	tryReload,
	tryShove,
} from "shared/combat/combatRules";
import { GunWeapon, nextWeapon, pelletDamageAt, WEAPON_ORDER, WEAPONS } from "shared/combat/weapons";
import { SPRINT_SPEED } from "shared/config/balance";
import { attackAllowed, crosses, isCombatSpot } from "shared/combat/zones";
import { ATTACK_START, HOME, LOOKOUT_POST, STANDBY, VAN_DROP, WAREHOUSE_POST } from "shared/world/districtLayout";

const pistol = WEAPONS.pistol as GunWeapon;
const shotgun = WEAPONS.shotgun as GunWeapon;
let boss: Fighter;
let rival: Fighter;

describe("Weapons match the GDD", () => {
	it("knocks down on the fifth pistol hit", () => {
		const target = createFighter("t", "T", "b", 1, "fists");
		for (let hit = 1; hit <= 4; hit++) expect(applyDamage(target, pistol.pelletDamage, 0)).toBe(false);
		expect(applyDamage(target, pistol.pelletDamage, 0)).toBe(true);
	});

	it("knocks down on the third full close-range shotgun blast", () => {
		const target = createFighter("t", "T", "b", 1, "fists");
		const blast = shotgun.pellets * pelletDamageAt(shotgun, 5);
		expect(blast).toBe(40);
		applyDamage(target, blast, 0);
		expect(applyDamage(target, blast, 0)).toBe(false);
		expect(applyDamage(target, blast, 0)).toBe(true);
	});

	it("follows the GDD's range table", () => {
		expect([60, 61, 90, 91].map((range) => pelletDamageAt(pistol, range))).toEqual([20, 10, 10, 0]);
		expect([12, 13, 30, 31].map((range) => pelletDamageAt(shotgun, range))).toEqual([8, 4, 4, 0]);
		expect(WEAPON_ORDER.map((id) => WEAPONS[id].interval)).toEqual([0.35, 0.9, 0.75, 1, 0.45]);
	});

	it("gives each melee weapon its own strength", () => {
		const { fists, bat, crowbar } = WEAPONS;
		if (fists.type !== "melee" || bat.type !== "melee" || crowbar.type !== "melee") throw "not melee";
		expect(fists.damage).toBe(15);
		expect(bat.damage).toBe(20);
		expect(crowbar.damage).toBe(25);
		expect(bat.reach).toBeGreaterThan(crowbar.reach);
		expect(crowbar.reach).toBeGreaterThan(fists.reach);
		expect(crowbar.interval).toBeGreaterThan(bat.interval);
		expect(bat.interval).toBeGreaterThan(fists.interval);
	});

	it("cycles through all five", () => {
		let weapon = WEAPON_ORDER[0];
		for (let i = 0; i < 5; i++) weapon = nextWeapon(weapon);
		expect(weapon).toBe(WEAPON_ORDER[0]);
	});
});

describe("Attacking", () => {
	beforeEach(() => {
		boss = createFighter("a", "Boss", "a", 1, "pistol");
		rival = createFighter("b", "Rival", "b", 1, "bat");
	});

	it("fires eight rounds, then needs a 1.5 second reload", () => {
		let now = 0;
		for (let i = 0; i < 8; i++) {
			expect(tryAttack(boss, now, false)).toBe("ok");
			now += pistol.interval;
		}
		expect(tryAttack(boss, now, false)).toBe("empty");
		expect(tryReload(boss, now, false)).toBe(true);
		expect(tryAttack(boss, now + 1, false)).toBe("reloading");
		expect(tickReload(boss, now + 1.49)).toBe(false);
		expect(tickReload(boss, now + 1.5)).toBe(true);
		expect(tryAttack(boss, now + 1.5, false)).toBe("ok");
	});

	it("refuses to fire faster than the weapon allows", () => {
		tryAttack(boss, 0, false);
		expect(tryAttack(boss, 0.1, false)).toBe("cooldown");
		expect(boss.ammo).toBe(7);
	});

	it("does nothing with full hands, while staggered or while down", () => {
		expect(tryAttack(boss, 0, true)).toBe("carrying");
		expect(tryShove(boss, 0, true)).toBe(false);
		stagger(boss, 0);
		expect(tryAttack(boss, 0.1, false)).toBe("staggered");
		applyDamage(boss, 100, 0);
		expect(tryAttack(boss, 9, false)).toBe("down");
	});

	it("shoves at most every three seconds", () => {
		expect(tryShove(boss, 0, false)).toBe(true);
		expect(tryShove(boss, 2.9, false)).toBe(false);
		expect(tryShove(boss, 3, false)).toBe(true);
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

	it("recovers to full health with a full magazine", () => {
		tryAttack(boss, 0, false);
		applyDamage(boss, 100, 0);
		recover(boss);
		expect(isUp(boss)).toBe(true);
		expect(boss.health).toBe(100);
		expect(boss.ammo).toBe(8);
	});

	it("cancels a reload when the weapon changes", () => {
		tryAttack(boss, 0, false);
		tryReload(boss, 0, false);
		equip(boss, "bat");
		expect(boss.reloadEndsAt).toBeUndefined();
		expect(tryReload(boss, 0, false)).toBe(false);
	});

	it("only swings at what is in front and in reach", () => {
		const here = { x: 0, z: 0 };
		const ahead = { x: 0, z: -1 };
		expect(inMeleeReach(here, ahead, { x: 0, z: -7 }, 8)).toBe(true);
		expect(inMeleeReach(here, ahead, { x: 0, z: -9 }, 8)).toBe(false);
		expect(inMeleeReach(here, ahead, { x: 0, z: 5 }, 8)).toBe(false);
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

	it("falls away from the attacker, slower than anyone runs", () => {
		for (const weapon of WEAPON_ORDER) {
			const { x, y, z } = fallVelocity(weapon, { x: 10, z: 10 }, { x: 10, z: 4 });
			expect(x).toBe(0);
			expect(z).toBeLessThan(0);
			expect(y).toBeGreaterThan(0);
			expect(-z).toBeLessThan(SPRINT_SPEED);
		}
	});

	it("just drops when the attacker stands in the same spot", () => {
		const { x, z } = fallVelocity("bat", { x: 1, z: 1 }, { x: 1, z: 1 });
		expect([x, z]).toEqual([0, 0]);
	});
});
