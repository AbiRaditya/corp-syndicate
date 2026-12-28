/** How each area of the district is won, in the district's own coordinates. */

import { WeaponId } from "shared/combat/weapons";
import { Area } from "shared/family/familyTypes";
import { ATTACK_START, Block, HOME, LANE_START, Rect, Spot } from "shared/world/districtLayout";

export type Target = Exclude<Area, "pool hall">;

export interface Sentry {
	readonly name: string;
	readonly weapon: WeaponId;
	readonly at: Spot;
	/** The other end of their walk, for the one who patrols. */
	readonly to?: Spot;
}

export interface AreaInfo {
	readonly title: string;
	readonly goal: string;
	readonly gain: string;
	/** What to say while it is being fought for, step by step. */
	readonly steps: ReadonlyArray<string>;
	readonly start: Spot;
	readonly sentries: ReadonlyArray<Sentry>;
}

export const AREA_INFO: Record<Target, AreaInfo> = {
	"garage row": {
		title: "Garage Row",
		goal: "Get the keys from the foreman's booth and open the garage",
		gain: "The garage and two road barriers",
		steps: ["Get the keys from the booth by the garage", "Open the garage shutter"],
		start: ATTACK_START,
		sentries: [
			{ name: "Foreman", weapon: "crowbar", at: { x: -50, z: -70 } },
			{ name: "Mechanic", weapon: "pistol", at: { x: -84, z: -84 } },
		],
	},
	"market square": {
		title: "Market Square",
		goal: "Open the service gate and see the clinic's van through",
		gain: "The clinic and the boxing gym",
		steps: ["Open the gate at the end of the service lane", "Stay with the van until it reaches the clinic"],
		start: LANE_START,
		sentries: [
			{ name: "Lookout", weapon: "pistol", at: { x: -60, z: -138 } },
			{ name: "Bruiser", weapon: "bat", at: { x: -20, z: -186 } },
			{ name: "Runner", weapon: "shotgun", at: { x: -87, z: -96 }, to: { x: -87, z: -134 } },
		],
	},
	"freight yard": {
		title: "Freight Yard",
		goal: "Bring two marked cases from the loading docks to the truck",
		gain: "The warehouse and the freight fence",
		steps: ["Bring both cases to the truck", "One more case"],
		start: ATTACK_START,
		sentries: [
			{ name: "Docker", weapon: "shotgun", at: { x: -27, z: -200 } },
			{ name: "Checker", weapon: "pistol", at: { x: 27, z: -200 } },
			{ name: "Watchman", weapon: "bat", at: { x: -40, z: -160 }, to: { x: 40, z: -160 } },
		],
	},
	"viaduct crossing": {
		title: "Viaduct Crossing",
		goal: "Keep the ledger in your safe while the last local crew attacks",
		gain: "The observation post, and raids in both directions",
		steps: ["Stop them from taking the ledger"],
		start: HOME,
		sentries: [
			{ name: "Marco", weapon: "pistol", at: ATTACK_START },
			{ name: "Tully", weapon: "bat", at: { x: ATTACK_START.x - 5, z: ATTACK_START.z } },
			{ name: "Voss", weapon: "shotgun", at: LANE_START },
			{ name: "Big Ed", weapon: "crowbar", at: { x: LANE_START.x + 5, z: LANE_START.z } },
		],
	},
};

/** The foreman's booth, with its door towards the garage. */
export const BOOTH: Block = { name: "Booth", look: "metal", x0: -36, x1: -30, y0: 0, y1: 8, z0: -58, z1: -52 };
export const KEYS_SPOT: Spot = { x: -38, z: -57 };
export const GARAGE_LOCK: Spot = { x: -50, z: -73 };

/** Shut across the way from the yard into the service lane. It opens from the lane's side. */
export const SERVICE_GATE: Block = {
	name: "ServiceGate",
	look: "metal",
	x0: -50,
	x1: -26,
	y0: 0,
	y1: 10,
	z0: -151.5,
	z1: -150.5,
};
export const GATE_LOCK: Spot = { x: -38, z: -147.5 };
/** The clinic's van: from the yard, through the gate, round the garage and up to the clinic. */
export const CONVOY: ReadonlyArray<Spot> = [
	{ x: -38, z: -170 },
	{ x: -38, z: -138 },
	{ x: -87, z: -138 },
	{ x: -87, z: -62 },
	{ x: -50, z: -60 },
];
export const CONVOY_SPEED = 9;
/** Someone has to be this close, and no rival closer than CONVOY_FEAR. */
export const CONVOY_COMPANY = 24;
export const CONVOY_FEAR = 14;

export const CASE_SPOTS: ReadonlyArray<Spot> = [
	{ x: -35, z: -205 },
	{ x: 35, z: -205 },
];
export const LEDGER_SPOT: Spot = { x: 54, z: -107 };

export const LAST_STAND_SECONDS = 90;
/** The second pair comes through the service lane this long after the first. */
export const SECOND_WAVE_AT = 45;

/** Where the convoy is after travelling this far, and which way it faces. */
export function convoyAt(travelled: number): { readonly at: Spot; readonly ahead: Spot; readonly arrived: boolean } {
	let left = travelled;
	let ahead: Spot = { x: 0, z: 1 };
	for (let i = 1; i < CONVOY.size(); i++) {
		const [from, to] = [CONVOY[i - 1], CONVOY[i]];
		const length = math.sqrt((to.x - from.x) ** 2 + (to.z - from.z) ** 2);
		ahead = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
		if (left < length)
			return { at: { x: from.x + ahead.x * left, z: from.z + ahead.z * left }, ahead, arrived: false };
		left -= length;
	}
	return { at: CONVOY[CONVOY.size() - 1], ahead, arrived: true };
}

/** Ways a stolen item can leave, for telling the Boss where it got through. */
const WAYS: ReadonlyArray<readonly [string, Rect]> = [
	["through the garage", { x0: -74, x1: -26, z0: -125, z1: -78 }],
	["up the service lane", { x0: -98, x1: -76, z0: -150, z1: -78 }],
	["down the main road", { x0: -24, x1: 30, z0: -128, z1: -96 }],
];

export function wayOut(at: Spot): string | undefined {
	return WAYS.find(([, area]) => at.x >= area.x0 && at.x <= area.x1 && at.z >= area.z0 && at.z <= area.z1)?.[0];
}
