/**
 * How a job went, and what is left of it: how much noise there was, what the
 * Boss decided about somebody, and what the Ironvale Ledger writes next day.
 */

/** Counted while it runs. None of it changes the pay. */
export interface Tally {
	/** The whole place knew. */
	readonly loud: boolean;
	/** How often somebody came to look. */
	readonly noticed: number;
	readonly asleep: number;
	readonly beaten: number;
	readonly shots: number;
}

export const QUIET: Tally = { loud: false, noticed: 0, asleep: 0, beaten: 0, shots: 0 };

/** Cut out of the paper and kept with the report. */
export interface Clipping {
	readonly headline: string;
	readonly text: string;
}

/** What one job hands over when it is done. */
export interface Aftermath {
	/** What was decided, by a short name. Remembered for good, the last time counts. */
	readonly deed?: string;
	readonly clipping?: Clipping;
}

export type Manner = "ghost" | "quiet" | "loud" | "gunfire";

/** In one word, for whoever has to write a line about it. */
export function mannerOf({ loud, noticed, shots }: Tally): Manner {
	if (shots > 0) return "gunfire";
	if (loud) return "loud";
	return noticed === 0 ? "ghost" : "quiet";
}

/** For anything the Ledger has nothing of its own to say about. */
export function plainClipping(success: boolean, hurt: boolean): Clipping {
	if (!success)
		return {
			headline: "NOTHING HAPPENED LAST NIGHT",
			text: "So says everybody we asked. Two of them were limping.",
		};
	if (hurt)
		return {
			headline: "A ROUGH NIGHT FOR SOMEBODY",
			text: "The clinic on the corner kept its lights on until morning and would not say for whom.",
		};
	return {
		headline: "QUIET NIGHT, SAY NEIGHBORS",
		text: "A car was seen leaving at a perfectly normal speed. Nobody could say whose it was.",
	};
}
