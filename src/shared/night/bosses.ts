/** What the two bosses look like, the same on their card as at home in their yard. */

import { strangerFrom } from "shared/family/people/stranger";
import { Person } from "shared/family/wardrobe/finished";
import { HALE } from "shared/night/places/hale";
import { CROWN_PLACE } from "shared/night/places/nico";
import { RaidSite } from "shared/night/places/site";
import { RivalId, RIVALS } from "shared/night/rivals";

const SITES: Record<RivalId, RaidSite> = { hale: HALE, nico: CROWN_PLACE };

export function bossOf(rival: RivalId): Person & { readonly jacket?: Color3 } {
	const { boss } = RIVALS[rival];
	const jacket = SITES[rival].guards.find((each) => each.name === boss)?.jacket;
	return { ...strangerFrom(boss), jacket: jacket !== undefined ? Color3.fromRGB(...jacket) : undefined };
}
