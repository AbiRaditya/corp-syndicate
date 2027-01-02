/**
 * The Double Cross. A broker with two phones sells one ledger to two families,
 * and Nico got there first. Numbers and words of it, without anything that
 * moves.
 */

import { Clipping, Manner } from "shared/jobs/deeds";
import { High } from "shared/places/place";
import { DECK, NICO_CAR } from "shared/places/garage";
import { AlarmPoint, DarkCorner, Gadget, GuardPlan, HidingPlace, WayIn } from "shared/watch/plan";
import { Spot } from "shared/world/districtLayout";

/** What is in the case you bring. Nobody has to bring one. */
export type Brought = "money" | "papers" | "nothing";
/** What Nico thinks of you afterwards. He is back in the last job. */
export type Nico = "friend" | "enemy";

/** What goes wrong. Everybody meets the broker first. */
export const SURPRISES = ["broker", "lift", "blackout"] as const;
export type Surprise = (typeof SURPRISES)[number];

/** He wets his thumb first. */
export const COUNTS_FOR = 7;
/** And this is how long it takes him to get past the front page. */
export const READS_FOR = 4.5;
/** From the swap until something goes wrong: long enough to have the ledger in hand. */
export const TROUBLE_AFTER = 3.5;
export const LIFT_SPEED = 7;

export function openAfter(brought: Brought): number {
	return brought === "papers" ? READS_FOR : COUNTS_FOR;
}

// ── Who is there ───────────────────────────────────────────────────────────
export const NICO: GuardPlan = {
	name: "Nico",
	nature: { trait: "showoff", specialty: "enforcer" },
	chief: true,
	weapon: "fists",
	round: [{ x: -12, y: DECK, z: -52, looksAt: { x: 6, z: -52 } }],
	knowsAll: true,
};
export const VINCE: GuardPlan = {
	name: "Vince",
	nature: { trait: "loyal", specialty: "enforcer" },
	weapon: "bat",
	round: [
		{ x: NICO_CAR.x + 9, y: DECK, z: -78, stays: 6, looksAt: { x: 20, z: -60 } },
		{ x: -30, y: DECK, z: -76, stays: 3, looksAt: { x: -54, z: -60 } },
		{ x: -30, y: DECK, z: -112, stays: 4, looksAt: { x: 0, z: -130 } },
		{ x: -30, y: DECK, z: -76, stays: 1 },
	],
};
export const BELOW: ReadonlyArray<GuardPlan> = [
	{
		// He has worked here for thirty years and never seen anything.
		name: "Pops",
		harmless: true,
		round: [
			{ x: -22, z: -46, stays: 8, looksAt: { x: -30, z: -30 } },
			{ x: -20, z: -72, stays: 3 },
		],
	},
	{
		name: "Nico's nephew",
		nature: { trait: "sleepyhead", specialty: "driver" },
		weapon: "fists",
		health: 70,
		round: [
			{ x: 18, z: -78, stays: 4, looksAt: { x: 60, z: -60 } },
			{ x: 54, z: -78, stays: 4, looksAt: { x: 70, z: -40 } },
			{ x: 54, z: -125, stays: 3 },
			{ x: 18, z: -116, stays: 2 },
		],
	},
];
/** Who stays at home when somebody is alone here. */
export const NOT_ALONE: ReadonlyArray<string> = ["Nico's nephew"];

/** The broker's own people, one for each phone. They come up the ramp. */
export const BROKERS_MEN = [
	{ name: "Mr. Left", weapon: "bat", nature: { trait: "steady", specialty: "enforcer" } },
	{ name: "Mr. Right", weapon: "crowbar", nature: { trait: "hothead", specialty: "enforcer" } },
	{ name: "The one who drives", weapon: "fists", nature: { trait: "quick", specialty: "driver" } },
] as const;
export const THEY_COME: ReadonlyArray<High> = [
	{ x: -56, y: DECK, z: -138 },
	{ x: -48, y: DECK, z: -132 },
	{ x: -52, y: DECK, z: -144 },
];

