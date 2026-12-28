/**
 * The Five Families: up to five families who do jobs together. It gives nobody
 * more raids, stronger walls or anyone else's cash. Three joint jobs in one
 * week make a dated photo for everyone who took part.
 */

import { DAY_SECONDS, weekOf } from "shared/family/community/weeks";

export const MOST_MEMBERS = 5;
export const PHOTO_JOBS = 3;
/** After leaving, neither side can raid the other for this long. */
export const APART_SECONDS = DAY_SECONDS;

export const ALLIANCE_NAMES = [
	"The Long Table",
	"The Night Shift",
	"The Brass Bell",
	"The Lucky Corner",
	"The Umbrella Club",
	"The Last Tram",
	"The Quiet Street",
	"The Sunday Suit",
] as const;

export interface Member {
	readonly id: number;
	readonly name: string;
	readonly joinedAt: number;
}

export interface Clear {
	readonly job: string;
	readonly families: ReadonlyArray<number>;
}

/** Shared by every server. */
export interface Alliance {
	readonly id: string;
	readonly name: string;
	/** Longest-serving first. */
	members: Array<Member>;
	leader: number;
	week: number;
	clears: Array<Clear>;
	/** This week's photo has been taken. */
	photo?: { readonly at: number; readonly families: ReadonlyArray<number> };
}

export function found(
	id: string,
	name: string,
	founder: { readonly id: number; readonly name: string },
	now: number,
): Alliance {
	return {
		id,
		name,
		members: [{ ...founder, joinedAt: now }],
		leader: founder.id,
		week: weekOf(now),
		clears: [],
	};
}

export function isMember(alliance: Alliance, id: number): boolean {
	return alliance.members.some((each) => each.id === id);
}

/** Everything starts over on Monday. */
export function turnWeek(alliance: Alliance, now: number): void {
	const week = weekOf(now);
	if (week === alliance.week) return;
	alliance.week = week;
	alliance.clears = [];
	alliance.photo = undefined;
}

/** Returns why not. */
export function join(
	alliance: Alliance,
	who: { readonly id: number; readonly name: string },
	now: number,
): string | undefined {
	if (isMember(alliance, who.id)) return "They're already in it";
	if (alliance.members.size() >= MOST_MEMBERS) return "All five seats are taken";
	alliance.members.push({ ...who, joinedAt: now });
	return undefined;
}

/** Whoever has been there longest takes over from a leader who goes. Returns false when nobody is left. */
export function leave(alliance: Alliance, id: number): boolean {
	alliance.members = alliance.members.filter((each) => each.id !== id);
	if (alliance.members.size() === 0) return false;
	if (alliance.leader === id) {
		let eldest = alliance.members[0];
		for (const each of alliance.members) if (each.joinedAt < eldest.joinedAt) eldest = each;
		alliance.leader = eldest.id;
	}
	return true;
}

/** A joint job that paid. Returns who gets the photo when this one made it three. */
export function noteClear(alliance: Alliance, clear: Clear, now: number): ReadonlyArray<number> | undefined {
	turnWeek(alliance, now);
	const ours = clear.families.filter((id) => isMember(alliance, id));
	if (ours.size() < 2 || alliance.clears.some((each) => each.job === clear.job)) return undefined;
	alliance.clears.push({ job: clear.job, families: ours });
	if (alliance.photo !== undefined || alliance.clears.size() < PHOTO_JOBS) return undefined;
	const families = new Array<number>();
	for (const each of alliance.clears) for (const id of each.families) if (!families.includes(id)) families.push(id);
	alliance.photo = { at: now, families };
	return families;
}

/** What a family itself remembers. */
export interface Allied {
	readonly id: string;
	/** Everyone in it, the last time anyone looked. */
	members: Array<number>;
}

/** Why they cannot be raided, or undefined when they can. */
export function peaceWith(
	{ allied, apart }: { readonly allied?: Allied; readonly apart: Record<string, number> },
	id: number,
	now: number,
): string | undefined {
	if (allied?.members.includes(id)) return "They're in your alliance";
	return (apart[tostring(id)] ?? 0) > now ? "You were allies until yesterday" : undefined;
}
