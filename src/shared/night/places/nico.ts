/**
 * The Crown Garage when Nico is at home. Two floors: the till, the tires and
 * the tools below, his case and the trunk of the car on the lift above. The
 * staff door is locked and the lift shaft has a shutter, so without help it is
 * the ramp for everybody.
 */

import { RaidSite } from "shared/night/places/site";
import { Plan, Place } from "shared/places/place";
import { ALARMS, CAR_HORN, CROWN, DARK, HIDING, NICO_RUNS } from "shared/jobs/cross";
import { DECK, GARAGE, LIFT, SEEN_THROUGH } from "shared/places/garage";
import { GuardPlan, WorkClothes } from "shared/watch/plan";
import { Rect, Spot } from "shared/world/districtLayout";

// ── Ways in ────────────────────────────────────────────────────────────────
/** To the back stairs. Locked. */
export const STAFF_DOOR: Rect = { x0: 68, x1: 74, z0: -30, z1: -28 };
export const STAFF_DOOR_TOP = 9;
export const BY_THE_STAFF_DOOR: Spot = { x: 71, z: -24.5 };
/** A cage round the lift on the ground floor. Its front is a shutter that nobody has a key for. */
const CAGE_TOP = DECK - 1;
export const SHAFT: Rect = { x0: LIFT.x0, x1: LIFT.x1, z0: -95.8, z1: -95 };
export const SHAFT_TOP = CAGE_TOP;
export const BY_THE_SHAFT: Spot = { x: 0, z: -91 };
const cage = new Plan();
cage.box("ShaftCage", "metal", [-13, -12.4], [-112, -95.8], [0, CAGE_TOP]);
cage.box("ShaftCage", "metal", [12.4, 13], [-112, -95.8], [0, CAGE_TOP]);
cage.box("ShaftCage", "metal", [-12.4, 12.4], [-113, -112.4], [0, CAGE_TOP]);

export const NICOS_GARAGE: Place = {
	...GARAGE,
	name: "The Crown, after hours",
	solids: [...GARAGE.solids, ...cage.solids],
};
/** The cage is new, and has no finished model over it. */
export const NICO_SEEN_THROUGH = SEEN_THROUGH;

// ── Who is on watch ────────────────────────────────────────────────────────
export const NICO = "Nico";
export const POPS = "Pops";
export const RUBY = "Ruby the valet";
const GUARDS: ReadonlyArray<GuardPlan> = [
	{
		name: NICO,
		weapon: "knuckles",
		jacket: [46, 92, 96],
		skills: { level: 4, trait: "showoff", specialty: "enforcer", garment: "padded" },
		round: [
			{ x: -12, y: DECK, z: -52, stays: 9, looksAt: { x: 6, z: -52 } },
			{ x: -4, y: DECK, z: -62, stays: 4, looksAt: { x: 0, z: -90 } },
		],
		mutters: [
			"Under the crown, in the light, with a case. That's how they paint a man.",
			"If it goes wrong I go down the ramp, and the case goes with me.",
			"Six hundred and fifty. I count it when I'm sad.",
		],
	},
	{
		name: "Vince",
		weapon: "bat",
		jacket: [58, 54, 70],
		skills: { level: 3, trait: "loyal", specialty: "enforcer", garment: "padded" },
		round: [
			{ x: 22, y: DECK, z: -72, stays: 5, looksAt: { x: 20, z: -50 } },
			{ x: -30, y: DECK, z: -76, stays: 3, looksAt: { x: -54, z: -60 } },
			{ x: -30, y: DECK, z: -114, stays: 4, looksAt: { x: 0, z: -130 } },
			{ x: -30, y: DECK, z: -76, stays: 1 },
		],
		mutters: [
			"There's money in that car on the lift. I didn't say that.",
			"He drops things down the well. Says it's faster. It's louder.",
			"Mind the crown's plug. Somebody trips over it and I can't see my feet.",
		],
	},
	{
		name: "Nico's nephew",
		weapon: "bat",
		jacket: [96, 84, 60],
		skills: { level: 2, trait: "sleepyhead", specialty: "driver" },
		round: [
			{ x: 18, z: -78, stays: 4, looksAt: { x: 60, z: -60 } },
			{ x: 54, z: -78, stays: 4, looksAt: { x: 70, z: -40 } },
			{ x: 54, z: -125, stays: 3 },
			{ x: 18, z: -116, stays: 2 },
		],
		mutters: [
			"New tires by the back wall. Nobody's counted them. I haven't.",
			"Uncle says stay awake. Uncle's upstairs.",
			"Who locks a lift? Who steals a LIFT?",
		],
	},
	{
		// He has worked here for thirty years and never seen anything.
		name: POPS,
		harmless: true,
		round: [
			{ x: -20, z: -46, stays: 8, looksAt: { x: -30, z: -30 } },
			{ x: -20, z: -72, stays: 3 },
		],
		mutters: ["Three hundred in the till. Forty cents at a time.", "I didn't see that. Whatever it was."],
	},
	{
		name: RUBY,
		weapon: "crowbar",
		jacket: [150, 40, 58],
		skills: { level: 2, trait: "quick", specialty: "driver" },
		round: [
			{ x: 56, y: DECK, z: -74, stays: 4, looksAt: { x: 72, z: -50 } },
			{ x: 56, y: DECK, z: -122, stays: 4, looksAt: { x: 20, z: -130 } },
			{ x: 20, y: DECK, z: -116, stays: 3, looksAt: { x: 0, z: -100 } },
			{ x: 56, y: DECK, z: -122, stays: 1 },
		],
		mutters: [
			"I parked it on the lift. He said somewhere nobody would look.",
			"Staff door's locked. Staff's out here.",
			"One scratch, and it comes out of my tips.",
		],
	},
];

