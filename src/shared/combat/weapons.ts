/**
 * The five launch weapons from GDD v0.9. Everyone has all of them for free,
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
	/** Full damage up to here, then falling to farShare at maxRange. */
	readonly fullRange: number;
	readonly maxRange: number;
	readonly farShare: number;
	readonly spreadDegrees: number;
	readonly interval: number;
	readonly magazine: number;
	readonly reload: number;
}

export type Weapon = MeleeWeapon | GunWeapon;

export const WEAPONS: Record<WeaponId, Weapon> = {
	fists: { type: "melee", label: "Fists", damage: 15, reach: 5.5, windup: 0.12, interval: 0.45 },
	bat: { type: "melee", label: "Bat", damage: 20, reach: 8, windup: 0.35, interval: 0.9 },
	crowbar: { type: "melee", label: "Crowbar", damage: 25, reach: 6.5, windup: 0.45, interval: 1.2 },
	pistol: {
		type: "gun",
		label: "Pistol",
		pellets: 1,
		pelletDamage: 20,
		fullRange: 90,
		maxRange: 160,
		farShare: 0.5,
		spreadDegrees: 0.6,
		interval: 0.4,
		magazine: 8,
		reload: 1.5,
	},
	shotgun: {
		type: "gun",
		label: "Shotgun",
		pellets: 8,
		pelletDamage: 5,
		fullRange: 18,
		maxRange: 70,
		farShare: 0.15,
		spreadDegrees: 5,
		interval: 0.8,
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
	if (range > gun.maxRange) return 0;
	if (range <= gun.fullRange) return gun.pelletDamage;
	const faded = (range - gun.fullRange) / (gun.maxRange - gun.fullRange);
	return gun.pelletDamage * (1 - faded * (1 - gun.farShare));
}

/** How far away this weapon is worth using. */
export function usefulRange(weapon: Weapon): number {
	return weapon.type === "melee" ? weapon.reach - 0.5 : (weapon.fullRange + weapon.maxRange) / 2;
}
