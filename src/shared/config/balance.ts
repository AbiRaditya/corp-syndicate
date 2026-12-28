/** Every tuning number in one place. All values are starting points for playtests. */

export const FAMILIES_PER_SERVER = 6;

/** Studs per second. */
export const WALK_SPEED = 14;
export const SPRINT_SPEED = 22;
/** Carriers cannot sprint, whatever they press. */
export const CARRY_SPEED = 11;

/** How close, in studs, a carrier must be to act. */
export const PICKUP_REACH = 7;
export const VAN_REACH = 10;

/** Practice only: pause before everyone recovers and the loot returns. */
export const ROUND_RESET_SECONDS = 8;

/** Smallest opening on a loot route: the Boss and two followers side by side, one holding a crate. */
export const MIN_ROUTE_WIDTH = 14;
export const MIN_ROUTE_HEIGHT = 12;

// ── Fighting ───────────────────────────────────────────────────────────────
export const MAX_HEALTH = 100;
export const SHOVE_REACH = 6;
export const SHOVE_COOLDOWN = 3;
/** A shove moves someone about 7 studs: this fast, for this long. */
export const SHOVE_PUSH = 40;
export const SHOVE_PUSH_SECONDS = 0.18;
export const STAGGER_SECONDS = 0.45;
/** A knocked-out Boss gets up at their own start after this long. */
export const BOSS_RETURN_SECONDS = 5;

// ── Crew ───────────────────────────────────────────────────────────────────
export const CREW_SIGHT = 90;
/** Crew shoot slower and wider than a player, so the Boss still matters. */
export const CREW_ATTACK_SLOWDOWN = 2.5;
export const CREW_AIM_ERROR_DEGREES = 3.5;
export const CREW_REACTION_SECONDS = 0.4;
/** How close to a pointed-at person or item an order has to land. */
export const ORDER_SNAP = 6;
/** Crew with melee weapons step this far out of place to reach a rival, and no further. */
export const MELEE_LEASH = 14;
