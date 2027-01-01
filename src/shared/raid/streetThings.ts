/**
 * What a raid can use in a family's street and yard. The same on every block,
 * whatever somebody has built there, and as near for those who come as for
 * those who wait for them.
 */

import { crateSpots, postOf, targetsOf } from "shared/defense/layout";
import { DefensePlan } from "shared/defense/plan";
import { Placed } from "shared/props/kinds";
import { ATTACK_START, HOME_RESCUE, LANE_START, Spot, VAN_DROP } from "shared/world/districtLayout";

/** As the two cars that are parked there. */
const RED = [150, 40, 46] as const;

export const STREET_THINGS: ReadonlyArray<Placed> = [
	// The road, from the van to the hall.
	{ id: "hydrant", x: 22.05, z: -70.65, there: true },
	{ id: "lid", x: 25.2, z: -96.4 },
	{ id: "newspaper", x: 25.6, z: -88.5, turn: 15 },
	{ id: "door", x: -12.55, y: 1.3, z: -42.6, turn: -90, paint: RED },
	{ id: "toolbox", x: -23, z: -56.5, turn: 20 },
	{ id: "bucket", x: 25.3, z: -92.4 },
	{ id: "chair", x: 25.4, z: -119, turn: 250 },
	{ id: "door", x: -16.55, y: 1.3, z: -110.6, turn: -90, paint: RED },
	{ id: "barrel", x: 25, z: -126 },
	{ id: "barrel", x: -18, z: -131 },

	// Round the garage.
	{ id: "lid", x: -93.8, z: -86 },
	{ id: "wrench", x: -64.5, z: -71.5, turn: 80 },
	{ id: "crate", x: -88, z: -126, turn: 12 },
	{ id: "bucket", x: -64, z: -130 },
	{ id: "toolbox", x: -37.5, z: -130, turn: 110 },

	// The yard, one half like the other.
	{ id: "crate", x: -56, z: -170, turn: 8 },
	{ id: "crate", x: 56, z: -170, turn: -8 },
	{ id: "barrel", x: -14, z: -184.5 },
	{ id: "barrel", x: 14, z: -184.5 },
	{ id: "stack", x: -43, z: -186.8 },
	{ id: "stack", x: 43, z: -186.8 },
	{ id: "wrench", x: -16, z: -175, turn: 30 },
	{ id: "wrench", x: 16, z: -175, turn: -30 },
];

/** Somebody has to be able to get there, whatever was pushed over. */
export function streetClear(plan: DefensePlan): ReadonlyArray<Spot> {
	return [
		...targetsOf(plan),
		...crateSpots(plan),
		postOf(plan, "warehouse"),
		VAN_DROP,
		ATTACK_START,
		LANE_START,
		HOME_RESCUE,
	];
}
