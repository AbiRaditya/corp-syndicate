/** The Ironvale Cup: four weeks of raids between players, counted fairly. Closed until enough of them play. */

import { DAY_SECONDS, WEEK_SECONDS, weekOf, weekStarts } from "shared/family/community/weeks";

/** Turned on once there are enough families to make ten places mean something. */
export const CUP_OPEN = false;
export const CUP_WEEKS = 4;
export const CUP_START = 1000;
export const CUP_POINTS = 10;
export const CUP_PLACES = 10;
export const CUP_RIVALS = 10;

export interface CupCard {
	season: number;
	points: number;
	/** Different rivals they had a rated raid with. */
	rivals: Array<number>;
	/** The last day each pair was rated, by rival. */
	rated: Record<string, number>;
	/** When they reached the points they have now. */
	at: number;
}

export function seasonOf(now: number): number {
	return math.floor(weekOf(now) / CUP_WEEKS);
}
export function seasonEnds(season: number): number {
	return weekStarts((season + 1) * CUP_WEEKS);
}
export function newCupCard(now: number): CupCard {
	return { season: seasonOf(now), points: CUP_START, rivals: [], rated: {}, at: now };
}

export interface RatedRaid {
	readonly rivalId: number;
	readonly won: boolean;
	/** Revenge, practice and arranged raids are only for the two of them. */
	readonly counts: boolean;
	readonly at: number;
}

/** Only the first ordinary raid between a pair each day is worth anything. Returns whether it counted. */
export function rate(card: CupCard, { rivalId, won, counts, at }: RatedRaid): boolean {
	if (seasonOf(at) !== card.season) {
		const fresh = newCupCard(at);
		card.season = fresh.season;
		card.points = fresh.points;
		card.rivals = fresh.rivals;
		card.rated = fresh.rated;
	}
	const day = math.floor(at / DAY_SECONDS);
	const key = tostring(rivalId);
	if (!counts || card.rated[key] === day) return false;
	card.rated[key] = day;
	if (!card.rivals.includes(rivalId)) card.rivals.push(rivalId);
	card.points += won ? CUP_POINTS : -CUP_POINTS;
	card.at = at;
	return true;
}

export interface Standing extends CupCard {
	readonly id: number;
	readonly name: string;
}

/** Points, then different rivals, then who got there first. Nobody places without ten rivals. */
export function rank(standings: ReadonlyArray<Standing>): ReadonlyArray<Standing> {
	const able = standings.filter((each) => each.rivals.size() >= CUP_RIVALS);
	able.sort((a, b) => {
		if (a.points !== b.points) return a.points > b.points;
		if (a.rivals.size() !== b.rivals.size()) return a.rivals.size() > b.rivals.size();
		return a.at < b.at;
	});
	return able.filter((_, index) => index < CUP_PLACES);
}

export const SEASON_SECONDS = CUP_WEEKS * WEEK_SECONDS;
