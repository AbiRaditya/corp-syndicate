/**
 * Hale & Sons at night, for whoever wants all of it. The same yard as for the
 * green sedan, with a back door into the workshop, the family's own people on
 * watch, and what there is to take as far apart as it gets.
 */

import { RaidSite } from "shared/night/places/site";
import { cutThrough, High, Place } from "shared/places/place";
import { ALARMS, DARK, HIDING, RADIO } from "shared/jobs/tow";
import { ALLEY, TOWYARD } from "shared/places/towyard";
import { GuardPlan } from "shared/watch/plan";
import { Rect, Spot } from "shared/world/districtLayout";

// ── Ways in ────────────────────────────────────────────────────────────────
/** From the alley into the workshop, beside the tool bench. Locked. */
export const BACK_DOOR: Rect = { x0: -21, x1: -16.6, z0: ALLEY.z1 - 0.5, z1: ALLEY.z1 + 2.5 };
export const BACK_DOOR_TOP = 9;
export const BY_THE_BACK_DOOR: Spot = { x: -18.8, z: ALLEY.z1 - 2.5 };
/** In Middle Street, for whoever lifts the shutter without the winch. */
export const SHUTTER_OUTSIDE: Spot = { x: -7, z: -120 };

export const HALE_YARD: Place = {
	...TOWYARD,
	name: "Hale and Sons, after hours",
	solids: cutThrough(TOWYARD.solids, "YardNorth", BACK_DOOR, BACK_DOOR_TOP),
};

// ── Who is on watch ────────────────────────────────────────────────────────
export const OLD_HALE = "Old Hale";
export const STRETCH = "Stretch";
const GUARDS: ReadonlyArray<GuardPlan> = [
	{
		name: OLD_HALE,
		weapon: "crowbar",
		jacket: [96, 70, 58],
		skills: { level: 4, trait: "greedy", specialty: "enforcer", garment: "padded" },
		round: [
			{ x: -66, z: -41, stays: 6, looksAt: { x: -66, z: -33 } },
			{ x: -52, z: -54, stays: 9, looksAt: { x: -36, z: -40 } },
		],
		mutters: [
			"Four hundred in the box. Four hundred and ten, if I shake the sofa.",
			"Hale and Sons. I should get some sons.",
			"Trouble, and I'm gone. Me and the box.",
		],
	},
	{
		name: "Knuckles",
		weapon: "knuckles",
		jacket: [70, 74, 84],
		skills: { level: 4, trait: "hothead", specialty: "enforcer", garment: "vest" },
		round: [
			{ x: -36, z: -60, stays: 4, looksAt: { x: -60, z: -58 } },
			{ x: -44, z: -100, stays: 3, looksAt: { x: -32, z: -100 } },
			{ x: -57, z: -120, stays: 5, looksAt: { x: -30, z: -120 } },
			{ x: -44, z: -100, stays: 1 },
		],
		mutters: [
			"I asked for a raise. I got a broom.",
			"One of those wrecks has money in the trunk. He won't say which one. It'd hurt me, he says.",
			"Come on, somebody. Anybody. It's been weeks.",
		],
	},
	{
		name: STRETCH,
		weapon: "crowbar",
		jacket: [92, 104, 84],
		skills: { level: 3, trait: "chatterbox", specialty: "lookout", garment: "padded" },
		round: [
			{ x: -32, z: -120, stays: 6, looksAt: { x: -60, z: -120 } },
			{ x: -26, z: -134, stays: 5, looksAt: { x: -36, z: -140 } },
		],
		mutters: [
			"All the fines, in one drawer. And the drawer sticks.",
			"My sister says I should get out more. This is out.",
			"That back door. Locked, and nobody knows who has the key. Comforting.",
		],
	},
	{
		name: "Aunt Pearl",
		weapon: "bat",
		jacket: [128, 62, 84],
		skills: { level: 4, trait: "loner", specialty: "lookout", garment: "padded", gun: "revolver", rounds: 2 },
		round: [
			{ x: -77, z: -62, stays: 4, looksAt: { x: -100, z: -60 } },
			{ x: -105, z: -62, stays: 3, looksAt: { x: -120, z: -40 } },
			{ x: -105, z: -104, stays: 4, looksAt: { x: -124, z: -120 } },
			{ x: -76, z: -119, stays: 3, looksAt: { x: -60, z: -120 } },
		],
		mutters: [
			"I wrote him a ticket once. His own brother. He framed it.",
			"Radios in the corner, parts by the press. And who carries it all? Exactly.",
			"Good girl, Duchess. Good girl. She'd bite a bishop.",
		],
	},
];

