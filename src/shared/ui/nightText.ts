/** What the screens of a night say, worked out from the night itself. */

import { MAX_HEALTH } from "shared/config/balance";
import { dollars } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { afterCaught, Night } from "shared/night/night";
import { RIVAL_IDS, RIVALS } from "shared/night/rivals";
import { STOPS } from "shared/night/stops";
import { Goods } from "shared/raid/raidRules";
import { Landmark } from "shared/ui/city";

/** Once a family has been out for a night, the old chapters and raids are out of their way. */
export function hasBeenOut({ night, rivals }: Pick<FamilyState, "night" | "rivals">): boolean {
	return night !== undefined || RIVAL_IDS.some((id) => rivals[id] !== undefined);
}

/** "$640 and 3 crates", or whatever part of it there is. */
export function goodsText({ cash, crates }: Goods, nothing = "nothing yet"): string {
	const parts = new Array<string>();
	if (cash > 0) parts.push(dollars(cash));
	if (crates > 0) parts.push(crates === 1 ? "1 crate" : `${crates} crates`);
	return parts.size() > 0 ? parts.join(" and ") : nothing;
}

/** What would be gone from the car if they were caught now. */
export function atRisk(car: Goods): Goods {
	const kept = afterCaught(car);
	return { cash: car.cash - kept.cash, crates: car.crates - kept.crates };
}

/** What is at stake from here on, people included. Only in a family's very first stop is nobody ever left behind. */
export function stakesText({ car, done }: Night, opened: boolean): string | undefined {
	const goods = atRisk(car);
	const people = opened || done.size() > 0;
	const parts = new Array<string>();
	if (goods.cash > 0) parts.push(dollars(goods.cash));
	if (goods.crates > 0) parts.push(goods.crates === 1 ? "1 crate" : `${goods.crates} crates`);
	if (people) parts.push("whoever is down");
	if (parts.size() === 0) return undefined;
	const last = parts.pop()!;
	return `Caught: lose ${parts.size() > 0 ? `${parts.join(", ")} and ${last}` : last}`;
}

/** "out" is safe in the car and no use before morning. "lost" was left behind. */
export type Shape = "fine" | "hurt" | "out" | "lost";
/** With less than this they say so. */
const HURT_UNDER = 0.7;

export interface Standing {
	/** 0 is the Boss. */
	readonly id: number;
	readonly shape: Shape;
	/** 0 to 1. */
	readonly health: number;
}

/** The Boss and everybody who set out with them, in the same order all night. */
export function standings({ conditions, lineup, lost, out }: Night): ReadonlyArray<Standing> {
	return [0, ...lineup.crew].map((id) => {
		const health = math.clamp((conditions[tostring(id)]?.health ?? MAX_HEALTH) / MAX_HEALTH, 0, 1);
		const shape = lost.includes(id) ? "lost" : out.includes(id) ? "out" : health < HURT_UNDER ? "hurt" : "fine";
		return { id, shape, health };
	});
}

/** From home past everything done tonight, and `onTo` the next place if there is one. */
export function wayOf({ done }: Night, onTo?: Landmark): ReadonlyArray<Landmark> {
	const way: Array<Landmark> = ["pool hall", ...done.map((each) => STOPS[each.stop].place)];
	if (onTo !== undefined) way.push(onTo);
	return way;
}

/** Where they are off to, while they are on the road. */
export function heading(night: Night): { readonly title: string; readonly place: Landmark; readonly text: string } {
	if (night.phase === "stop" && night.now !== undefined) return STOPS[night.now.stop];
	return RIVALS[night.rival];
}
