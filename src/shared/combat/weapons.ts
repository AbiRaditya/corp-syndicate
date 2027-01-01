/**
 * What people fight with. A weapon is the same for a Boss, a recruit and a
 * guard. Fists, bat and crowbar are free for everyone; the rest is bought for
 * one person.
 */

import { Held, HELD, HeldId, heldTable, isHeld } from "shared/props/held";

/** What somebody owns, and keeps. */
export type OwnMeleeId = "fists" | "bat" | "crowbar" | "knuckles";
/** And what they have picked up, for a blow or two. */
export type MeleeId = OwnMeleeId | HeldId;
export type GunId = "revolver" | "pistol" | "sawnoff" | "shotgun";
/** What goes in a gun. Guns that take the same rounds share the family's stock of them. */
export type Caliber = "pistol" | "shotgun";
export type WeaponId = MeleeId | GunId;
/** A tap, or a swing somebody commits to. */
export type Strike = "light" | "heavy";

export interface MeleeWeapon {
	readonly type: "melee";
	readonly label: string;
	readonly light: number;
	readonly heavy: number;
	readonly reach: number;
	/** Seconds before a light strike lands: time to raise a guard or step aside. */
	readonly windup: number;
	/** Seconds from one light strike to the next. */
	readonly interval: number;
}

export interface GunWeapon {
	readonly type: "gun";
	readonly label: string;
	readonly takes: Caliber;
	readonly pellets: number;
	/** Damage of each pellet up to fullRange, then farDamage up to maxRange, and nothing beyond. */
	readonly pelletDamage: number;
	readonly fullRange: number;
	readonly farDamage: number;
	readonly maxRange: number;
	readonly spreadDegrees: number;
	readonly interval: number;
	readonly magazine: number;
	/** The most somebody can carry, loaded rounds included. */
	readonly carried: number;
	readonly reload: number;
}

export type Weapon = MeleeWeapon | GunWeapon;

function asWeapon({ label, light, heavy, reach, windup, interval }: Held): MeleeWeapon {
	return { type: "melee", label, light, heavy, reach, windup, interval };
}

export const MELEE: Record<MeleeId, MeleeWeapon> = {
	...heldTable(asWeapon),
	fists: { type: "melee", label: "Fists", light: 15, heavy: 28, reach: 4, windup: 0.14, interval: 0.35 },
	bat: { type: "melee", label: "Bat", light: 20, heavy: 35, reach: 7, windup: 0.22, interval: 0.55 },
	knuckles: {
		type: "melee",
		label: "Knuckles",
		light: 18,
		heavy: 34,
		reach: 4,
		windup: 0.14,
		interval: 0.38,
	},
	crowbar: { type: "melee", label: "Crowbar", light: 25, heavy: 42, reach: 5, windup: 0.3, interval: 0.75 },
};

export const GUNS: Record<GunId, GunWeapon> = {
	// The first gun a family can afford. Hits hard up close, and takes its time to load.
	revolver: {
		type: "gun",
		label: "Revolver",
		takes: "pistol",
		pellets: 1,
		pelletDamage: 60,
		fullRange: 30,
		farDamage: 30,
		maxRange: 55,
		spreadDegrees: 0.9,
		interval: 0.6,
		magazine: 6,
		carried: 12,
		reload: 3,
	},
	pistol: {
		type: "gun",
		label: "Pistol",
		takes: "pistol",
		pellets: 1,
		pelletDamage: 55,
		fullRange: 45,
		farDamage: 35,
		maxRange: 75,
		spreadDegrees: 0.6,
		interval: 0.45,
		magazine: 6,
		carried: 12,
		reload: 1.5,
	},
	// Terrible at two steps, useless at ten.
	sawnoff: {
		type: "gun",
		label: "Sawn-off",
		takes: "shotgun",
		pellets: 5,
		pelletDamage: 22,
		fullRange: 7,
		farDamage: 6,
		maxRange: 14,
		spreadDegrees: 9,
		interval: 0.8,
		magazine: 2,
		carried: 4,
		reload: 2,
	},
	// All five at close range take down anyone without a vest.
	shotgun: {
		type: "gun",
		label: "Shotgun",
		takes: "shotgun",
		pellets: 5,
		pelletDamage: 20,
		fullRange: 12,
		farDamage: 8,
		maxRange: 25,
		spreadDegrees: 5,
		interval: 0.9,
		magazine: 2,
		carried: 4,
		reload: 2,
	},
};

