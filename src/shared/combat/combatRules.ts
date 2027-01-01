/** The fight itself, with no engine calls: time always comes in as an argument. */

import { FALL_LIFT, FALL_LIFT_SHARE, FALL_SPEEDS, HEAVY_FALL, MAX_HEALTH } from "shared/config/balance";
import { distance, Point } from "shared/carry/carryRules";
import { isExposed, newStance, resetStance, settle, Stance } from "shared/combat/melee";
import { GunId, GUNS, isGun, MeleeId, WeaponId } from "shared/combat/weapons";
import { HeldId } from "shared/props/held";

export interface Fighter {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	/** Only people in the same encounter can touch each other. 0 is peace: nobody can. */
	encounter: number;
	health: number;
	maxHealth: number;
	/** Taken before health, and only made whole between operations. */
	armor: number;
	maxArmor: number;
	melee: MeleeId;
	/** Their own weapon, while they hold something they have picked up. */
	spare: MeleeId | undefined;
	/** The one gun they were issued, if any. */
	gun: GunId | undefined;
	/** What is in their hands: the gun while it is drawn, otherwise the melee weapon. */
	weapon: WeaponId;
	/** Rounds in the gun, and in their pockets. */
	ammo: number;
	reserve: number;
	reloadEndsAt: number | undefined;
	nextShotAt: number;
	readonly stance: Stance;
	downSince: number | undefined;
	/** Carried to safety: out of the fight until it ends. */
	sittingOut: boolean;
}

export type AttackVerdict =
	| "ok"
	| "peace"
	| "down"
	| "carrying"
	| "busy"
	| "cooldown"
	| "reloading"
	| "empty"
	| "unarmed";

