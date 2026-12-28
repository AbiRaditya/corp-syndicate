/** What a Boss can open while walking about: the way to their district, and the doors on the Strip. */

import { Family, FamilyService } from "server/services/FamilyService";
import { Body, FighterService } from "server/services/FighterService";
import { Chore, HandsService } from "server/services/HandsService";
import { distance } from "shared/carry/carryRules";
import { RemoteName, ScreenName } from "shared/remotes";
import { HOME_GATE } from "shared/world/districtLayout";
import { homeSite, SITES, STRIP_SITE } from "shared/world/sites";
import { STRIP_DOORS } from "shared/world/stripLayout";
import { toWorld } from "shared/world/worldMap";

const REACH = 9;
const TRAVEL_SECONDS = 0.6;

export class DoorService {
	constructor(
		private readonly fighters: FighterService,
		private readonly families: FamilyService,
		private readonly remotes: Map<RemoteName, RemoteEvent>,
		hands: HandsService,
	) {
		hands.offer((body) => this.choreFor(body));
	}

	private choreFor(body: Body): Chore | undefined {
		const family = this.families.get(body.setup.owner);
		if (family === undefined || family.activity !== undefined) return undefined;
		const here = this.fighters.pointOf(body);
		if (body.site === homeSite(family.home)) {
			if (distance(here, toWorld(SITES[body.site], HOME_GATE)) > REACH) return undefined;
			return this.travel(family, "strip", "Go to the Strip");
		}
		if (body.site !== STRIP_SITE) return undefined;
		if (distance(here, STRIP_DOORS.district) <= REACH) return this.travel(family, "home", "Go to your district");
		if (distance(here, STRIP_DOORS.poolHall) <= REACH) return this.screen(family, "family", "Open the back room");
		if (distance(here, STRIP_DOORS.garage) <= REACH) return this.screen(family, "style", "Car, suit and pose");
		return undefined;
	}

	private travel(family: Family, to: Family["where"], label: string): Chore {
		return { key: `go ${to}`, label, seconds: TRAVEL_SECONDS, done: () => this.families.go(family, to) };
	}

	private screen(family: Family, name: ScreenName, label: string): Chore {
		const done = () => this.remotes.get(RemoteName.Screen)!.FireClient(family.player, name);
		return { key: `open ${name}`, label, seconds: 0, done };
	}
}
