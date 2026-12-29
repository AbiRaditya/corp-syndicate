/** Which fight ends which chapter. */

import { FreightShowdown } from "server/campaign/freight/showdown";
import { GarageShowdown } from "server/campaign/garage/showdown";
import { MarketShowdown } from "server/campaign/market/showdown";
import { Showdown } from "server/campaign/showdown";
import { LastStandShowdown } from "server/campaign/viaduct/showdown";
import { Scene } from "server/jobs/scene";
import { Target } from "shared/campaign/chapters";
import { DefenseSheet } from "shared/defense/sheet";

const FIGHTS: Record<Target, new (scene: Scene, tactic: string, sheet: DefenseSheet) => Showdown> = {
	"garage row": GarageShowdown,
	"market square": MarketShowdown,
	"freight yard": FreightShowdown,
	"viaduct crossing": LastStandShowdown,
};

export function makeShowdown(area: Target, scene: Scene, tactic: string, sheet: DefenseSheet): Showdown {
	return new FIGHTS[area](scene, tactic, sheet);
}