export const WEAPONS: Record<WeaponId, Weapon> = { ...MELEE, ...GUNS };

export const MELEE_ORDER: ReadonlyArray<OwnMeleeId> = ["bat", "crowbar", "fists"];

/** What comes after this. Brass knuckles only for somebody who owns a pair. */
export function nextMelee(current: OwnMeleeId, hasKnuckles = false): OwnMeleeId {
	const order = hasKnuckles ? [...MELEE_ORDER, "knuckles" as const] : MELEE_ORDER;
	return order[(order.indexOf(current) + 1) % order.size()];
}

export function isGun(weapon: WeaponId): weapon is GunId {
	return weapon in GUNS;
}
/** Something from the room they are in, as opposed to what they came with. */
export function isImprovised(weapon: WeaponId): weapon is HeldId {
	return isHeld(weapon);
}
/** Share of their speed somebody keeps with this in their hands. */
export function paceWith(weapon: WeaponId): number {
	return isImprovised(weapon) ? HELD[weapon].pace : 1;
}
/** Fights with both fists, with or without brass on them. */
export function isBareHanded(weapon: WeaponId): boolean {
	return weapon === "fists" || weapon === "knuckles";
}
/** Two hands, two shells. */
export function isShotgun(gun: GunId): boolean {
	return GUNS[gun].takes === "shotgun";
}
/** "a round", or "a shell". */
export function roundName(caliber: Caliber): string {
	return caliber === "pistol" ? "round" : "shell";
}

/** Rounded to whole damage once, before armor. `strength` is a percentage. */
export function strikeDamage(weapon: MeleeId, strike: Strike, strength = 100): number {
	return math.floor((MELEE[weapon][strike] * strength) / 100 + 0.5);
}

/** Somebody whose guard is gone, or who was parried, takes this much more from a Boss. */
export const PUNISH = 1.5;
/** What a heavy strike does besides hurting: how far it pushes, and whether it reaches everybody in front. */
export const HEAVY_WAY: Record<MeleeId, { readonly shove: number; readonly sweeps: boolean }> = {
	...heldTable(({ shove, wide }) => ({ shove, sweeps: wide })),
	fists: { shove: 2, sweeps: false },
	bat: { shove: 5, sweeps: true },
	crowbar: { shove: 2.5, sweeps: false },
	knuckles: { shove: 2.5, sweeps: false },
};

/** Damage of one pellet after travelling this far. */
export function pelletDamageAt(gun: GunWeapon, range: number): number {
	if (range <= gun.fullRange) return gun.pelletDamage;
	return range <= gun.maxRange ? gun.farDamage : 0;
}

/** How far away this weapon is worth using. */
export function usefulRange(weapon: Weapon): number {
	return weapon.type === "melee" ? weapon.reach - 0.5 : (weapon.fullRange + weapon.maxRange) / 2;
}

export interface PelletPath {
	/** Degrees round the line of aim, and away from it. */
	readonly turn: number;
	readonly tilt: number;
}

/** The same every time: one straight ahead, and the rest evenly around it. */
export function pelletPaths({
	pellets,
	spreadDegrees,
}: Pick<GunWeapon, "pellets" | "spreadDegrees">): Array<PelletPath> {
	const out: Array<PelletPath> = [{ turn: 0, tilt: 0 }];
	for (let i = 1; i < pellets; i++) out.push({ turn: 45 + (360 * (i - 1)) / (pellets - 1), tilt: spreadDegrees });
	return out;
}
