/**
 * What a real raid costs, how the two sides compare, and what the neighbors
 * give a family that lost nothing. Numbers and worked examples from GDD v0.19.
 */

export const CRATE_VALUE = 100;
export const JEWELRY_VALUE = 250;

/** Percent of the haul for the Boss alone, then with one and with two recruits. */
const FEE_PERCENT = [10, 12, 15] as const;
export type CrewSize = 0 | 1 | 2;

const BOSS_POINTS = 10;
/** Even a brand new district gets a little for stopping rookies. */
const LEAST_DISTRICT_STRENGTH = 30;
const MOST_THREAT = 4 / 3;
const REWARD_SHARE = 0.05;
const MOST_BASE = 1500;
const GUARD_BONUS = 0.1;

export interface Haul {
	readonly cash: number;
	readonly crates: number;
	readonly jewelry: number;
}

export function valueOf(haul: Haul): number {
	return haul.cash + haul.crates * CRATE_VALUE + haul.jewelry * JEWELRY_VALUE;
}

/** Whole percentages of whole dollars, so rounding up never trips over a fraction. */
export function feeFor(maximum: number, crew: CrewSize): number {
	return math.ceil((maximum * FEE_PERCENT[crew]) / 100);
}

export interface Quote {
	readonly maximum: number;
	readonly vehicle: number;
	/** What each recruit adds. The lines always sum to the total. */
	readonly slots: ReadonlyArray<number>;
	readonly total: number;
	/** The most the family could be ahead afterwards. */
	readonly bestGain: number;
}

export function quoteFor(haul: Haul, crew: CrewSize): Quote {
	const maximum = valueOf(haul);
	const vehicle = feeFor(maximum, 0);
	const slots = new Array<number>();
	if (crew >= 1) slots.push(feeFor(maximum, 1) - vehicle);
	if (crew === 2) slots.push(feeFor(maximum, 2) - feeFor(maximum, 1));
	const total = feeFor(maximum, crew);
	return { maximum, vehicle, slots, total, bestGain: maximum - total };
}

/** Associate 5, Soldier 10, Veteran 15, Capo 20. */
export function rankPoints(level: number): number {
	if (level >= 7) return 20;
	if (level >= 4) return 15;
	return level >= 2 ? 10 : 5;
}

/** Only the people who came along count. */
export function attackStrength(crewLevels: ReadonlyArray<number>): number {
	let points = BOSS_POINTS;
	for (const level of crewLevels) points += rankPoints(level);
	return points;
}

/** The two highest ranks in the family, whatever they are doing today. Leave out the fallen. */
export function districtStrength(livingLevels: ReadonlyArray<number>): number {
	const points = livingLevels.map(rankPoints);
	points.sort((a, b) => a > b);
	return math.max(LEAST_DISTRICT_STRENGTH, BOSS_POINTS + (points[0] ?? 0) + (points[1] ?? 0));
}

export interface Collection {
	readonly base: number;
	readonly threat: number;
	readonly guards: number;
	readonly total: number;
}

/** What the block pools for a family that let nothing reach the van. */
export function collectionFor(
	protectedValue: number,
	attack: number,
	district: number,
	guardsStanding: number,
): Collection {
	const base = math.min(MOST_BASE, protectedValue * REWARD_SHARE);
	const threat = math.min(MOST_THREAT, (attack / district) ** 2);
	const guards = math.min(2, guardsStanding);
	// A hair is added so that exact dollars are not lost to floating point.
	const total = math.floor(base * threat * (1 + GUARD_BONUS * guards) + 1e-6);
	return { base, threat, guards, total };
}
