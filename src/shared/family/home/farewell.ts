/** Saying goodbye to someone who is not coming back. Once, and only if the Boss wants to. */

import { FamilyState, Memorial, Recruit } from "shared/family/familyTypes";
import { bondOf, closestTo } from "shared/family/home/bonds";
import { remember } from "shared/family/home/memories";
import { storyOf } from "shared/family/people/stories";

export interface Farewell {
	/** The recruit who speaks, or missing when it is the Boss. */
	readonly speaker?: number;
	readonly name: string;
	readonly line: string;
	readonly answers: readonly [string, string];
}

/** The latest person nobody has said goodbye to yet. */
export function waitingFarewell(state: FamilyState): Memorial | undefined {
	return state.graves.find((each) => each.farewell === true);
}

function first(name: string): string {
	return name.split(" ")[0];
}

/** Someone close who is here and well. A stranger never pretends. */
export function speakerFor(state: FamilyState, grave: Memorial): Recruit | undefined {
	const here = state.recruits.filter((each) => each.fellAt === undefined && each.injury === 0);
	return closestTo(state, grave.id, here);
}

export function farewellFor(state: FamilyState, grave: Memorial): Farewell {
	const { habit, object } = storyOf(grave.story);
	const who = first(grave.name);
	const answers = [`Leave ${object} on the stone`, "Stand quietly"] as const;
	const speaker = speakerFor(state, grave);
	if (speaker === undefined) {
		return {
			name: "You",
			line: `Nobody says much. ${grave.memory}. That was ${who}. You brought ${object}.`,
			answers,
		};
	}
	const bond = bondOf(state, speaker.id, grave.id);
	const carried = (bond?.saves[tostring(grave.id)] ?? 0) > 0;
	const taught = bond?.mentor === grave.id;
	const opening = carried
		? `${who} came back for me once. I keep thinking it should have been my turn.`
		: taught
			? `Everything I know about this, ${who} told me twice.`
			: `${who} and I had an arrangement. We never said what it was.`;
	return {
		speaker: speaker.id,
		name: speaker.name,
		line: `${opening} You know ${who} ${habit}. I caught myself doing it this morning.`,
		answers,
	};
}

/** Whatever the Boss chose, it is over, and the keepsake stays. */
export function finishFarewell(state: FamilyState, grave: Memorial, now: number): string {
	const index = state.graves.findIndex((each) => each === grave);
	const speaker = speakerFor(state, grave);
	if (index !== -1) state.graves[index] = { ...grave, farewell: undefined, keepsake: storyOf(grave.story).object };
	if (speaker !== undefined) {
		remember(speaker, {
			kind: "home",
			text: `Spoke at ${grave.name}'s farewell`,
			at: now,
			from: `farewell ${grave.id}`,
		});
	}
	return speaker !== undefined
		? "Thanks for coming. They'd have made a joke by now."
		: "The gate closes softly behind you.";
}

/** Which stones line the path. The rest stand behind them, and all of them are in the register. */
export function togglePath(state: FamilyState, id: number): string | undefined {
	const index = state.graves.findIndex((each) => each.id === id);
	if (index === -1) return "Nobody by that name is here";
	const grave = state.graves[index];
	const onPath = state.graves.filter((each) => each.onPath === true).size();
	if (grave.onPath !== true && onPath >= PATH_STONES) return `The path has room for ${PATH_STONES} stones`;
	state.graves[index] = { ...grave, onPath: grave.onPath === true ? undefined : true };
	return undefined;
}
export const PATH_STONES = 5;

/** Chosen ones first, then the newest. */
export function stonesInOrder(graves: ReadonlyArray<Memorial>): Array<Memorial> {
	const chosen = graves.filter((each) => each.onPath === true);
	const others = graves.filter((each) => each.onPath !== true);
	return [...chosen, ...others.map((_, index) => others[others.size() - 1 - index])];
}
