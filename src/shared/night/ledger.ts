/** What the Ironvale Ledger writes about a raid. Whatever else happened that night, this is the news. */

import { Clipping } from "shared/jobs/deeds";
import { RivalId } from "shared/night/rivals";

/** "short": they got away, but not with enough to have beaten anybody. */
export type RaidNews = "beaten" | "short" | "caught";

const NEWS: Record<RivalId, Record<RaidNews, Clipping>> = {
	hale: {
		beaten: {
			headline: "TOW YARD TOWED",
			text: "Old Hale reports his cash missing and asks that nobody laugh. Somebody laughed.",
		},
		short: {
			headline: "HALE COUNTS TWICE",
			text: "Something is gone from the yard, but not enough to shout about. Hale shouted anyway.",
		},
		caught: {
			headline: "VISITORS LEAVE TOW YARD ON FOOT",
			text: "They came by car and went home lighter. Hale says the gate was open the whole time.",
		},
	},
	nico: {
		beaten: {
			headline: "THE CROWN SLIPS",
			text: "The top deck of the Crown Garage was emptied overnight. Nico says he meant to do that.",
		},
		short: {
			headline: "NICO STILL HAS MOST OF IT",
			text: "Guests left the Crown Garage in a hurry, and with less than they had hoped for.",
		},
		caught: {
			headline: "GARAGE KEEPS THE CHANGE",
			text: "A family walked down the ramp of the Crown last night, all the way, on foot. Nico waved.",
		},
	},
};

export function raidNews(rival: RivalId, news: RaidNews): Clipping {
	return NEWS[rival][news];
}
