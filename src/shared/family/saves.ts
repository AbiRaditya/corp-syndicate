/**
 * Bringing an older save up to date. To change what is saved: raise
 * SAVE_VERSION and add one step at the end of STEPS. A new field with a plain
 * starting value only has to be in blankFamily or freshStart.
 */

import { blankFamily, freshStart, SAVE_VERSION } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { tokenNeeds } from "shared/family/gear";
import { newWorks } from "shared/family/projects";

/** The first step takes a save from version 1 to 2, the next from 2 to 3, and so on. Never change one that has shipped. */
const STEPS: ReadonlyArray<(state: FamilyState) => void> = [
	(state) => {
		if ((state as Partial<FamilyState>).works !== undefined) return;
		state.works = newWorks();
		// Rosa had already left them the token, so she keeps her word.
		if (state.metNell === true || tokenNeeds(state).size() === 0) state.works.agreements.introduction = true;
	},
	// Version 3 is the first in which every field is certain to be there. See fillIn.
	() => {},
];

type Fields = Record<string, unknown>;

/** Add what is missing and leave alone what is there. */
function fillIn(target: Fields, fresh: Fields): void {
	for (const [key, value] of pairs(fresh)) if (target[key] === undefined) target[key] = value;
}

/** Nothing that was already earned has to be earned again. Safe to run on every load. */
export function bringUpToDate(state: FamilyState): void {
	const save = state as unknown as Fields;
	const blank = blankFamily(state.name) as unknown as Fields;
	const saved = typeIs(save.version, "number") ? save.version : 1;
	for (let version = math.max(1, saved); version < SAVE_VERSION; version++) STEPS[version - 1](state);
	fillIn(save, blank);
	for (const part of ["style", "ammo", "raid", "social", "purse", "works"])
		fillIn(save[part] as Fields, blank[part] as Fields);
	for (const recruit of state.recruits) fillIn(recruit as unknown as Fields, freshStart() as unknown as Fields);
	state.version = SAVE_VERSION;
}

/** How many steps there have to be. */
export const STEP_COUNT = STEPS.size();
