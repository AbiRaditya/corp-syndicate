/**
 * Every numbered place: the Strip that everyone shares, and four private
 * places for each family. Fights only ever happen on the private ones.
 */

import { Point } from "shared/carry/carryRules";
import { attackAllowed } from "shared/combat/zones";
import { Rect } from "shared/world/districtLayout";
import { FACTORY_PLACEMENTS } from "shared/world/factoryLayout";
import { Placement, privatePlaces, toLocal } from "shared/world/worldMap";

const HOMES = privatePlaces(2400);
const ARENAS = privatePlaces(-2700);
const ROADSIDES = privatePlaces(850);
const STRIP: Placement = { originX: 0, originZ: 0 };

export const SITES: ReadonlyArray<Placement> = [...HOMES, ...FACTORY_PLACEMENTS, ...ARENAS, STRIP, ...ROADSIDES];
/** A job may be as big as this: whole streets, or a train. The next family is far beyond it. */
export const JOB_BOUNDS: Rect = { x0: -200, x1: 200, z0: -420, z1: 200 };
export const STRIP_SITE = HOMES.size() + FACTORY_PLACEMENTS.size() + ARENAS.size();

/** This family's own district, there only while they are visiting it. */
export function homeSite(slot: number): number {
	return slot;
}

export function jobSite(slot: number): number {
	return HOMES.size() + slot;
}

/** Where this family fights over a district, whoever's it is. */
export function arenaSite(slot: number): number {
	return HOMES.size() + FACTORY_PLACEMENTS.size() + slot;
}

/** Where this family stands by its car on a night out, until it is decided where to go next. */
export function roadSite(slot: number): number {
	return STRIP_SITE + 1 + slot;
}

export function isDistrict(site: number): boolean {
	return site < HOMES.size() || (site >= arenaSite(0) && site < STRIP_SITE);
}

function within(rect: Rect, at: Point): boolean {
	return at.x >= rect.x0 && at.x <= rect.x1 && at.z >= rect.z0 && at.z <= rect.z1;
}

/** Job places that are larger or smaller than the old works, while they stand. */
const staked = new Map<number, Rect>();
export function stakeOut(site: number, bounds: Rect | undefined): void {
	if (bounds !== undefined) staked.set(site, bounds);
	else staked.delete(site);
}

/** Whether an attack between two world points is inside the fight and clear of protected ground. */
export function fightAllowed(site: number, from: Point, to: Point): boolean {
	if (site === STRIP_SITE) return false;
	const a = toLocal(SITES[site], from);
	const b = toLocal(SITES[site], to);
	if (isDistrict(site)) return attackAllowed(a, b);
	const ground = staked.get(site) ?? JOB_BOUNDS;
	return within(ground, a) && within(ground, b);
}
