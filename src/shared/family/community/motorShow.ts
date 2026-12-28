/**
 * The weekend Motor Show: one car per family on Saturday, votes on Sunday,
 * with every name hidden. Nothing about it can be bought.
 */

import { WEEK_SECONDS, weekday, weekOf, weekStarts } from "shared/family/community/weeks";
import { Rng } from "shared/rng";

export const ON_BALLOT = 3;
export const BALLOTS = 5;
/** Fewer appearances than this say nothing about a car. */
export const FEWEST_SHOWN = 10;
const SATURDAY = 5;
const SUNDAY = 6;

export interface Entry {
	readonly id: number;
	readonly name: string;
	/** Style item ids. */
	readonly paint?: string;
	readonly pose?: string;
	shown: number;
	votes: number;
}

/** One weekend, shared by every server. */
export interface Show {
	readonly week: number;
	entries: Record<string, Entry>;
}

/** What a family remembers of this weekend. */
export interface ShowCard {
	week: number;
	entered?: boolean;
	/** Cars they have already seen on a ballot. */
	seen: Array<number>;
	ballots: number;
	/** On the ballot they are looking at now. */
	open?: Array<number>;
}

export type ShowPhase = "closed" | "entries" | "votes";

export function phaseOf(now: number): ShowPhase {
	const day = weekday(now);
	return day === SATURDAY ? "entries" : day === SUNDAY ? "votes" : "closed";
}

/** When the next part begins, in server time. */
export function nextPart(now: number): number {
	const monday = weekStarts(weekOf(now));
	const day = WEEK_SECONDS / 7;
	return monday + (weekday(now) < SATURDAY ? SATURDAY : weekday(now) + 1) * day;
}

export function newCard(now: number): ShowCard {
	return { week: weekOf(now), seen: [], ballots: 0 };
}

/** Returns why not. */
export function enter(
	show: Show,
	card: ShowCard,
	entry: Omit<Entry, "shown" | "votes">,
	now: number,
): string | undefined {
	if (phaseOf(now) !== "entries") return "Entries are open on Saturday";
	if (show.entries[tostring(entry.id)] !== undefined) return "Your car is in already";
	show.entries[tostring(entry.id)] = { ...entry, shown: 0, votes: 0 };
	card.entered = true;
	return undefined;
}

/** Three cars this family has not seen, the least shown first. Fewer than three means there is nothing to vote on. */
export function drawBallot(
	show: Show,
	card: ShowCard,
	voter: number,
	now: number,
	rng: Rng,
): ReadonlyArray<Entry> | string {
	if (phaseOf(now) !== "votes") return "Voting is on Sunday";
	if (card.ballots >= BALLOTS) return `That was your last ballot of ${BALLOTS}`;
	const fresh = new Array<{ readonly entry: Entry; readonly luck: number }>();
	for (const [, entry] of pairs(show.entries)) {
		if (entry.id !== voter && !card.seen.includes(entry.id)) fresh.push({ entry, luck: rng.nextNumber() });
	}
	if (fresh.size() < ON_BALLOT) return "You've seen every car there is";
	fresh.sort((a, b) => (a.entry.shown === b.entry.shown ? a.luck < b.luck : a.entry.shown < b.entry.shown));
	return fresh.filter((_, index) => index < ON_BALLOT).map(({ entry }) => entry);
}

/** Count the ballot. Looking at a car counts for all three, choosing it only for one. */
export function castBallot(show: Show, ballot: ReadonlyArray<number>, choice: number): boolean {
	if (!ballot.includes(choice)) return false;
	for (const id of ballot) {
		const entry = show.entries[tostring(id)];
		if (entry !== undefined) entry.shown += 1;
	}
	const chosen = show.entries[tostring(choice)];
	if (chosen !== undefined) chosen.votes += 1;
	return true;
}

/** The best share of votes, once everybody was seen often enough and nobody ties for first. */
export function winnerOf(show: Show): Entry | undefined {
	let best: Entry | undefined;
	let tied = false;
	for (const [, entry] of pairs(show.entries)) {
		if (entry.shown < FEWEST_SHOWN) return undefined;
		if (best === undefined) {
			best = entry;
			continue;
		}
		// Compared as fractions, so nothing is lost to rounding.
		const [mine, theirs] = [entry.votes * best.shown, best.votes * entry.shown];
		if (mine > theirs) {
			best = entry;
			tied = false;
		} else if (mine === theirs) tied = true;
	}
	return tied ? undefined : best;
}

/** What stands on the turntable when nobody has clearly won. */
export function finalists(show: Show, most = 3): ReadonlyArray<Entry> {
	const all = new Array<Entry>();
	for (const [, entry] of pairs(show.entries)) all.push(entry);
	const share = ({ votes, shown }: Entry) => (shown > 0 ? votes / shown : 0);
	all.sort((a, b) => (share(a) === share(b) ? a.id < b.id : share(a) > share(b)));
	return all.filter((_, index) => index < most);
}
