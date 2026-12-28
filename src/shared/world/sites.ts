/**
 * Every numbered place: the six home blocks, then a factory and a private copy
 * of a district for each family. All fights happen on the last two.
 */

import { Point } from "shared/carry/carryRules";
import { attackAllowed } from "shared/combat/zones";
import { Rect } from "shared/world/districtLayout";
import { FACTORY_BOUNDS, FACTORY_PLACEMENTS } from "shared/world/factoryLayout";
import { Placement, PLACEMENTS, toLocal } from "shared/world/worldMap";

const ARENA_SPACING = 750;
const ARENA_ROW_Z = -2400;
const ARENA_PLACEMENTS: ReadonlyArray<Placement> = PLACEMENTS.map((_, i) => ({
	originX: (i - (PLACEMENTS.size() - 1) / 2) * ARENA_SPACING,
	originZ: ARENA_ROW_Z,
	turned: false,
}));

export const SITES: ReadonlyArray<Placement> = [...PLACEMENTS, ...FACTORY_PLACEMENTS, ...ARENA_PLACEMENTS];

export function jobSite(home: number): number {
	return PLACEMENTS.size() + home;
}

/** Where this family fights over a district, whoever's it is. */
export function arenaSite(home: number): number {
	return PLACEMENTS.size() + FACTORY_PLACEMENTS.size() + home;
}

export function isDistrict(site: number): boolean {
	return site < PLACEMENTS.size() || site >= arenaSite(0);
}

function within(rect: Rect, at: Point): boolean {
	return at.x >= rect.x0 && at.x <= rect.x1 && at.z >= rect.z0 && at.z <= rect.z1;
}

/** Whether an attack between two world points is inside the fight and clear of protected ground. */
export function fightAllowed(site: number, from: Point, to: Point): boolean {
	const a = toLocal(SITES[site], from);
	const b = toLocal(SITES[site], to);
	return isDistrict(site) ? attackAllowed(a, b) : within(FACTORY_BOUNDS, a) && within(FACTORY_BOUNDS, b);
}
