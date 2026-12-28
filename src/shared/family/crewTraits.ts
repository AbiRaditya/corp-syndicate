/**
 * What makes one recruit different from another on the street. Specialties,
 * traits, perks and gear change how someone works, never how hard a weapon hits.
 */

import {
	CARRY_SPEED,
	CREW_AIM_DEGREES,
	CREW_FLINCH_DEGREES,
	CREW_REACTION_SECONDS,
	CREW_SIGHT,
	HELP_SECONDS,
	LOAD_SECONDS,
	MAX_HEALTH,
	MIN_ACTION_SECONDS,
	PICKUP_SECONDS,
	RECOVER_SECONDS,
	SPRINT_SPEED,
	SHUTTER_SECONDS,
	STEP_STUDS,
	VAN_REACH,
} from "shared/config/balance";
import { PLAIN_SKILL } from "shared/combat/melee";
import { Recruit, Specialty, TraitId } from "shared/family/familyTypes";

/** How one person performs. */
export interface CrewStats {
	/** Studs at which they notice a rival in plain sight. */
	sight: number;
	reaction: number;
	carrySpeed: number;
	vanReach: number;
	pickupSeconds: number;
	loadSeconds: number;
	recoverSeconds: number;
	/** Lifting somebody who is down. */
	liftSeconds: number;
	/** Getting a Boss back on their feet during a job. */
	helpSeconds: number;
	shutterSeconds: number;
	/** Studs per second with empty hands. */
	sprint: number;
	health: number;
	armor: number;
	/** Percent of a weapon's usual melee damage. */
	strength: number;
	/** Seconds they stand open after a heavy strike that hits nothing. */
	heavyMissSeconds: number;
	/** Seconds out of guard before it stops as much as before. */
	guardResetSeconds: number;
	parrySeconds: number;
	/** Light strikes a guard stops before the next one breaks it. */
	blocks: number;
	stepStuds: number;
	/** Half the angle their shots land in, and what a fresh hit adds to it. */
	aimDegrees: number;
	flinchDegrees: number;
	/** Seconds practice takes off a reload. */
	reloadSooner: number;
	/** Puts themselves between a teammate and whoever threatens them. */
	protects: boolean;
	/** A Lookout tells the Boss where rivals within this range are, and for how long. 0 for everyone else. */
	markRange: number;
	markSeconds: number;
	/** How often a Driver can call the car to the other exit on a job. */
	carCalls: number;
	/** Can call it from anywhere, not only near the exit. */
	longRange: boolean;
	/** Starts a defense with the garage shutter stalled. */
	reinforces: boolean;
}

export const NORMAL_STATS: CrewStats = {
	sight: CREW_SIGHT,
	reaction: CREW_REACTION_SECONDS,
	carrySpeed: CARRY_SPEED,
	vanReach: VAN_REACH,
	pickupSeconds: PICKUP_SECONDS,
	loadSeconds: LOAD_SECONDS,
	recoverSeconds: RECOVER_SECONDS,
	liftSeconds: PICKUP_SECONDS,
	helpSeconds: HELP_SECONDS,
	shutterSeconds: SHUTTER_SECONDS,
	sprint: SPRINT_SPEED,
	health: MAX_HEALTH,
	armor: 0,
	...PLAIN_SKILL,
	stepStuds: STEP_STUDS,
	aimDegrees: CREW_AIM_DEGREES,
	flinchDegrees: CREW_FLINCH_DEGREES,
	reloadSooner: 0,
	protects: false,
	markRange: 0,
	markSeconds: 0,
	carCalls: 0,
	longRange: false,
	reinforces: false,
};

/** However good they get, a heavy strike that misses costs at least this. */
const LEAST_HEAVY_MISS = 0.5;

interface Change {
	readonly title: string;
	readonly text: string;
	readonly apply: (stats: CrewStats) => void;
}

export const SPECIALTIES: Record<Specialty, Change> = {
	driver: {
		title: "Driver",
		text: "Calls the car to another exit once on a job",
		apply: (s) => {
			s.carCalls = 1;
		},
	},
	enforcer: {
		title: "Enforcer",
		text: "Steps in front of whoever is carrying, blocks and hits back",
		apply: (s) => {
			s.protects = true;
		},
	},
	lookout: {
		title: "Lookout",
		text: "Marks nearby rivals for you",
		apply: (s) => {
			s.markRange = 30;
			s.markSeconds = 3;
		},
	},
	fixer: {
		title: "Fixer",
		text: "Clears a stalled shutter in half the time",
		apply: (s) => {
			s.shutterSeconds = 2;
		},
	},
};

