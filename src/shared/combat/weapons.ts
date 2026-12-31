/**
 * What people fight with, with the GDD's numbers. A weapon is the same for a
 * Boss, a recruit and a guard. Fists, bat and crowbar are free for everyone.
 */

export type MeleeId = "fists" | "bat" | "crowbar";
export type GunId = "pistol" | "shotgun";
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

export const MELEE: Record<MeleeId, MeleeWeapon> = {
	fists: { type: "melee", label: "Fists", light: 15, heavy: 28, reach: 4, windup: 0.14, interval: 0.35 },
	bat: { type: "melee", label: "Bat", light: 20, heavy: 35, reach: 7, windup: 0.22, interval: 0.55 },
	crowbar: { type: "melee", label: "Crowbar", light: 25, heavy: 42, reach: 5, windup: 0.3, interval: 0.75 },
};

export const GUNS: Record<GunId, GunWeapon> = {
	pistol: {
		type: "gun",
		label: "Pistol",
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
	shotgun: {
		type: "gun",
		label: "Shotgun",
		pellets: 5,
		pelletDamage: 18,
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

export const MELEE_ORDER: ReadonlyArray<MeleeId> = ["bat", "crowbar", "fists"];

export function nextMelee(current: MeleeId): MeleeId {
	return MELEE_ORDER[(MELEE_ORDER.indexOf(current) + 1) % MELEE_ORDER.size()];
}

export function isGun(weapon: WeaponId): weapon is GunId {
	return weapon === "pistol" || weapon === "shotgun";
}

/** Rounded to whole damage once, before armor. `strength` is a percentage. */
export function strikeDamage(weapon: MeleeId, strike: Strike, strength = 100): number {
	return math.floor((MELEE[weapon][strike] * strength) / 100 + 0.5);
}

/** Somebody whose guard is gone, or who was parried, takes this much more from a Boss. */
export const PUNISH = 1.5;
/** What a heavy strike does besides hurting: how far it pushes, and whether it reaches everybody in front. */
export const HEAVY_WAY: Record<MeleeId, { readonly shove: number; readonly sweeps: boolean }> = {
	fists: { shove: 2, sweeps: false },
	bat: { shove: 5, sweeps: true },
	crowbar: { shove: 2.5, sweeps: false },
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