export const NICO_HELPERS: ReadonlyArray<Pick<GuardPlan, "name" | "weapon" | "jacket" | "skills">> = [
	{ name: "Cousin Enzo", weapon: "bat", skills: { level: 2, trait: "steady", specialty: "enforcer" } },
	{ name: "The tailor", weapon: "crowbar", skills: { level: 2, trait: "cautious", specialty: "driver" } },
	{ name: "Cousin Gino", weapon: "fists", skills: { level: 2, trait: "quick", specialty: "enforcer" } },
	{ name: "The tailor's brother", weapon: "bat", skills: { level: 2, trait: "steady", specialty: "driver" } },
];

// ── What there is to take ──────────────────────────────────────────────────
export const HIS_CASE = "case";
/** In the car on the lift. Somebody has to open it. */
export const ON_THE_LIFT = "trunk";

// ── When it gets loud ──────────────────────────────────────────────────────
/** Down the ramp with everything that matters to him, and out at the front. */
export const HE_RUNS = NICO_RUNS;
/** Until somebody stops for him. */
export const HIS_RIDE_TAKES = 6;
export const RIDE_COMES: ReadonlyArray<Spot> = [
	{ x: -94, z: -24 },
	{ x: -30, z: -24 },
];
export const RIDE_GOES: ReadonlyArray<Spot> = [
	{ x: -30, z: -24 },
	{ x: 94, z: -24 },
];
/** In from the street, and to the foot of the ramp. Later ones stop at the curb. */
export const HELP_COMES: ReadonlyArray<Spot> = [
	{ x: -94, z: -24 },
	{ x: -34, z: -24 },
	{ x: -30, z: -30 },
	{ x: -30, z: -48 },
];
export const HELP_STOPS: ReadonlyArray<Spot> = [
	{ x: -94, z: -24 },
	{ x: -44, z: -24 },
];
/** The tow truck's way to the shaft, and back out with the shutter behind it. */
export const TRUCK_COMES: ReadonlyArray<Spot> = [
	{ x: -94, z: -24 },
	{ x: -34, z: -24 },
	{ x: -30, z: -30 },
	{ x: -28, z: -46 },
	{ x: -11, z: -58 },
	{ x: -11, z: -72 },
];
export const TRUCK_GOES: ReadonlyArray<Spot> = [
	{ x: -11, z: -72 },
	{ x: -11, z: -58 },
];

/** A porter with a broom. Under the crown itself nobody has any business. */
const COAT: WorkClothes = {
	title: "the porter's coat",
	at: { x: 40, z: -19 },
	outfit: {
		jacket: "work shirt",
		jacketColor: "denim",
		shirtColor: "ash",
		pattern: "plain",
		legs: "overalls",
		trousersColor: "ash",
		shoes: "boots",
		hat: "work cap",
		hatColor: "ash",
		neck: "none",
		lapel: "none",
		hands: "none",
	},
	offLimits: [{ x0: -22, x1: 16, z0: -66, z1: -40 }],
};

export const CROWN_PLACE: RaidSite = {
	place: NICOS_GARAGE,
	start: { x: 44, z: -14 },
	facing: { x: -0.7, z: -0.7 },
	// The solid one that stands in the street already.
	car: { at: { x: 65, z: -13.5 }, ahead: { x: 1, z: 0 }, trunk: { x: 52, z: -14 } },
	secondCar: { at: { x: 66, z: -82 }, ahead: { x: -1, z: 0 }, trunk: { x: 74.5, z: -82 } },
	brief: "Till by the barrier. His case is upstairs, and so is a car he had parked on the lift. Ask yourself why.",
	unseen: { x: -56, z: -142 },
	farEnd: { x: -60, z: -140 },
	lies: {
		till: { x: -16, z: -40 },
		[HIS_CASE]: { x: -9, y: DECK, z: -48.5 },
		tyres: { x: 60, z: -127 },
		tools: { x: 5, z: -140.5 },
	},
	guards: GUARDS,
	notTheFirstTime: ["Ruby the valet", "Nico's nephew"],
	// She stands at the top of the back stairs, and she would fight.
	bribed: RUBY,
	alarms: ALARMS,
	dark: DARK,
	hiding: HIDING,
	gadgets: [CROWN, CAR_HORN],
	clothes: COAT,
};
