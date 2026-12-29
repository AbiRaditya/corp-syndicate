/**
 * The story of taking the district, one chapter to an area: look around, do
 * somebody a favor, find a trick, plan, and face whoever runs the place.
 * Every step is saved, and only the last one wins the area.
 */

import { openAreas, titleCase } from "shared/family/familyRules";
import { Area, ChapterRecord, ChapterStep, FamilyState } from "shared/family/familyTypes";

export type Target = Exclude<Area, "pool hall">;
/** Areas in the order the city map shows them. */
export const TARGETS: ReadonlyArray<Target> = ["garage row", "market square", "freight yard", "viaduct crossing"];

export type Phase = "locked" | ChapterStep | "owned";

export interface Tactic {
	readonly id: string;
	readonly title: string;
	readonly text: string;
}

export interface Favor {
	readonly title: string;
	/** Whose favor it is. */
	readonly client: string;
	/** Only decides the pay. Nobody has to take that long. */
	readonly minutes: number;
	readonly pay: { readonly cash: number; readonly crates: number };
	readonly text: string;
}

export interface Chapter {
	readonly title: string;
	readonly rival: string;
	readonly crew: string;
	/** What Rosa says when the lead comes up. */
	readonly lead: string;
	readonly scout: { readonly title: string; readonly text: string };
	readonly favor: Favor;
	readonly disrupt: { readonly title: string; readonly text: string };
	readonly tactics: readonly [Tactic, Tactic];
	readonly showdown: { readonly title: string; readonly text: string };
	/** What there is to see on the street afterwards. */
	readonly reopened: string;
	readonly gain: string;
}

export const CHAPTERS: Record<Target, Chapter> = {
	"garage row": {
		title: "The spare key",
		rival: "Bruno “Clockwork” Rourke",
		crew: "the Pit Crew",
		lead: "None of these keys fit my garage anymore. Bruno keeps the real ones. Find out where.",
		scout: { title: "Scout the shift", text: "Watch the tow truck and mark the booth that gets the keys" },
		favor: {
			title: "Last Car Out",
			client: "Rosa",
			minutes: 4,
			pay: { cash: 600, crates: 2 },
			text: "A customer's car has no engine. Turn it between the bays and roll it out before the shutters close",
		},
		disrupt: { title: "Break the routine", text: "Wire up the shift bell, then try the bell and the lift" },
		tactics: [
			{
				id: "bell",
				title: "Ring the false bell",
				text: "Bruno leaves the booth to check the clock at the start",
			},
			{ id: "lift", title: "Raise the lift", text: "Opens a hidden way from the booth back to the shutter" },
		],
		showdown: { title: "Face Bruno", text: "Take the booth keys and open the main shutter" },
		reopened: "Rosa's garage is open again, and the customer's car is out on the street.",
		gain: "The garage and two road barriers",
	},
	"market square": {
		title: "Right of way",
		rival: "Celia “Sunday” Pike",
		crew: "the Stallholders",
		lead: "The clinic's van never gets across the market. Celia decides who may pass.",
		scout: { title: "Scout the crossing", text: "Watch the van and mark the crossing where it gets stuck" },
		favor: {
			title: "Before the Rain",
			client: "The vendors",
			minutes: 5,
			pay: { cash: 750, crates: 3 },
			text: "Stretch the canopies from roof to roof before the rain comes down on the market",
		},
		disrupt: {
			title: "Turn the market around",
			text: "Push two carts through the aisles and choose where they stand",
		},
		tactics: [
			{ id: "square", title: "Fill the square", text: "Both sentries start at the front, away from the gate" },
			{ id: "corridor", title: "Shelter the lane", text: "A row of carts hides you beside the van" },
		],
		showdown: { title: "Face Celia", text: "Open both gates and see the clinic's van through" },
		reopened: "The barricades are gone and the clinic's van drives through the square.",
		gain: "The clinic and the boxing gym",
	},
	"freight yard": {
		title: "The wrong manifest",
		rival: "Otis “Tally” Keene",
		crew: "the Night Shift",
		lead: "Whole shipments vanish on paper. Otis writes the paper.",
		scout: { title: "Scout the freight", text: "Match the torn labels and mark the two real docks" },
		favor: {
			title: "Swing Shift",
			client: "The crane crew",
			minutes: 5,
			pay: { cash: 750, crates: 3 },
			text: "Swing a platform from the crane, catch two stranded tool carts and set them on the repair track",
		},
		disrupt: { title: "Rewrite the dispatch", text: "Set the switches and send the empty trolley to a siding" },
		tactics: [
			{ id: "lamp", title: "Light the wrong dock", text: "Otis waits at an empty dock until your first pickup" },
			{ id: "bridge", title: "Park the trolley", text: "A way straight through the freight cars to the truck" },
		],
		showdown: { title: "Face Otis", text: "Bring both marked cases to the truck" },
		reopened: "The loading docks are yours, and the lost deliveries are on their way.",
		gain: "The warehouse and the freight fence",
	},
	"viaduct crossing": {
		title: "The last collection",
		rival: "Silas Voss",
		crew: "the Tollmen",
		lead: "The same address on every bill, under the viaduct. Silas wants your ledger.",
		scout: { title: "Scout your own streets", text: "Race a runner to the van and mark the gap in your defense" },
		favor: {
			title: "Keep the Lights On",
			client: "Bell Street",
			minutes: 6,
			pay: { cash: 900, crates: 3 },
			text: "Run the switchboard in a blackout and light the way home for the repair cart",
		},
		disrupt: { title: "Spoil the rehearsal", text: "Catch the spotter's last chalk mark, then choose a signal" },
		tactics: [
			{ id: "bell", title: "The shop bell", text: "Shows for 3 seconds where the ledger was picked up" },
			{ id: "light", title: "The garage light", text: "Flashes 5 seconds before the second pair moves" },
		],
		showdown: { title: "The last stand", text: "Keep the ledger in your district for 90 seconds" },
		reopened: "Silas's toll board is gone. Your sign hangs over the crossing.",
		gain: "The observation post, and raids in both directions",
	},
};

