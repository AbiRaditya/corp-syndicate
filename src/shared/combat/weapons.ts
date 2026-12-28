/**
 * The five launch weapons from the GDD. Everyone has all of them for free,
 * and no rank, wealth or purchase changes these numbers.
 */

export type WeaponId = "fists" | "bat" | "crowbar" | "pistol" | "shotgun";

export interface MeleeWeapon {
	readonly type: "melee";
	readonly label: string;
	readonly damage: number;
	readonly reach: number;
	/** Seconds between starting the swing and it landing: time to sidestep. */
	readonly windup: number;
	/** Seconds from one swing to the next. */
	readonly interval: number;
}

export interface GunWeapon {
	readonly type: "gun";
	readonly label: string;
	readonly pellets: number;
	readonly pelletDamage: number;
	/** Full damage up to here, farDamage up to maxRange, and nothing beyond. */
	readonly fullRange: number;
	readonly farDamage: number;
	readonly maxRange: number;
	readonly spreadDegrees: number;
	readonly interval: number;
	readonly magazine: number;
	readonly reload: number;
}

export type Weapon = MeleeWeapon | GunWeapon;

export const WEAPONS: Record<WeaponId, Weapon> = {
	fists: { type: "melee", label: "Fists", damage: 15, reach: 4, windup: 0.12, interval: 0.45 },
	bat: { type: "melee", label: "Bat", damage: 20, reach: 7, windup: 0.3, interval: 0.75 },
	crowbar: { type: "melee", label: "Crowbar", damage: 25, reach: 5, windup: 0.4, interval: 1 },
	pistol: {
		type: "gun",
		label: "Pistol",
		pellets: 1,
		pelletDamage: 20,
		fullRange: 60,
		farDamage: 10,
		maxRange: 90,
		spreadDegrees: 0.6,
		interval: 0.35,
		magazine: 8,
		reload: 1.5,
	},
	shotgun: {
		type: "gun",
		label: "Shotgun",
		pellets: 5,
		pelletDamage: 8,
		fullRange: 12,
		farDamage: 4,
		maxRange: 30,
		spreadDegrees: 5,
		interval: 0.9,
		magazine: 2,
		reload: 2,
	},
};

export const WEAPON_ORDER: ReadonlyArray<WeaponId> = ["pistol", "shotgun", "bat", "crowbar", "fists"];

export function nextWeapon(current: WeaponId): WeaponId {
	return WEAPON_ORDER[(WEAPON_ORDER.indexOf(current) + 1) % WEAPON_ORDER.size()];
}

/** Damage of one pellet after travelling this far. */
export function pelletDamageAt(gun: GunWeapon, range: number): number {
	if (range <= gun.fullRange) return gun.pelletDamage;
	return range <= gun.maxRange ? gun.farDamage : 0;
}

/** How far away this weapon is worth using. */
export function usefulRange(weapon: Weapon): number {
	return weapon.type === "melee" ? weapon.reach - 0.5 : (weapon.fullRange + weapon.maxRange) / 2;
}
