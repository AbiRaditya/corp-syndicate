/** A car on a hook. Everyone's screen swings it round behind the wrecker by itself, so it never stutters. */

import { Spot } from "shared/world/districtLayout";

export const TOWED_TAG = "Towed";
/** The player whose wrecker it hangs on. */
export const TOWED_BY = "TowedBy";

/** From the wrecker's middle to its hook, and from there to the middle of what hangs on it. */
export const HOOK_BACK = 7;
export const TOW_LENGTH = 7.5;
export const SNAP_REACH = 10;
/** Slow enough to hook something up. */
export const SNAP_SPEED = 7;

export function hookOf(at: Spot, ahead: Spot): Spot {
	return { x: at.x - ahead.x * HOOK_BACK, z: at.z - ahead.z * HOOK_BACK };
}

/** The towed car always points at the hook, and comes along on its own string. */
export function follow(tow: Spot, hook: Spot): Spot {
	const [dx, dz] = [tow.x - hook.x, tow.z - hook.z];
	const far = math.sqrt(dx * dx + dz * dz);
	if (far < 0.01) return { x: hook.x, z: hook.z + TOW_LENGTH };
	return { x: hook.x + (dx / far) * TOW_LENGTH, z: hook.z + (dz / far) * TOW_LENGTH };
}
