/** Every tuning number in one place. All values are starting points for playtests. */

import { WeaponId } from "shared/combat/weapons";
import { heldTable } from "shared/props/held";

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
/** Standing open after a parry or a broken guard, somebody can only shuffle. */
export const EXPOSED_SPEED = 5;
export const GUARD_SPEED = 8;
/** How far a sidestep goes, and how long it takes. */
export const STEP_STUDS = 3;
export const STEP_SECONDS = 0.18;
/** A guard raised this late on a slow connection still counts, because that is what the player saw. */
export const MOST_LAG_SECONDS = 0.2;
/** How fast each weapon sends someone it knocks down, in studs a second. */
export const FALL_SPEEDS: Record<WeaponId, number> = {
	...heldTable(({ fall }) => fall[0]),
	fists: 10,
	knuckles: 12,
	bat: 18,
	crowbar: 16,
	revolver: 14,
	pistol: 12,
	sawnoff: 28,
	shotgun: 24,
};
/** A heavy strike sends them this much faster. */
export const HEAVY_FALL = 1.35;
/** How far that carries them at most, in studs, so whoever comes to help never has to search. */
export const FALL_REACH: Record<WeaponId, number> = {
	...heldTable(({ fall }) => fall[1]),
	fists: 3,
	knuckles: 3.5,
	bat: 5.5,
	crowbar: 5,
	revolver: 4,
	pistol: 3.5,
	sawnoff: 8,
	shotgun: 7,
};
export const MOST_FALL_REACH = 8;
/** The real joints of an R15 body, or the older adapted library to compare it with. */
export const NATIVE_FALLS: boolean = true;
/** Off their feet, and higher the harder they are hit. */
export const FALL_LIFT = 12;
export const FALL_LIFT_SHARE = 0.55;
/** In a raid, a knocked-out Boss gets up at their own start after this long. */
export const BOSS_RETURN_SECONDS = 5;
/** On a job somebody has to help them up. When nobody gets there in this time, they manage alone. */
export const BOSS_ALONE_SECONDS = 25;
/** What a Boss has who was helped up on a job. */
export const HELPED_HEALTH = 50;

// ── Crew ───────────────────────────────────────────────────────────────────
export const CREW_SIGHT = 45;
/** From seeing a threat to doing something about it. */
export const CREW_REACTION_SECONDS = 0.6;
/** From being told something to doing it. */
export const ORDER_SECONDS = 0.5;
/** Without a way through, they try another after this long. */
export const REROUTE_SECONDS = 2;
/** A leader has to be this close for anyone to notice. */
export const LEADER_REACH = 30;
/** Half the angle of the cone a recruit's shots land in, and how much a fresh hit widens it. */
export const CREW_AIM_DEGREES = 4;
export const CREW_FLINCH_DEGREES = 3;
export const CREW_FLINCH_SECONDS = 2;
/** A gun is pointed at you this long before anyone but a player fires it. */
export const AIM_CUE_SECONDS = 0.7;
/** Rivals and recruits draw back this much longer than a player, so you can see it coming. */
export const CREW_WARNING_SECONDS = 0.34;
/** And this much more from where the player is not looking. */
export const UNSEEN_WARNING_SECONDS = 0.35;
/** Crew with melee weapons step this far out of place to reach a rival, and no further. */
export const MELEE_LEASH = 14;
