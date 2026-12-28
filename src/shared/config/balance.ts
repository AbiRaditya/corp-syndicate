/** Every tuning number in one place. All values are starting points for playtests. */

import { WeaponId } from "shared/combat/weapons";

/**
 * Private places on each server, one per family. Roblox lets in fewer players
 * than this, because a family that left may still be raided for a while.
 */
export const FAMILY_SLOTS = 16;

/** Studs per second. */
export const WALK_SPEED = 12;
export const SPRINT_SPEED = 18;
/** Carriers cannot sprint, whatever they press. */
export const CARRY_SPEED = 9;

/** How close, in studs, a carrier must be to act. */
export const PICKUP_REACH = 4;
/** Measured from the middle of the loading spot, which is a few studs behind the van itself. */
export const VAN_REACH = 6;

/** Everything takes a moment, and being hit starts it over. */
export const PICKUP_SECONDS = 1;
export const LOAD_SECONDS = 1;
export const HELP_SECONDS = 2;
export const SHUTTER_SECONDS = 4;
export const MIN_ACTION_SECONDS = 0.5;

// ── Raids ──────────────────────────────────────────────────────────────────
/** The most a raid can take, of cash and of crates. Always rounded down. */
export const RAID_SHARE = 0.3;
export const MOST_CRATES = 3;
/** How much of the cash at risk is shared between staffed tills. The safe holds the rest. */
export const TILL_SHARE = 0.4;
export const RAID_PREPARE_SECONDS = 20;
export const RAID_SECONDS = 180;
/** Nobody can raid a family again this soon after it was raided. */
export const SHIELD_SECONDS = 10 * 60;
/** The same attacker has to wait longer than everyone else. */
export const REPEAT_SECONDS = 30 * 60;
/** How long a raided family may hit back. */
export const REVENGE_SECONDS = 24 * 60 * 60;
/** Raids, both ways, wait until a family holds its whole district. */
export const ALL_AREAS = 5;
/** How long someone who is down in a raid can be carried to safety. */
export const RESCUE_SECONDS = 30;
/** A defender must hold this long, untouched, to put dropped loot back. */
export const RECOVER_SECONDS = 2;

/** A new family has nothing but its people. The first job pays for the first upgrades. */
export const STARTING_CASH = 0;
export const STARTING_CRATES = 0;
/** What the NPC block has lying around: one bag and one crate. */
export const NPC_BAG = 150;

/** Smallest opening on a loot route: the Boss and two followers side by side, one holding a crate. */
export const MIN_ROUTE_WIDTH = 14;
export const MIN_ROUTE_HEIGHT = 12;

// ── Fighting ───────────────────────────────────────────────────────────────
export const MAX_HEALTH = 100;
export const SHOVE_REACH = 4;
export const SHOVE_COOLDOWN = 3;
/** How far a shove moves someone, and how fast. */
export const SHOVE_PUSH_STUDS = 5;
export const SHOVE_SPEED = 38;
export const STAGGER_SECONDS = 0.45;
/** How fast each weapon sends someone it knocks down, in studs a second. */
export const FALL_SPEEDS: Record<WeaponId, number> = { fists: 7, bat: 12, crowbar: 11, pistol: 8, shotgun: 14 };
/** Enough lift to leave their feet. */
export const FALL_LIFT = 4;
/** In a raid, a knocked-out Boss gets up at their own start after this long. */
export const BOSS_RETURN_SECONDS = 5;

// ── Crew ───────────────────────────────────────────────────────────────────
export const CREW_SIGHT = 45;
/** Crew shoot slower and wider than a player, so the Boss still matters. */
export const CREW_ATTACK_SLOWDOWN = 2.5;
export const CREW_AIM_ERROR_DEGREES = 3.5;
export const CREW_REACTION_SECONDS = 0.4;
/** How close to a pointed-at person or item an order has to land. */
export const ORDER_SNAP = 6;
/** Crew with melee weapons step this far out of place to reach a rival, and no further. */
export const MELEE_LEASH = 14;
