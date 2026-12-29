/** What each area of the district is called and gives, and how things leave it. */

import { CHAPTERS, Target } from "shared/campaign/chapters";
import { Rect, Spot } from "shared/world/districtLayout";

export interface AreaInfo {
	readonly title: string;
	readonly goal: string;
	readonly gain: string;
}

function infoOf(title: string, area: Target): AreaInfo {
	const { showdown, gain } = CHAPTERS[area];
	return { title, goal: showdown.text, gain };
}

export const AREA_INFO: Record<Target, AreaInfo> = {
	"garage row": infoOf("Garage Row", "garage row"),
	"market square": infoOf("Market Square", "market square"),
	"freight yard": infoOf("Freight Yard", "freight yard"),
	"viaduct crossing": infoOf("Viaduct Crossing", "viaduct crossing"),
};

export const LAST_STAND_SECONDS = 90;

/** Ways a stolen item can leave, for telling the Boss where it got through. */
const WAYS: ReadonlyArray<readonly [string, Rect]> = [
	["through the garage", { x0: -74, x1: -26, z0: -125, z1: -78 }],
	["up the service lane", { x0: -98, x1: -76, z0: -150, z1: -78 }],
	["down the main road", { x0: -24, x1: 30, z0: -128, z1: -96 }],
];

export function wayOut(at: Spot): string | undefined {
	return WAYS.find(([, area]) => at.x >= area.x0 && at.x <= area.x1 && at.z >= area.z0 && at.z <= area.z1)?.[0];
}