export const TRAITS: Record<TraitId, Change> = {
	cautious: {
		title: "Cautious",
		text: "Notices rivals from farther away, but picks things up more slowly",
		apply: (s) => {
			s.sight += 2;
			s.pickupSeconds += 0.5;
		},
	},
	quick: {
		title: "Quick Hands",
		text: "Picks things up faster, but notices rivals later",
		apply: (s) => {
			s.pickupSeconds -= 0.5;
			s.sight -= 2;
		},
	},
	steady: { title: "Steady", text: "No surprises, good or bad", apply: () => {} },
};

export interface Perk extends Change {
	readonly id: string;
}

const SPECIALTY_PERKS: Record<Specialty, readonly [Perk, Perk]> = {
	driver: [
		{
			id: "second-call",
			title: "Second call",
			text: "Moves the car once more",
			apply: (s) => {
				s.carCalls += 1;
			},
		},
		{
			id: "quick-load",
			title: "Quick load",
			text: "Loads the van half a second faster",
			apply: (s) => {
				s.loadSeconds -= 0.5;
			},
		},
	],
	enforcer: [
		{
			id: "quick-recovery",
			title: "Quick recovery",
			text: "Recovers from a missed heavy strike 0.15 seconds sooner",
			apply: (s) => {
				s.heavyMissSeconds = math.max(LEAST_HEAVY_MISS, s.heavyMissSeconds - 0.15);
			},
		},
		{
			id: "sharp-parry",
			title: "Sharp parry",
			text: "Has a little longer to parry a light strike",
			apply: (s) => {
				s.parrySeconds += 0.05;
			},
		},
	],
	lookout: [
		{
			id: "wide-watch",
			title: "Wide watch",
			text: "Marks rivals ten studs farther away",
			apply: (s) => {
				s.markRange += 10;
			},
		},
		{
			id: "good-memory",
			title: "Good memory",
			text: "Keeps the mark two seconds longer",
			apply: (s) => {
				s.markSeconds += 2;
			},
		},
	],
	fixer: [
		{
			id: "fast-work",
			title: "Fast work",
			text: "Clears a shutter in one second",
			apply: (s) => {
				s.shutterSeconds = 1;
			},
		},
		{
			id: "reinforce",
			title: "Reinforced shutter",
			text: "Starts your defense with the garage shutter stalled",
			apply: (s) => {
				s.reinforces = true;
			},
		},
	],
};

const FIELD_MEDIC: Perk = {
	id: "field-medic",
	title: "Field medic",
	text: "Gets you back on your feet in one second instead of two",
	apply: (s) => {
		s.helpSeconds = 1;
	},
};
const SAFE_HANDS: Perk = {
	id: "safe-hands",
	title: "Safe hands",
	text: "Lifts a wounded teammate in half a second instead of one",
	apply: (s) => {
		s.liftSeconds = 0.5;
	},
};

/** The levels that offer a perk, in order. */
export const PERK_LEVELS = [2, 4, 7] as const;

/**
 * The two perks to choose between next, or undefined when none is waiting.
 * What is passed over at one level comes back at the next.
 */
export function perkChoice(recruit: Recruit): readonly [Perk, Perk] | undefined {
	const taken = recruit.perks.size();
	if (taken >= PERK_LEVELS.size() || recruit.level < PERK_LEVELS[taken]) return undefined;
	const [first, second] = SPECIALTY_PERKS[recruit.specialty];
	if (taken === 0) return [first, second];
	const other = recruit.perks.includes(first.id) ? second : first;
	if (taken === 1) return [other, FIELD_MEDIC];
	return [recruit.perks.includes(FIELD_MEDIC.id) ? other : FIELD_MEDIC, SAFE_HANDS];
}

function findPerk(specialty: Specialty, id: string): Perk | undefined {
	return [...SPECIALTY_PERKS[specialty], FIELD_MEDIC, SAFE_HANDS].find((perk) => perk.id === id);
}

export function perkTitle(specialty: Specialty, id: string): string {
	return findPerk(specialty, id)?.title ?? id;
}

/** Each family has one radio per outing. Everyone else gets work gloves, free. */
export type Gear = "radio" | "gloves" | "none";
export const GLOVES_SECONDS = 0.25;

export function statsOf(recruit: Recruit, gear: Gear = "gloves"): CrewStats {
	const stats = { ...NORMAL_STATS };
	SPECIALTIES[recruit.specialty].apply(stats);
	TRAITS[recruit.trait].apply(stats);
	for (const id of recruit.perks) findPerk(recruit.specialty, id)?.apply(stats);
	if (gear === "gloves") stats.pickupSeconds -= GLOVES_SECONDS;
	if (gear === "radio") {
		if (stats.markSeconds > 0) stats.markSeconds += 2;
		stats.longRange = true;
	}
	stats.pickupSeconds = math.max(MIN_ACTION_SECONDS, stats.pickupSeconds);
	stats.loadSeconds = math.max(MIN_ACTION_SECONDS, stats.loadSeconds);
	return stats;
}
