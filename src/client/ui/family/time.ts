/** The server's clock, as the player's own local time. */

import { useEffect, useState } from "@rbxts/react";

const Workspace = game.GetService("Workspace");
const LOCALE = "en-us";

/** Server time, refreshed every second while something on screen counts down. */
export function useNow(ticking: boolean): number {
	const [now, setNow] = useState(() => Workspace.GetServerTimeNow());
	useEffect(() => {
		if (!ticking) return;
		setNow(Workspace.GetServerTimeNow());
		const thread = task.spawn(() => {
			while (true) {
				task.wait(1);
				setNow(Workspace.GetServerTimeNow());
			}
		});
		return () => task.cancel(thread);
	}, [ticking]);
	return now;
}

function inLocalTime(time: number, format: string): string {
	return DateTime.fromUnixTimestamp(math.floor(time)).FormatLocalTime(format, LOCALE);
}

/** "9:40 PM today" */
export function localDeadline(time: number, now: number): string {
	const sameDay = inLocalTime(time, "YYYYMMDD") === inLocalTime(now, "YYYYMMDD");
	return `${inLocalTime(time, "LT")} ${sameDay ? "today" : "tomorrow"}`;
}

/** "28 Dec 2026" */
export function localDate(time: number): string {
	return inLocalTime(time, "D MMM YYYY");
}
