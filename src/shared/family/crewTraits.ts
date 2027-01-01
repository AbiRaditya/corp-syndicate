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
	REROUTE_SECONDS,
	SPRINT_SPEED,
	SHUTTER_SECONDS,
	STEP_STUDS,
	VAN_REACH,
	WALK_SPEED,
} from "shared/config/balance";
import { GarmentId, Kit } from "shared/family/gear";
import { PLAIN_SKILL } from "shared/combat/melee";
import { Manner, PLAIN_MANNER } from "shared/crew/meleeBrain";
import { HabitId } from "shared/crew/tasks";
import { applyLimit } from "shared/family/people/history";
import {
	AttributeId,
	ATTRIBUTES,
	MIDDLE,
	POINT,
	POINTS_PER_LEVEL,
	rerouteAt,
	Scores,
	sightAt,
	stepsOf,
} from "shared/family/people/attributes";
import { GunId } from "shared/combat/weapons";
import { rankAt } from "shared/family/people/practice";
import { Recruit, Specialty, TraitId } from "shared/family/familyTypes";

export interface Nature {
	readonly trait: TraitId;
	readonly specialty: Specialty;
	readonly habit?: HabitId;
}

/**
 * How each kind of person fights. Only the choices differ: the damage, the speed
 * and the reaction are the same, and none of them should win more often.
 */
const STEADY: Manner = { opens: 0.2, guards: 0.65, enough: 2, run: 2, rest: 0.88 };
export const MANNERS: Record<TraitId, Manner> = {
	cautious: { opens: 0.5, guards: 0.9, enough: 1, run: 1, rest: 0.62 },
	quick: { opens: 0, guards: 0.4, enough: 3, run: 3, rest: 0.94 },
	steady: STEADY,
	hothead: STEADY,
	loyal: STEADY,
	copycat: STEADY,
	loner: STEADY,
	grudge: STEADY,
	greedy: STEADY,
	showoff: STEADY,
	scaredy: STEADY,
	prankster: STEADY,
	chatterbox: STEADY,
	sleepyhead: STEADY,
};

/** How one person performs. */
export interface CrewStats {
	/** Studs at which they notice a rival in plain sight. */
	sight: number;
	reaction: number;
	carrySpeed: number;
	/** With a wounded teammate over the shoulder. */
	allySpeed: number;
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
	/** Which protection everyone can see on them. */
	wears: GarmentId | undefined;
	/** Percent of a weapon's usual melee damage. */
	strength: number;
	/** Seconds they stand open after a heavy strike that hits nothing. */
	heavyMissSeconds: number;
	/** Seconds out of guard before it stops as much as before. */
	guardResetSeconds: number;
	parrySeconds: number;
	/** Light strikes a guard stops before the next one breaks it. */
	blocks: number;
	/** How much it takes before they lose their balance to a Boss, and whether light strikes hold them up at all. */
	balance?: number;
	sturdy?: boolean;
	stepStuds: number;
	/** Half the angle their shots land in, and what a fresh hit adds to it. */
	aimDegrees: number;
	flinchDegrees: number;
	/** Seconds practice takes off a reload. */
	reloadSooner: number;
	/** Seconds before they try another way when theirs is blocked. */
	rerouteSeconds: number;
	/** Partners nearby act sooner, and rescues they lead go faster. */
	leadership: number;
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
	/** Who they are, for what they choose to do when nobody tells them. Missing for a Boss and for rivals. */
	nature: Nature | undefined;
	manner: Manner;
}

