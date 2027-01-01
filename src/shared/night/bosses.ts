/** What a card says about the two bosses: what they look like, and how many stand around them. */

import { strangerFrom } from "shared/family/people/stranger";
import { Person } from "shared/family/wardrobe/finished";
import { isFirstRaid, RivalRecords } from "shared/night/night";
import { HALE } from "shared/night/places/hale";
import { CROWN_PLACE } from "shared/night/places/nico";
import { RaidSite } from "shared/night/places/site";
import { RivalId, RIVALS } from "shared/night/rivals";

const SITES: Record<RivalId, RaidSite> = { hale: HALE, nico: CROWN_PLACE };

/** How many are on watch. Some of them have the night off while a family has never raided anybody. */
export function guardsOf(rival: RivalId, records: RivalRecords): number {
	return RIVALS[rival].guards - (isFirstRaid(records) ? SITES[rival].notTheFirstTime.size() : 0);
}

export function bossOf(rival: RivalId): Person & { readonly jacket?: Color3 } {
	const { boss } = RIVALS[rival];
	const jacket = SITES[rival].guards.find((each) => each.name === boss)?.jacket;
	return { ...strangerFrom(boss), jacket: jacket !== undefined ? Color3.fromRGB(...jacket) : undefined };
}
