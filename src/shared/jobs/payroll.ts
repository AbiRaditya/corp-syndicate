/**
 * Payroll Run. The foreman of Ironvale Steel keeps a second payroll for
 * himself, and sends it out over everybody's heads when the shift changes.
 * Numbers and words of it, without anything that moves.
 */

import { Clipping, Manner } from "shared/jobs/deeds";
import { Landing } from "shared/places/steelworks";
import { High } from "shared/places/place";
import { AlarmPoint, DarkCorner, Gadget, GuardPlan, HidingPlace, WorkClothes, WayIn } from "shared/watch/plan";
import { Spot } from "shared/world/districtLayout";

/** Where the case ends up decides who gets to see it. */
export type Share = "shared" | "kept";
export function shareOf(landing: Landing): Share {
	return landing === "canteen" ? "shared" : "kept";
}

/** What goes wrong. Everybody meets the siren first. */
export const SURPRISES = ["siren", "foreman", "steam"] as const;
export type Surprise = (typeof SURPRISES)[number];

/** Slow enough to be followed by eye, and to get a hand on a lever. */
export const LINE_SPEED = 5;
export const BRANCH_SPEED = 15;
/** The office waits this long for the bell once somebody is on the gallery. */
export const BELL_AFTER = 3;
/** And this long altogether, for whoever takes a look around first. */
export const BELL_LATEST = 75;

/** At the end of a long shift. */
const TIRED = 70;

/** The one who knows every face that goes through the gate. */
export const GATEKEEPER: GuardPlan = {
	name: "Gatekeeper",
	weapon: "fists",
	round: [{ x: -11, z: -49, looksAt: { x: -23, z: -32 } }],
	knowsAll: true,
	harmless: true,
};
export const INSIDE: ReadonlyArray<GuardPlan> = [
	{
		// Too old to fight, and not too old to shout.
		name: "Old Pete",
		harmless: true,
		round: [
			{ x: 10, z: -46, stays: 3 },
			{ x: 40, z: -56, stays: 4, looksAt: { x: 60, z: -40 } },
			{ x: 8, z: -70, stays: 2 },
		],
	},
	{
		name: "Floor watch",
		nature: { trait: "steady", specialty: "lookout" },
		weapon: "fists",
		health: TIRED,
		round: [
			{ x: -50, z: -102, stays: 2 },
			{ x: -50, z: -162, stays: 4, looksAt: { x: -10, z: -180 } },
			{ x: 8, z: -142, stays: 3 },
			{ x: 8, z: -112, stays: 2 },
		],
	},
	{
		name: "Gallery watch",
		nature: { trait: "cautious", specialty: "lookout" },
		weapon: "bat",
		health: TIRED,
		round: [
			{ x: -65, y: 16, z: -172, stays: 5, looksAt: { x: -40, z: -172 } },
			{ x: -65, y: 16, z: -90, stays: 2 },
			{ x: 4, y: 16, z: -85, stays: 5, looksAt: { x: 4, z: -140 } },
			{ x: -65, y: 16, z: -90, stays: 1 },
		],
	},
];
export const FOREMAN: GuardPlan = {
	name: "Foreman Crane",
	nature: { trait: "hothead", specialty: "enforcer" },
	chief: true,
	weapon: "crowbar",
	round: [{ x: 32, y: 16, z: -94, looksAt: { x: 38, z: -130 } }],
	knowsAll: true,
};
/** By his car, waiting for it. */
export const DOCK: ReadonlyArray<GuardPlan> = [
	{
		name: "Loader",
		nature: { trait: "loyal", specialty: "enforcer" },
		weapon: "crowbar",
		round: [
			{ x: 84, z: -132, stays: 5 },
			{ x: 98, z: -130, stays: 5 },
		],
	},
	{
		name: "Driver",
		nature: { trait: "quick", specialty: "driver" },
		weapon: "fists",
		health: TIRED,
		round: [{ x: 100, z: -76 }],
	},
];

/** Only the coal: the whole night shift has to get through the gate. */
export const WAYS: ReadonlyArray<WayIn> = [
	{
		name: "coal",
		over: { x0: -128, x1: -114, z0: -34.6, z1: -31.6 },
		from: 14,
		top: 26,
		says: "They've put boards on top of the coal wall. It's the gate tonight.",
	},
];
/** Another crew gets off the same bus. */
export const COMPANY: ReadonlyArray<Spot> = [
	{ x: -60, z: -15 },
	{ x: -66, z: -17 },
];

/** Who has the night off when somebody does their very first job here. */
export const NOT_THE_FIRST_TIME: ReadonlyArray<string> = ["Driver", "Gallery watch"];