export const DARK: ReadonlyArray<DarkCorner> = [
	{ x: -40, z: -74, reach: 14 },
	{ x: 4, z: -64, reach: 13 },
	{ x: 60, z: -105, reach: 13 },
	{ x: -44, y: DECK, z: -104, reach: 14 },
	{ x: 60, y: DECK, z: -104, reach: 14 },
];
export const HIDING: ReadonlyArray<HidingPlace> = [
	{ x: -40, z: -96, where: "behind the tires" },
	{ x: 36, z: -116, where: "in a laundry cart" },
	{ x: -36, y: DECK, z: -88, where: "behind the sedan" },
	{ x: 64, y: DECK, z: -84, where: "behind the air duct" },
];
export const WAYS: ReadonlyArray<WayIn> = [
	{
		name: "drive-in",
		over: { x0: -42, x1: -18, z0: -30.6, z1: -27.6 },
		top: 13,
		says: "They've let the big door down. Staff door, and up the back stairs.",
	},
	{
		name: "back door",
		over: { x0: 68, x1: 74, z0: -30.6, z1: -27.6 },
		top: 9,
		says: "Staff door's nailed shut. In with the cars, then, past Pops.",
	},
];
export const COMPANY: ReadonlyArray<Spot> = [
	{ x: -60, z: -14 },
	{ x: -66, z: -16 },
];
export const ALARMS: ReadonlyArray<AlarmPoint> = [
	{ x: -10, z: -48, kind: "phone" },
	{ x: 16, y: DECK, z: -124, kind: "bell" },
];
/** The crown goes out, and so does everything under it. */
export const CROWN: Gadget = {
	id: "crown",
	label: "Pull the plug on the crown",
	x: 18,
	y: DECK,
	z: -38,
	seconds: 0.8,
	noise: "break",
	dark: { x: -4, y: DECK, z: -62, reach: 36 },
	lasts: 15,
	again: 30,
	says: ["It does that when it rains. It isn't raining.", "Who unplugs a CROWN?"],
};
export const CAR_HORN: Gadget = {
	id: "car horn",
	label: "Lean on a horn",
	x: 52,
	z: -84,
	seconds: 0.3,
	noise: "phone",
	lasts: 5,
	again: 18,
	says: ["Everybody parks. Nobody knows how.", "Pops! Your cars are talking again!"],
};

/** Third surprise: with the lights out he is off with everything, down the ramp and out at the front. */
export const NICO_RUNS: ReadonlyArray<High> = [
	{ x: -56, y: DECK, z: -96 },
	{ x: -56, y: DECK, z: -134 },
	{ x: -70, y: DECK, z: -134 },
	{ x: -70, z: -38 },
	{ x: -30, z: -40 },
];
export const NICO_PACE = 12.5;

// ── What people say ────────────────────────────────────────────────────────
export const PUTS_DOWN: Record<Brought, string> = {
	money: "A man of his word! I'll still count it. Twice.",
	papers: "Feels right. Smells like ink. I like a fresh bill.",
	nothing: "You came with empty hands? To ME?",
};
export const OPENS: Record<Brought, string> = {
	money: "...nine hundred, a thousand. All there. I'm almost disappointed.",
	papers: "This is the SPORTS SECTION! Vince! VINCE!",
	nothing: "My trunk! Somebody's been in my trunk!",
};

const LEDGER: Record<Nico, Record<Manner, Clipping>> = {
	friend: {
		ghost: {
			headline: "TWO MEN SHAKE HANDS ON ROOF",
			text: "The garage attendant saw it and says so himself. He is known for not seeing things.",
		},
		quiet: {
			headline: "DEAL CLOSED UNDER NEON CROWN",
			text: "Both parties left satisfied. A third party, who had sold it twice, left town.",
		},
		loud: {
			headline: "RIVALS FIGHT SIDE BY SIDE IN CAR PARK",
			text: "“I was parking,” said one. “So was I,” said the other. Neither owns a car there.",
		},
		gunfire: {
			headline: "CROWN LOSES THREE BULBS IN SHOOTOUT",
			text: "Two gentlemen have offered to pay for them together. Police find this suspicious.",
		},
	},
	enemy: {
		ghost: {
			headline: "MAN WAITS ALL NIGHT ON ROOF",
			text: "He had an appointment, he told us, and would like a word with whoever he had it with.",
		},
		quiet: {
			headline: "CASE FULL OF NEWSPAPERS FOUND IN GARAGE",
			text: "It was ours. We are flattered. The owner of the case was not.",
		},
		loud: {
			headline: "BRAWL ON TWO FLOORS, PARKING BY THE HOUR",
			text: "Damage to eleven cars. All of them had paid until midnight.",
		},
		gunfire: {
			headline: "SHOTS AT THE CROWN",
			text: "The attendant slept through it. He sleeps through most things, for a small fee.",
		},
	},
};
export function clippingOf(nico: Nico, manner: Manner): Clipping {
	return LEDGER[nico][manner];
}
