/**
 * Tow Yard Trouble. Rosa's car was towed with the ticket still wet, and stands
 * among the wrecks at Hale and Sons with another wreck on its roof. Numbers and
 * words of it, without anything that moves.
 */

import { Clipping, Manner } from "shared/jobs/deeds";
import { Rng } from "shared/rng";
import { AlarmPoint, DarkCorner, Gadget, GuardPlan, HidingPlace, WayIn } from "shared/watch/plan";
import { Spot } from "shared/world/districtLayout";

/** What happened to the apprentice. */
export type Apprentice = "hired" | "left";

/** What goes wrong. Everybody meets the passenger first. */
export const SURPRISES = ["passenger", "dry", "early"] as const;
export type Surprise = (typeof SURPRISES)[number];

// ── Duchess ────────────────────────────────────────────────────────────────
export type DogMood = "sleeps" | "listens" | "barks" | "friend";
export interface Dog {
	readonly mood: DogMood;
	/** From fast asleep at 0 to wide awake at 1. */
	readonly awake: number;
	/** Seconds she has been barking. */
	readonly barked: number;
	/** She has had her nap, and does not go back to sleep. */
	readonly restless?: boolean;
}
export const ASLEEP: Dog = { mood: "sleeps", awake: 0, barked: 0 };
export const RESTLESS: Dog = { mood: "listens", awake: 0.5, barked: 0, restless: true };
export const FRIEND: Dog = { mood: "friend", awake: 1, barked: 0 };
/** She lifts her head, and then there is still time to stand still. */
const LISTENS_FROM = 0.45;
const DOZES_OFF = 0.16;
/** Somebody has to come and look after this much of it. Until then a sandwich still helps. */
export const BARKS_FOR = 3.5;
/** Faster than this is running, in studs a second. */
const RUNS = 13;
const RUN_REACH = 34;
const WALK_REACH = 13;
/** Lying in front of her nose, nobody has to make a sound. */
const SMELLS = 6;
export const THROW_REACH = 16;

/** How much of somebody she hears in a second. */
export function dogHears(gap: number, pace: number): number {
	if (pace > RUNS) return gap > RUN_REACH ? 0 : 0.5 + 1.2 * (1 - gap / RUN_REACH);
	if (pace > 1) return gap > WALK_REACH ? 0 : 0.12 + 0.5 * (1 - gap / WALK_REACH);
	return gap > SMELLS ? 0 : 0.14;
}

/** A moment later. What she hears counts for that long. */
export function heed(dog: Dog, hears: number, seconds: number): Dog {
	if (dog.mood === "friend") return dog;
	if (dog.mood === "barks") return { ...dog, barked: dog.barked + seconds };
	const least = dog.restless === true ? LISTENS_FROM : 0;
	const awake = math.clamp(dog.awake + (hears > 0 ? hears : -DOZES_OFF) * seconds, least, 1);
	if (awake >= 1) return { ...dog, mood: "barks", awake: 1, barked: 0 };
	return { ...dog, mood: awake >= LISTENS_FROM ? "listens" : "sleeps", awake, barked: 0 };
}

export const SANDWICH = ["Duchess", "One ham sandwich later, you are her oldest friend."] as const;

// ── Whose car is whose ─────────────────────────────────────────────────────
export interface TowPlan {
	/** Which stand Rosa's car is on. */
	readonly hers: number;
	/** What hangs from the mirrors in the other two. */
	readonly others: ReadonlyArray<string>;
}
const NOT_HERS: ReadonlyArray<string> = [
	"A parking ticket from 1938. Not Rosa's.",
	"Somebody lives in this one. He asks you to knock next time.",
	"No horseshoe. But a very surprised pigeon.",
	"The mirror says HALE & SONS. That would be stealing.",
];
export const HERS = "A brass horseshoe on the mirror. That's her!";

export function planTow(rng: Rng, stands: number): TowPlan {
	const pool = [...NOT_HERS];
	const others = new Array<string>();
	for (let i = 0; i < stands; i++) others.push(pool.remove(rng.nextInteger(0, pool.size() - 1))!);
	return { hers: rng.nextInteger(0, stands - 1), others };
}