/** Where it is hard to see anybody. */
export const DARK: ReadonlyArray<DarkCorner> = [
	{ x: -104, z: -90, reach: 24 },
	{ x: -100, z: -165, reach: 14 },
	{ x: -66, z: -134, reach: 9 },
];
export const HIDING: ReadonlyArray<HidingPlace> = [
	{ x: 37, z: -56, where: "behind the ingots" },
	{ x: -69, z: -150, where: "in a locker" },
	{ x: -67, y: 16, z: -178, where: "behind the coats" },
	{ x: -104, z: -128, where: "in a coal cart" },
];
export const ALARMS: ReadonlyArray<AlarmPoint> = [
	{ x: -5, z: -84, kind: "siren" },
	{ x: 46, y: 16, z: -92, kind: "phone" },
	{ x: 58, z: -130, kind: "bell" },
];
/** What Dee has in a bag for whoever asks. */
export const OVERALLS: WorkClothes = {
	title: "the overalls",
	at: { x: -46, z: -19 },
	outfit: {
		jacket: "work shirt",
		jacketColor: "ash",
		shirtColor: "ash",
		pattern: "plain",
		legs: "overalls",
		trousersColor: "denim",
		shoes: "boots",
		hat: "work cap",
		hatColor: "denim",
		neck: "none",
		lapel: "none",
		hands: "none",
	},
	/** The pay office. Nobody in overalls has ever been asked in. */
	offLimits: [{ x0: 24, x1: 50, z0: -100, z1: -80 }],
};
/** A valve by the mill that whistles, and the fuse for the lamps over the gallery. */
export const WHISTLE: Gadget = {
	id: "whistle",
	label: "Open the steam valve",
	x: 48,
	z: -116,
	seconds: 0.6,
	noise: "hiss",
	lasts: 6,
	again: 20,
	says: ["Who left this open?", "It does that when it's lonely."],
};
export const FUSE: Gadget = {
	id: "fuse",
	label: "Pull the fuse",
	x: -69,
	z: -98,
	seconds: 0.8,
	noise: "break",
	dark: { x: -60, y: 16, z: -120, reach: 34 },
	lasts: 14,
	again: 30,
	says: ["Every night. Every single night.", "I'll just... put this back."],
};

/** A driver can back the car in through the dock gate, so that its trunk is where the case comes from. */
export const DRIVES_IN: ReadonlyArray<Spot> = [
	{ x: 105, z: -16 },
	{ x: 86, z: -16 },
	{ x: 82, z: -21 },
	{ x: 82, z: -60 },
];
export const SECOND_BOOT: Spot = { x: 82, z: -72 };
export const DOCK_GATE: Spot = { x: 82, z: -42 };
/** Turns the line on again after somebody has pulled the stop. */
export const BREAKER: Spot = { x: -37, z: -84 };
/** What each of them answers when they are sent to the right spot. */
export const ANSWERS = {
	driver: "I'll bring her round to the dock.",
	fixer: "Give me a second with the wires.",
	enforcer: "I've always wanted to push that lever.",
} as const;

/** Three valves along the wall of the hall, and the hook that runs past them. */
export const VENTS: ReadonlyArray<{ readonly at: High; readonly way: Spot; readonly reach: number }> = [
	{ at: { x: 53, z: -146 }, way: { x: 1, z: 0 }, reach: 20 },
	{ at: { x: 53, z: -104 }, way: { x: 1, z: 0 }, reach: 20 },
	{ at: { x: 69, z: -62 }, way: { x: 1, z: 0 }, reach: 18 },
];
/** Second surprise: where Crane goes with the case, and how long he stops there to count it again. */
export const CRANE_WALK: ReadonlyArray<{ readonly at: Spot; readonly waits: number }> = [
	{ at: { x: 16, z: -120 }, waits: 5 },
	{ at: { x: 44, z: -119 }, waits: 4 },
	{ at: { x: 90, z: -76 }, waits: 0 },
];
/** If he drops it upstairs it goes over the railing, and lands here. */
export const OVER_THE_RAILING: Spot = { x: 30, z: -112 };
/** Third surprise: a pipe lets go across the foot of the stairs, and the wheel that shuts it is up on the gallery. */
export const LEAK = { at: { x: -69, z: -118 }, way: { x: 1, z: 0 }, reach: 21 } as const;
export const VALVE: High = { x: -65, y: 16, z: -112 };
export const HOOK = { from: { x: 82, z: -160 }, to: { x: 82, z: -60 }, lever: { x: 62, z: -134 } } as const;

const LEDGER: Record<Share, Record<Manner, Clipping>> = {
	shared: {
		ghost: {
			headline: "STEELWORKERS FIND MISSING WAGES IN SOUP POT",
			text: "Nobody saw who brought it. The cook has been promoted, pending paperwork.",
		},
		quiet: {
			headline: "CANTEEN PAYS FOR ONCE",
			text: "Foreman Crane calls it a theft. The night shift calls it Thursday.",
		},
		loud: {
			headline: "BRAWL AT STEELWORKS ENDS IN SECOND HELPINGS",
			text: "Management regrets the noise. The workers regret nothing.",
		},
		gunfire: { headline: "SHOTS, THEN SOUP", text: "Police arrived after dessert and were offered some." },
	},
	kept: {
		ghost: {
			headline: "FOREMAN'S PRIVATE PAYROLL VANISHES IN MID-AIR",
			text: "“It was on the hook,” said Mr. Crane. He was asked what “it” was, and went quiet.",
		},
		quiet: {
			headline: "SHORT COUNT AT IRONVALE STEEL",
			text: "The overhead line arrived with one hook empty. So did the foreman's explanation.",
		},
		loud: {
			headline: "DOCKSIDE SCUFFLE STOPS THE WORKS",
			text: "Three men and a crane hook are being treated for bruises. The hook is expected to recover.",
		},
		gunfire: {
			headline: "GUNFIRE AT THE LOADING DOCK",
			text: "The siren was mistaken for the shots, and the shots for the siren.",
		},
	},
};
export function clippingOf(share: Share, manner: Manner): Clipping {
	return LEDGER[share][manner];
}