/** Who comes in the truck, two at a time. */
export const HELPERS: ReadonlyArray<Pick<GuardPlan, "name" | "weapon" | "jacket" | "skills">> = [
	{ name: "Lefty", weapon: "bat", skills: { level: 2, trait: "steady", specialty: "driver" } },
	{ name: "Cousin Hale", weapon: "fists", skills: { level: 2, trait: "cautious", specialty: "enforcer" } },
	{ name: "Junior", weapon: "crowbar", skills: { level: 2, trait: "quick", specialty: "driver" } },
	{ name: "The other Cousin", weapon: "bat", skills: { level: 2, trait: "steady", specialty: "enforcer" } },
];

// ── What there is to take ──────────────────────────────────────────────────
/** In the trunk of one of the three cars. The prize's own id. */
export const IN_A_TRUNK = "trunk";
export const CASH_BOX = "box";
/** And what lies in the other two. */
export const NOT_THIS_ONE: ReadonlyArray<string> = [
	"A spare tire, and under it another spare tire.",
	"Forty umbrellas. Somebody left in a hurry, on a dry day.",
	"Hale's lunch. From some time ago.",
];

const LIES: Readonly<Record<string, High>> = {
	[CASH_BOX]: { x: -79.5, z: -37 },
	drawer: { x: -33, z: -135 },
	parts: { x: -19, z: -62 },
	radios: { x: -121.5, z: -122 },
};

// ── When it gets loud ──────────────────────────────────────────────────────
/** From wherever he is he runs for the box, out of the office, and round to the truck. */
export const HALE_RUNS: ReadonlyArray<Spot> = [
	{ x: -79, z: -41 },
	{ x: -56, z: -43 },
	{ x: -41, z: -62 },
	{ x: -44.5, z: -84 },
];
/** He has to find the right key first. */
export const HALE_STARTS_IN = 6;
export const HIS_TRUCK_LEAVES: ReadonlyArray<Spot> = [
	{ x: -50, z: -84 },
	{ x: -46, z: -68 },
	{ x: -41, z: -54 },
	{ x: -41, z: -26 },
	{ x: -30, z: -23 },
	{ x: 70, z: -20 },
];
/** In along South Street and through the gate. */
export const HELP_COMES: ReadonlyArray<Spot> = [
	{ x: -142, z: -25 },
	{ x: -52, z: -25 },
	{ x: -42, z: -30 },
	{ x: -41, z: -50 },
];
/** With the gateway blocked they stop outside, and come through the little door. */
export const HELP_STOPS: ReadonlyArray<Spot> = [
	{ x: -142, z: -25 },
	{ x: -48, z: -25 },
];
/** Where the crane lets go of a wreck. */
export const GATEWAY: Spot = { x: -41, z: -38 };
/** Where that wreck lies until then. */
export const WRECK_LIES: Spot = { x: -65, z: -106 };

export const HALE: RaidSite = {
	place: HALE_YARD,
	start: { x: -74, z: -16 },
	facing: { x: 0, z: -1 },
	car: { at: { x: -91, z: -15.5 }, ahead: { x: -1, z: 0 }, trunk: { x: -82, z: -15.5 } },
	secondCar: { at: { x: -36, z: -150 }, ahead: { x: -1, z: 0 }, trunk: { x: -27, z: -150 } },
	brief: "Cash box in the office, fines in the workshop. And one of his cars has more in the trunk than a spare tire.",
	unseen: { x: -36, z: -124 },
	farEnd: { x: -120, z: -138 },
	lies: LIES,
	guards: GUARDS,
	notTheFirstTime: ["Aunt Pearl", "Knuckles"],
	bribed: STRETCH,
	alarms: ALARMS,
	dark: DARK,
	hiding: HIDING,
	gadgets: [RADIO],
};
