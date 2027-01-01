/**
 * Bringing an older save up to date. To change what is saved: raise
 * SAVE_VERSION and add one step at the end of STEPS. A new field with a plain
 * starting value only has to be in blankFamily or freshStart.
 */

import { blankFamily, freshStart, SAVE_VERSION } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { tokenNeeds } from "shared/family/gear";
import { faceFor } from "shared/family/people/looks";
import { modernize } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";
import { newWorks } from "shared/family/projects";
import { oldCuttings } from "shared/jobs/cuttings";

/** Anybody in a save, whatever became of them. */
interface Dated {
	readonly name: string;
	readonly age?: number;
	face?: string;
	outfit?: object;
	wardrobe?: Record<string, object>;
}
const MIDDLE_AGE = 40;
/** The same name always gives the same face. */
function seedOf(name: string): number {
	let seed = 7;
	for (const [code] of utf8.codes(name)) seed = (seed * 31 + code) % 1_000_003;
	return seed * 7919;
}

/** From the clothes of 1998 to those of 1950. */
function dressAnew(person: Dated, recruits: ReadonlyArray<Dated>, faces: Array<string>): void {
	const { name, age = MIDDLE_AGE, outfit, wardrobe } = person;
	if (outfit !== undefined) person.outfit = modernize(outfit);
	if (wardrobe !== undefined)
		for (const look of ["original", "home", "field", "strip"]) wardrobe[look] = modernize(wardrobe[look]);
	// A founder in an old photograph is the same person as the member they became.
	const same = recruits.find((each) => each.name === name)?.face;
	const face = person.face ?? same ?? faceFor(name, age, faces, new Rng(seedOf(name)));
	person.face = face;
	faces.push(face);
}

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
	// Ironvale moved to 1950. Everybody keeps the nearest thing to what they wore, and gets a face for good.
	(state) => {
		const faces = new Array<string>();
		// Lists that came later than the save are still missing here.
		const {
			recruits = [],
			candidates = [],
			founders = [],
			graves = [],
			alumni = [],
		} = state as Partial<FamilyState>;
		for (const list of [recruits, candidates, founders, graves, alumni] as ReadonlyArray<ReadonlyArray<Dated>>)
			for (const person of list)
				dressAnew(person, recruits as ReadonlyArray<unknown> as ReadonlyArray<Dated>, faces);
	},
	// The Ledger is kept from now on. A family that has been about for a while was in it before.
	(state) => {
		if ((state as Partial<FamilyState>).cuttings === undefined) state.cuttings = oldCuttings(state.opened === true);
	},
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
