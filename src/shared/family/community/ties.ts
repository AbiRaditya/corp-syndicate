/** What a family has with other Bosses: kind words, a friendly rivalry, and jobs done together. */

import { FamilyState } from "shared/family/familyTypes";
import { Allied } from "shared/family/community/alliance";
import { CupCard } from "shared/family/community/cup";
import { ShowCard } from "shared/family/community/motorShow";
import { DAY_SECONDS } from "shared/family/community/weeks";

/** Written by us, so nobody ever has to read something nasty. */
export const COMPLIMENTS = [
	"Sharpest crew",
	"Best garage",
	"Finest pool hall",
	"Great sign",
	"Best dressed",
	"Nicest wall of photos",
	"Quiet neighborhood",
	"Wouldn't want to raid it",
] as const;

export interface Compliment {
	readonly which: number;
	readonly from: string;
	readonly fromId: number;
	readonly at: number;
}

/** Raids between two Bosses since they both agreed to count them. */
export interface Rivalry {
	readonly name: string;
	won: number;
	lost: number;
	readonly since: number;
}

/** The other family's card, framed after a raid that went well. */
export interface CallingCard {
	readonly rival: string;
	/** What happened, in a few words. */
	readonly score: string;
	readonly at: number;
}

export interface Social {
	/** Newest last. */
	compliments: Array<Compliment>;
	/** The Boss would rather have no visitors. */
	closed?: boolean;
	/** Visitors may walk through the quiet garden too. */
	garden?: boolean;
	rivalries: Record<string, Rivalry>;
	cards: Array<CallingCard>;
	/** Bosses they finished a joint job with. */
	partners: Array<number>;
	/** When five of them made a good neighbor. */
	neighborAt?: number;
	/** The alliance they are in. */
	allied?: Allied;
	/** Former allies, and until when the peace still holds. */
	apart: Record<string, number>;
	/** Alliance photos, one for each good week. */
	photos: Array<Photo>;
	/** This weekend at the Motor Show. */
	show?: ShowCard;
	/** One for every weekend with their car in it. */
	plaques: Array<Plaque>;
	/** Their place in the Ironvale Cup. */
	cup?: CupCard;
	/** Seasons they finished among the first ten. */
	cups: Array<{ readonly season: number; readonly place: number }>;
}

export interface Photo {
	readonly alliance: string;
	readonly at: number;
}
export interface Plaque {
	readonly week: number;
	readonly won?: boolean;
}

const COMPLIMENTS_KEPT = 20;
const CARDS_KEPT = 12;
export const NEIGHBORS = 5;

export function newSocial(): Social {
	return { compliments: [], rivalries: {}, cards: [], partners: [], apart: {}, photos: [], plaques: [], cups: [] };
}

/** One kind word a day from each visitor. Returns why not. */
export function praise(
	state: FamilyState,
	which: number,
	fromId: number,
	from: string,
	now: number,
): string | undefined {
	const { compliments } = state.social;
	if (COMPLIMENTS[which] === undefined) return "Pick one of the cards";
	if (compliments.some((each) => each.fromId === fromId && now - each.at < DAY_SECONDS))
		return "You already left one today";
	compliments.push({ which, from, fromId, at: now });
	if (compliments.size() > COMPLIMENTS_KEPT) compliments.remove(0);
	return undefined;
}

/** The kind word they got most often. */
export function bestKnownFor(state: FamilyState): string | undefined {
	const times = new Map<number, number>();
	let best: number | undefined;
	for (const { which } of state.social.compliments) {
		times.set(which, (times.get(which) ?? 0) + 1);
		if (best === undefined || times.get(which)! > times.get(best)!) best = which;
	}
	return best !== undefined ? COMPLIMENTS[best] : undefined;
}

// ── Rivalries ──────────────────────────────────────────────────────────────

export function rivalryWith(state: FamilyState, id: number): Rivalry | undefined {
	return state.social.rivalries[tostring(id)];
}

export function startRivalry(state: FamilyState, id: number, name: string, now: number): void {
	if (rivalryWith(state, id) === undefined)
		state.social.rivalries[tostring(id)] = { name, won: 0, lost: 0, since: now };
}

export function endRivalry(state: FamilyState, id: number): void {
	delete state.social.rivalries[tostring(id)];
}

export function recordLine({ won, lost }: Rivalry): string {
	if (won === lost) return `All square at ${won} each`;
	return won > lost ? `You lead ${won} to ${lost}` : `They lead ${lost} to ${won}`;
}

/** After a raid between two players that came to a fight. */
export function settleTies(
	state: FamilyState,
	raid: {
		readonly rivalId: number;
		readonly rival: string;
		readonly won: boolean;
		readonly score: string;
		readonly at: number;
	},
): void {
	const rivalry = rivalryWith(state, raid.rivalId);
	if (rivalry !== undefined) {
		if (raid.won) rivalry.won += 1;
		else rivalry.lost += 1;
	}
	if (!raid.won) return;
	const { cards } = state.social;
	cards.push({ rival: raid.rival, score: raid.score, at: raid.at });
	if (cards.size() > CARDS_KEPT) cards.remove(0);
}

// ── Good neighbors ─────────────────────────────────────────────────────────

/** Returns true when this one made it five. */
export function notePartner(state: FamilyState, id: number, now: number): boolean {
	const { social } = state;
	if (!social.partners.includes(id)) social.partners.push(id);
	if (social.neighborAt !== undefined || social.partners.size() < NEIGHBORS) return false;
	social.neighborAt = now;
	return true;
}