export const NORMAL_STATS: CrewStats = {
	sight: CREW_SIGHT,
	reaction: CREW_REACTION_SECONDS,
	carrySpeed: CARRY_SPEED,
	allySpeed: CARRY_SPEED,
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
	wears: undefined,
	...PLAIN_SKILL,
	balance: 50,
	stepStuds: STEP_STUDS,
	aimDegrees: CREW_AIM_DEGREES,
	flinchDegrees: CREW_FLINCH_DEGREES,
	reloadSooner: 0,
	rerouteSeconds: REROUTE_SECONDS,
	leadership: MIDDLE,
	protects: false,
	markRange: 0,
	markSeconds: 0,
	carCalls: 0,
	longRange: false,
	reinforces: false,
	nature: undefined,
	manner: PLAIN_MANNER,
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
	hothead: {
		title: "Hothead",
		text: "Goes straight for the nearest rival, but leaves the carrier alone",
		apply: () => {},
	},
	loyal: {
		title: "Loyal",
		text: "Stays near you and gets you up first, but rarely fetches anything",
		apply: () => {},
	},
	copycat: { title: "Copycat", text: "Does whatever you are doing, but nobody covers the rest", apply: () => {} },
	loner: {
		title: "Lone Wolf",
		text: "Covers the side nobody else does, but is far away when you need help",
		apply: () => {},
	},
	grudge: {
		title: "Grudge Holder",
		text: "Goes after whoever knocked one of you down, but drops other work for it",
		apply: () => {},
	},
	greedy: { title: "Greedy", text: "Goes for whatever is worth most, but walks farther for it", apply: () => {} },
	showoff: { title: "Showoff", text: "Takes on the rival nobody is fighting, but is easy to spot", apply: () => {} },
	scaredy: {
		title: "Scaredy-Cat",
		text: "Loves fetching, far away from any trouble, but hides behind you in a fight",
		apply: () => {},
	},
	prankster: { title: "Prankster", text: "Sneaks round to hit from behind, but takes the long way", apply: () => {} },
	chatterbox: { title: "Chatterbox", text: "Calls out every rival, but the rivals hear it too", apply: () => {} },
	sleepyhead: {
		title: "Sleepyhead",
		text: "Finishes whatever they start, but lets everybody else go first",
		apply: () => {},
	},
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
				s.heavyMissSeconds -= 0.15;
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

/** What somebody was born with and has trained since. Before traits and perks. */
function applyScores(stats: CrewStats, scores: Scores): void {
	stats.strength = 100 + stepsOf(scores.strength);
	stats.sprint += 0.1 * stepsOf(scores.agility);
	stats.health += stepsOf(scores.endurance);
	stats.aimDegrees -= 0.2 * stepsOf(scores.accuracy);
	stats.reaction -= 0.02 * stepsOf(scores.reflexes);
	stats.rerouteSeconds = rerouteAt(scores.intelligence);
	stats.sight = sightAt(scores.perception);
	stats.flinchDegrees -= 0.2 * stepsOf(scores.composure);
	stats.leadership = scores.leadership;
}

/** What they have learned by doing it. */
function applyPractice(stats: CrewStats, { melee, firearms }: Schooling): void {
	const [fighting, shooting] = [rankAt(melee), rankAt(firearms)];
	stats.heavyMissSeconds -= 0.025 * fighting;
	stats.guardResetSeconds -= 0.05 * fighting;
	stats.aimDegrees *= 1 - 0.05 * shooting;
	stats.reloadSooner = 0.05 * shooting;
}

/** What they have on. A vest weighs them down before their legs can make up for it. */
function applyKit(stats: CrewStats, { garment, accessory }: Kit): void {
	stats.wears = garment;
	if (garment === "padded") stats.armor = 15;
	else if (garment === "vest") {
		stats.armor = 30;
		stats.sprint = 16;
	} else if (garment === "heavy") {
		stats.armor = 50;
		stats.sprint = 14;
		stats.stepStuds = 2;
	}
	if (accessory === "wraps") stats.blocks = 3;
	else if (accessory === "harness") stats.allySpeed = WALK_SPEED;
}

/** The Boss fights with standard timings and their own aim, in whatever protection they own. */
export function bossStats(kit: Kit): CrewStats {
	const stats = { ...NORMAL_STATS, pickupSeconds: NORMAL_STATS.pickupSeconds - GLOVES_SECONDS };
	applyKit(stats, kit);
	return stats;
}

/** What of a recruit decides how good they are. */
type Schooling = Pick<Recruit, "firearms" | "history" | "kit" | "melee" | "perks" | "scores" | "specialty" | "trait">;

/** What somebody has who works for another family for good. They have no file, but they fight like anybody with one. */
export interface Skills {
	readonly level: number;
	readonly trait: TraitId;
	readonly specialty: Specialty;
	readonly garment?: GarmentId;
	readonly gun?: GunId;
	/** How many shots they brought. Without a number it is as many as a guard usually has. */
	readonly rounds?: number;
}

/** Where somebody in their line of work puts their points, one after the other. */
const LEARNS: Record<Specialty, ReadonlyArray<AttributeId>> = {
	driver: ["reflexes", "agility", "endurance", "strength"],
	enforcer: ["strength", "endurance", "reflexes", "composure"],
	lookout: ["perception", "accuracy", "composure", "reflexes"],
	fixer: ["endurance", "intelligence", "strength", "agility"],
};
/** Times they have fought, for every level. */
const FIGHTS_A_LEVEL = 2;

export function skilledStats({ level, trait, specialty, garment, gun }: Skills): CrewStats {
	const scores = {} as Record<AttributeId, number>;
	for (const attribute of ATTRIBUTES) scores[attribute] = MIDDLE;
	const learns = LEARNS[specialty];
	for (let point = 0; point < (level - 1) * POINTS_PER_LEVEL; point++) scores[learns[point % learns.size()]] += POINT;
	const fights = (level - 1) * FIGHTS_A_LEVEL;
	const firearms = gun !== undefined ? fights : 0;
	return statsOf({ kit: { owned: [], garment }, melee: fights, firearms, perks: [], scores, specialty, trait });
}

export function statsOf(recruit: Schooling, gear: Gear = "gloves"): CrewStats {
	const stats = { ...NORMAL_STATS };
	applyKit(stats, recruit.kit);
	applyScores(stats, recruit.scores);
	applyPractice(stats, recruit);
	SPECIALTIES[recruit.specialty].apply(stats);
	TRAITS[recruit.trait].apply(stats);
	stats.nature = { trait: recruit.trait, specialty: recruit.specialty, habit: recruit.history?.active };
	stats.manner = MANNERS[recruit.trait];
	for (const id of recruit.perks) findPerk(recruit.specialty, id)?.apply(stats);
	if (gear === "gloves") stats.pickupSeconds -= GLOVES_SECONDS;
	if (gear === "radio") {
		if (stats.markSeconds > 0) stats.markSeconds += 2;
		stats.longRange = true;
	}
	stats.heavyMissSeconds = math.max(LEAST_HEAVY_MISS, stats.heavyMissSeconds);
	// A clever head helps with whatever the perks have left to do.
	stats.shutterSeconds *= 1 - 0.02 * stepsOf(recruit.scores.intelligence);
	stats.pickupSeconds = math.max(MIN_ACTION_SECONDS, stats.pickupSeconds);
	stats.loadSeconds = math.max(MIN_ACTION_SECONDS, stats.loadSeconds);
	applyLimit(stats, recruit);
	return stats;
}
