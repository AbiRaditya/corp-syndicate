/** The fight itself, with no engine calls: time always comes in as an argument. */

import { FALL_LIFT, FALL_SPEEDS, MAX_HEALTH, SHOVE_COOLDOWN, STAGGER_SECONDS } from "shared/config/balance";
import { distance, Point } from "shared/carry/carryRules";
import { WeaponId, WEAPONS } from "shared/combat/weapons";

export interface Fighter {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	/** Only people in the same encounter can touch each other. 0 is peace: nobody can. */
	encounter: number;
	health: number;
	weapon: WeaponId;
	ammo: number;
	reloadEndsAt: number | undefined;
	nextAttackAt: number;
	nextShoveAt: number;
	staggeredUntil: number;
	downSince: number | undefined;
	/** Carried to safety: out of the fight until it ends. */
	sittingOut: boolean;
}

export type AttackVerdict = "ok" | "peace" | "down" | "carrying" | "staggered" | "cooldown" | "reloading" | "empty";

function magazineOf(weapon: WeaponId): number {
	const def = WEAPONS[weapon];
	return def.type === "gun" ? def.magazine : 0;
}

export function createFighter(id: string, name: string, team: string, encounter: number, weapon: WeaponId): Fighter {
	return {
		id,
		name,
		team,
		encounter,
		weapon,
		health: MAX_HEALTH,
		ammo: magazineOf(weapon),
		reloadEndsAt: undefined,
		nextAttackAt: 0,
		nextShoveAt: 0,
		staggeredUntil: 0,
		downSince: undefined,
		sittingOut: false,
	};
}

export function isUp(fighter: Fighter): boolean {
	return fighter.downSince === undefined && !fighter.sittingOut;
}

export type Posture = "standing" | "limp" | "carried" | "sitting";

/** How someone's body should be. Those already rescued sit and wait. */
export function postureOf(fighter: Fighter, carried: boolean): Posture {
	if (carried) return "carried";
	if (fighter.downSince !== undefined) return "limp";
	return fighter.sittingOut ? "sitting" : "standing";
}

/** Which way, and how fast, a hit sends whoever it knocks down: away from the attacker. */
export function fallVelocity(weapon: WeaponId, from: Point, to: Point): { x: number; y: number; z: number } {
	const gap = distance(from, to);
	const speed = gap > 0 ? FALL_SPEEDS[weapon] / gap : 0;
	return { x: (to.x - from.x) * speed, y: FALL_LIFT, z: (to.z - from.z) * speed };
}

export function canHurt(attacker: Fighter, target: Fighter): boolean {
	if (attacker.encounter === 0 || attacker.encounter !== target.encounter) return false;
	return attacker.team !== target.team && isUp(attacker) && isUp(target);
}

export function equip(fighter: Fighter, weapon: WeaponId): void {
	fighter.weapon = weapon;
	fighter.ammo = magazineOf(weapon);
	fighter.reloadEndsAt = undefined;
}

export function recover(fighter: Fighter): void {
	fighter.health = MAX_HEALTH;
	fighter.downSince = undefined;
	fighter.sittingOut = false;
	fighter.staggeredUntil = 0;
	equip(fighter, fighter.weapon);
}

/** Start a swing or fire a round. Spends the ammunition and starts the cooldown. */
export function tryAttack(fighter: Fighter, now: number, carrying: boolean): AttackVerdict {
	if (!isUp(fighter)) return "down";
	if (carrying) return "carrying";
	if (now < fighter.staggeredUntil) return "staggered";
	if (fighter.reloadEndsAt !== undefined) return "reloading";
	if (now < fighter.nextAttackAt) return "cooldown";
	const weapon = WEAPONS[fighter.weapon];
	if (weapon.type === "gun") {
		if (fighter.ammo <= 0) return "empty";
		fighter.ammo -= 1;
	}
	fighter.nextAttackAt = now + weapon.interval;
	return "ok";
}

export function tryReload(fighter: Fighter, now: number, carrying: boolean): boolean {
	const weapon = WEAPONS[fighter.weapon];
	if (weapon.type !== "gun" || !isUp(fighter) || carrying) return false;
	if (fighter.reloadEndsAt !== undefined || fighter.ammo >= weapon.magazine) return false;
	fighter.reloadEndsAt = now + weapon.reload;
	return true;
}

/** Finish a reload once its time is up. Returns true when that happened. */
export function tickReload(fighter: Fighter, now: number): boolean {
	if (fighter.reloadEndsAt === undefined || now < fighter.reloadEndsAt) return false;
	fighter.reloadEndsAt = undefined;
	fighter.ammo = magazineOf(fighter.weapon);
	return true;
}

export function tryShove(fighter: Fighter, now: number, carrying: boolean, cooldown = SHOVE_COOLDOWN): boolean {
	if (!isUp(fighter) || carrying || now < fighter.staggeredUntil || now < fighter.nextShoveAt) return false;
	fighter.nextShoveAt = now + cooldown;
	return true;
}

export function stagger(fighter: Fighter, now: number): void {
	fighter.staggeredUntil = now + STAGGER_SECONDS;
}

/** Returns true when this hit knocks the target down. */
export function applyDamage(target: Fighter, amount: number, now: number): boolean {
	if (!isUp(target) || amount <= 0) return false;
	target.health = math.max(0, target.health - amount);
	if (target.health > 0) return false;
	target.downSince = now;
	target.reloadEndsAt = undefined;
	return true;
}

/** In front of the attacker and close enough. Point-blank counts from any side. */
export function inMeleeReach(from: Point, facing: Point, to: Point, reach: number): boolean {
	const gap = distance(from, to);
	if (gap > reach) return false;
	if (gap < 1.5) return true;
	const size = math.sqrt(facing.x ** 2 + facing.z ** 2);
	if (size === 0) return false;
	const dot = ((to.x - from.x) * facing.x + (to.z - from.z) * facing.z) / (gap * size);
	return dot >= 0.5;
}
