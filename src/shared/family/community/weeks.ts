/** Weeks start on Monday at midnight UTC, for everyone at once. */

export const DAY_SECONDS = 24 * 60 * 60;
export const WEEK_SECONDS = 7 * DAY_SECONDS;
/** 1 January 1970 was a Thursday. */
const FIRST_MONDAY = 4 * DAY_SECONDS;

export function weekOf(now: number): number {
	return math.floor((now - FIRST_MONDAY) / WEEK_SECONDS);
}

export function weekStarts(week: number): number {
	return FIRST_MONDAY + week * WEEK_SECONDS;
}

/** 0 is Monday, 5 is Saturday, 6 is Sunday. */
export function weekday(now: number): number {
	return math.floor((now - weekStarts(weekOf(now))) / DAY_SECONDS);
}
