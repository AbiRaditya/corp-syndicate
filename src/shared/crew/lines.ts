/** What people blurt out on the street. Short enough to read in a fight, and never twice in a row. */

import { Mood } from "shared/combat/moods";
import { TraitId } from "shared/family/familyTypes";

/** sees: a rival, for the first time in a while. fetches: off to get something. wins: a rival of theirs went down. */
export type Moment = "sees" | "fetches" | "wins";

export interface Outburst {
	readonly lines: ReadonlyArray<string>;
	readonly mood?: Mood;
	/** Off the ground for a moment. */
	readonly hops?: boolean;
}

export const OUTBURSTS: Partial<Record<TraitId, Partial<Record<Moment, Outburst>>>> = {
	hothead: {
		sees: { lines: ["Hey! You!", "That one's mine.", "Oh, NOW we're talking."] },
		wins: { lines: ["Next!", "Who else?"] },
	},
	loyal: { sees: { lines: ["Behind me, Boss.", "Not one step closer."] } },
	copycat: { fetches: { lines: ["Me too.", "If you're carrying, I'm carrying."] } },
	grudge: { wins: { lines: ["Now we're even.", "I never forget a face."] } },
	greedy: { fetches: { lines: ["That one looks expensive.", "Ooh. Shiny."] } },
	showoff: {
		sees: { lines: ["Watch this.", "Is everybody looking?"] },
		wins: { lines: ["Did you see that?", "Thank you, thank you."], mood: "cheering", hops: true },
	},
	scaredy: {
		sees: { lines: ["Eep!", "Nope. Nope nope nope.", "After you, Boss!"], mood: "startled", hops: true },
		fetches: { lines: ["I'll get it! Way over there!", "Fetching! Fetching is good!"] },
	},
	prankster: {
		sees: { lines: ["Shh...", "They never look behind them."], mood: "sneaking" },
		wins: { lines: ["Boo.", "Surprise!"] },
	},
	chatterbox: {
		sees: {
			lines: ["Rival! Over there! That one!", "I see one. Does everybody see one?", "Company! We have company!"],
		},
		fetches: { lines: ["I've got it. I'm getting it.", "Coming through, mind your toes."] },
		wins: { lines: ["And down they go!", "I saw the whole thing."] },
	},
	sleepyhead: { fetches: { lines: ["Fine... I'm up.", "*yawn* Which one?"] } },
};

/** Seconds before the same person speaks up again, and before anybody on that side does. */
export const SPEAKS_AGAIN = 14;
export const SIDE_SPEAKS_AGAIN = 3;