export function createFighter(id: string, name: string, team: string, encounter: number, weapon: WeaponId): Fighter {
	const fighter: Fighter = {
		id,
		name,
		team,
		encounter,
		health: MAX_HEALTH,
		maxHealth: MAX_HEALTH,
		armor: 0,
		maxArmor: 0,
		melee: isGun(weapon) ? "bat" : weapon,
		spare: undefined,
		gun: undefined,
		weapon: isGun(weapon) ? "bat" : weapon,
		ammo: 0,
		reserve: 0,
		reloadEndsAt: undefined,
		nextShotAt: 0,
		stance: newStance(),
		downSince: undefined,
		sittingOut: false,
	};
	if (isGun(weapon)) {
		issue(fighter, weapon, GUNS[weapon].carried);
		draw(fighter, true);
	}
	return fighter;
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
export function fallVelocity(
	weapon: WeaponId,
	heavy: boolean,
	from: Point,
	to: Point,
): { x: number; y: number; z: number } {
	const gap = distance(from, to);
	const speed = FALL_SPEEDS[weapon] * (heavy ? HEAVY_FALL : 1);
	const y = FALL_LIFT + speed * FALL_LIFT_SHARE;
	if (gap === 0) return { x: 0, y, z: 0 };
	return { x: ((to.x - from.x) * speed) / gap, y, z: ((to.z - from.z) * speed) / gap };
}

export function canHurt(attacker: Fighter, target: Fighter): boolean {
	if (attacker.encounter === 0 || attacker.encounter !== target.encounter) return false;
	return attacker.team !== target.team && isUp(attacker) && isUp(target);
}

// ── What they carry ────────────────────────────────────────────────────────

/** Hand over a gun with this many rounds, already loaded, or take it away. */
export function issue(fighter: Fighter, gun: GunId | undefined, rounds: number): void {
	fighter.gun = gun;
	fighter.ammo = gun !== undefined ? math.min(rounds, GUNS[gun].magazine) : 0;
	fighter.reserve = gun !== undefined ? math.max(0, math.min(rounds, GUNS[gun].carried) - fighter.ammo) : 0;
	fighter.reloadEndsAt = undefined;
	if (gun === undefined || isGun(fighter.weapon)) fighter.weapon = fighter.melee;
}

export function equip(fighter: Fighter, melee: MeleeId): void {
	if (fighter.spare !== undefined) {
		fighter.spare = melee;
		return;
	}
	fighter.melee = melee;
	if (!isGun(fighter.weapon)) fighter.weapon = melee;
}

/** Something from the room instead of what they came with. A gun goes away for it. */
export function pickUp(fighter: Fighter, thing: HeldId): void {
	fighter.spare = fighter.spare ?? fighter.melee;
	fighter.melee = thing;
	fighter.weapon = thing;
	fighter.reloadEndsAt = undefined;
}

/** It is gone, and they have their own weapon again. */
export function letGo(fighter: Fighter): void {
	if (fighter.spare === undefined) return;
	fighter.melee = fighter.spare;
	fighter.spare = undefined;
	if (!isGun(fighter.weapon)) fighter.weapon = fighter.melee;
}

export function roundsLeft(fighter: Fighter): number {
	return fighter.gun !== undefined ? fighter.ammo + fighter.reserve : 0;
}

/** Take the gun out or put it away. False when there is none, or nothing left to fire. */
export function draw(fighter: Fighter, out: boolean): boolean {
	const { gun } = fighter;
	if (out && (gun === undefined || roundsLeft(fighter) === 0)) return false;
	fighter.weapon = out && gun !== undefined ? gun : fighter.melee;
	fighter.reloadEndsAt = undefined;
	return true;
}

/** Back on their feet. Being helped up mends neither armor nor an empty gun. */
export function recover(fighter: Fighter): void {
	fighter.health = fighter.maxHealth;
	fighter.downSince = undefined;
	fighter.sittingOut = false;
	fighter.reloadEndsAt = undefined;
	resetStance(fighter.stance);
}

// ── Guns ───────────────────────────────────────────────────────────────────

/** Fire a round. Spends it and starts the cooldown, whether or not it hits anything. */
export function tryShoot(fighter: Fighter, now: number, carrying: boolean): AttackVerdict {
	if (!isUp(fighter)) return "down";
	if (carrying) return "carrying";
	if (!isGun(fighter.weapon)) return "unarmed";
	settle(fighter.stance, now);
	if (isExposed(fighter.stance)) return "busy";
	if (fighter.reloadEndsAt !== undefined) return "reloading";
	if (now < fighter.nextShotAt) return "cooldown";
	if (fighter.ammo <= 0) return "empty";
	fighter.ammo -= 1;
	fighter.nextShotAt = now + GUNS[fighter.weapon].interval;
	return "ok";
}

/** `sooner` is how many seconds practice takes off. */
export function tryReload(fighter: Fighter, now: number, carrying: boolean, sooner = 0): boolean {
	if (!isGun(fighter.weapon) || !isUp(fighter) || carrying) return false;
	const gun = GUNS[fighter.weapon];
	if (fighter.reloadEndsAt !== undefined || fighter.ammo >= gun.magazine || fighter.reserve <= 0) return false;
	fighter.reloadEndsAt = now + gun.reload - sooner;
	return true;
}

/** Finish a reload once its time is up. Returns true when that happened. */
export function tickReload(fighter: Fighter, now: number): boolean {
	if (fighter.reloadEndsAt === undefined || now < fighter.reloadEndsAt) return false;
	fighter.reloadEndsAt = undefined;
	if (!isGun(fighter.weapon)) return false;
	const loaded = math.min(GUNS[fighter.weapon].magazine - fighter.ammo, fighter.reserve);
	fighter.ammo += loaded;
	fighter.reserve -= loaded;
	return true;
}

// ── Damage ─────────────────────────────────────────────────────────────────

/** Armor takes it first. Returns true when this hit knocks the target down. */
export function applyDamage(target: Fighter, amount: number, now: number): boolean {
	if (!isUp(target) || amount <= 0) return false;
	const absorbed = math.min(target.armor, amount);
	target.armor -= absorbed;
	target.health = math.max(0, target.health - (amount - absorbed));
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