export function isTarget(area: unknown): area is Target {
	return CHAPTERS[area as Target] !== undefined;
}

function record(state: FamilyState, area: Target): ChapterRecord {
	const known = state.chapters[area];
	if (known !== undefined) return known;
	const fresh: ChapterRecord = { step: "scout" };
	state.chapters[area] = fresh;
	return fresh;
}

export function phaseOf(state: FamilyState, area: Target): Phase {
	if (state.areas[area] === true) return "owned";
	if (!openAreas(state).includes(area)) return "locked";
	return state.chapters[area]?.step ?? "scout";
}

/** What was found out, and by whom. */
export interface Findings {
	readonly tactic?: string;
	readonly gap?: string;
}

/** One safe scene is done. Anything found out of turn is ignored. */
export function discover(state: FamilyState, area: Target, step: "scout" | "disrupt", found: Findings = {}): boolean {
	if (phaseOf(state, area) !== step) return false;
	const chapter = record(state, area);
	if (found.gap !== undefined) chapter.gap = found.gap;
	if (step === "disrupt") chapter.tactic = tacticOf(area, found.tactic)?.id ?? CHAPTERS[area].tactics[0].id;
	chapter.step = step === "scout" ? "favor" : "prepare";
	return true;
}

/** A favor pays once in a family's life, whatever the attempt was called. Returns whether this was it. */
export function returnFavor(state: FamilyState, area: Target, helper: number | undefined): boolean {
	if (phaseOf(state, area) !== "favor") return false;
	const chapter = record(state, area);
	chapter.step = "disrupt";
	chapter.helper = helper;
	return true;
}

export function tacticOf(area: Target, id: string | undefined): Tactic | undefined {
	return CHAPTERS[area].tactics.find((each) => each.id === id);
}

/** Changing plans is free until the fight begins. */
export function chooseTactic(state: FamilyState, area: Target, id: string): string | undefined {
	if (phaseOf(state, area) !== "prepare") return "Not now";
	if (tacticOf(area, id) === undefined) return "Not now";
	record(state, area).tactic = id;
	return undefined;
}

/** What to do about an area now, for a button or a card. */
export function nextInChapter(
	state: FamilyState,
	area: Target,
): { readonly title: string; readonly text: string; readonly action: string } | undefined {
	const phase = phaseOf(state, area);
	const { scout, favor, disrupt, showdown } = CHAPTERS[area];
	if (phase === "scout") return { ...scout, action: "Go and look" };
	if (phase === "favor") return { title: favor.title, text: favor.text, action: "Help out" };
	if (phase === "disrupt") return { ...disrupt, action: "Go there" };
	if (phase === "prepare") return { ...showdown, action: "Plan the fight" };
	return undefined;
}

/** Why a chapter can't be played yet, as the next thing to do. */
export function chapterLock(state: FamilyState, area: Target): string | undefined {
	if (phaseOf(state, area) !== "locked") return undefined;
	if (!state.opened) return "Finish your first Payroll Run";
	if (state.freeHires > 0) return "Hire your two free founders";
	if (area !== "garage row" && state.areas["garage row"] !== true) return "Take Garage Row first";
	const missing = (["market square", "freight yard"] as const).find((each) => state.areas[each] !== true);
	return missing !== undefined ? `Take ${titleCase(missing)} first` : undefined;
}