// ── Who is on tonight ──────────────────────────────────────────────────────
export const HALE: GuardPlan = {
	name: "Old Hale",
	nature: { trait: "greedy", specialty: "enforcer" },
	chief: true,
	weapon: "crowbar",
	health: 80,
	round: [
		// The radio first, then a look at the gate.
		{ x: -66, z: -41, stays: 6, looksAt: { x: -66, z: -33 } },
		{ x: -52, z: -54, stays: 9, looksAt: { x: -36, z: -40 } },
	],
};
export const TOW_MEN: ReadonlyArray<GuardPlan> = [
	{
		name: "Knuckles",
		nature: { trait: "hothead", specialty: "enforcer" },
		weapon: "fists",
		round: [
			{ x: -36, z: -60, stays: 4, looksAt: { x: -60, z: -58 } },
			{ x: -53, z: -100, stays: 3, looksAt: { x: -32, z: -100 } },
			{ x: -57, z: -120, stays: 5, looksAt: { x: -30, z: -120 } },
			{ x: -53, z: -100, stays: 1 },
		],
	},
	{
		name: "Stretch",
		nature: { trait: "chatterbox", specialty: "lookout" },
		weapon: "crowbar",
		health: 80,
		round: [
			{ x: -32, z: -120, stays: 6, looksAt: { x: -60, z: -120 } },
			{ x: -20, z: -134, stays: 5, looksAt: { x: -36, z: -140 } },
		],
	},
];
/** Who has the night off when somebody is alone here for the first time. */
export const NOT_ALONE: ReadonlyArray<string> = ["Stretch"];

export const DARK: ReadonlyArray<DarkCorner> = [
	{ x: -105, z: -84, reach: 15 },
	{ x: -119, z: -114, reach: 13 },
	{ x: -90, z: -134, reach: 10 },
];
export const HIDING: ReadonlyArray<HidingPlace> = [
	{ x: -105, z: -94, where: "behind a stack of tires" },
	{ x: -77, z: -96, where: "in an open trunk" },
	{ x: -56, z: -134, where: "under a tarpaulin" },
];
export const WAYS: ReadonlyArray<WayIn> = [
	{
		name: "boards",
		over: { x0: -122.6, x1: -117.8, z0: -32.5, z1: -29.5 },
		top: 9,
		says: "He's nailed the loose boards shut. The little door, then. Right under his window.",
	},
	{
		name: "wicket",
		over: { x0: -57.2, x1: -52.8, z0: -32.5, z1: -29.5 },
		top: 9.5,
		says: "There's a chain on the little door. It's the boards, at the far end.",
	},
];
export const COMPANY: ReadonlyArray<Spot> = [
	{ x: -84, z: -20 },
	{ x: -88, z: -22 },
];
export const ALARMS: ReadonlyArray<AlarmPoint> = [
	{ x: -66, z: -46, kind: "phone" },
	{ x: -49, z: -109, kind: "bell" },
];
export const RADIO: Gadget = {
	id: "horn",
	label: "Lean on a horn",
	x: -56,
	z: -81,
	seconds: 0.3,
	noise: "phone",
	lasts: 5,
	again: 18,
	says: ["That one hasn't had a battery since spring.", "Who's in there? ...Pigeon? Is that you?"],
};

// ── Getting away ───────────────────────────────────────────────────────────
export const HOT_WIRE_SECONDS = 2.6;
/** They need this much longer to get going when nobody has heard a thing. */
export const HEAD_START = 5;
/** Fast enough to go through the gate instead of up against it. */
export const BREAKS_GATE = 12;
/** Leaning on it for this long does it as well. It is an old gate. */
export const GIVES_AFTER = 0.7;

const LEDGER: Record<Apprentice, Record<Manner, Clipping>> = {
	hired: {
		ghost: {
			headline: "TOW YARD LOSES ONE CAR, ONE APPRENTICE",
			text: "Mr. Hale has searched the yard for both. The dog, he says, knows something.",
		},
		quiet: {
			headline: "APPRENTICE GIVES NOTICE BY LEAVING",
			text: "He took his lunch tin and somebody's car. Only the lunch tin was his.",
		},
		loud: {
			headline: "HALE & SONS NOW JUST HALE",
			text: "After last night's chase two tow trucks were towed. By a garage on the other side of town.",
		},
		gunfire: {
			headline: "SHOTS AMONG THE WRECKS",
			text: "Police could not tell which of the holes were new. The apprentice has found quieter work.",
		},
	},
	left: {
		ghost: {
			headline: "PARKING FINE WAIVED",
			text: "The car it was for is gone. So is the fence, a little.",
		},
		quiet: {
			headline: "CAR TOWED FROM TOW YARD",
			text: "“That's our job,” said Mr. Hale, and asked us not to print it.",
		},
		loud: {
			headline: "TOW TRUCKS LOSE RACE TO TOWED CAR",
			text: "Witnesses saw it pass three times. The third time some of them waved.",
		},
		gunfire: {
			headline: "GUNFIRE ON SOUTH STREET",
			text: "A fruit stand is in mourning. The melons never stood a chance.",
		},
	},
};
export function clippingOf(apprentice: Apprentice, manner: Manner): Clipping {
	return LEDGER[apprentice][manner];
}

/** Where the apprentice sweeps the same spot every night. */
export const TEDDY: Spot = { x: -74, z: -101 };
