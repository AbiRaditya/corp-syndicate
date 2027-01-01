/** What is worth a Boss's time at home, as a few short lines. The most pressing one comes first. */

import { capacity, isHealthy } from "shared/family/familyRules";
import { firstName } from "shared/family/familyText";
import { FamilyState } from "shared/family/familyTypes";
import { isReady } from "shared/family/home/goals";
import { hasDecision } from "shared/family/home/talk";
import { workOf } from "shared/family/projects";

export type ErrandPage = "person" | "clinic" | "house" | "hire" | "district";

export interface Errand {
	/** A few words that stand alone. */
	readonly title: string;
	readonly page: ErrandPage;
	readonly about?: string | number;
	/** Somebody's time is running out, and this is when it began. */
	readonly since?: number;
}

/** More than this is a list, and nobody reads a list. */
export const MOST_ERRANDS = 3;

export function errandsOf(state: FamilyState): ReadonlyArray<Errand> {
	const { recruits, works } = state;
	const out = new Array<Errand>();
	for (const { fellAt, id, name } of recruits)
		if (fellAt !== undefined)
			out.push({ title: `Save ${firstName(name)}`, page: "person", about: id, since: fellAt });
	const well = recruits.filter((each) => each.fellAt === undefined);
	const promoted = well.find((each) => each.points > 0 || isReady(state, each));
	if (promoted !== undefined)
		out.push({ title: `Promote ${firstName(promoted.name)}`, page: "person", about: `${promoted.id} promote` });
	const asking = well.find((each) => each !== promoted && hasDecision(state, each));
	if (asking !== undefined)
		out.push({ title: `Hear ${firstName(asking.name)} out`, page: "person", about: asking.id });
	const patient = well.find((each) => !isHealthy(each) && each.injury >= 2 && each.revived !== true);
	if (patient !== undefined && state.treatment && state.built.clinic === true)
		out.push({ title: `Treat ${firstName(patient.name)}`, page: "clinic" });
	if (state.opened && state.house === undefined) out.push({ title: "Name the family", page: "house" });
	if (recruits.size() < capacity(state)) out.push({ title: "Hire somebody", page: "hire" });
	const { construction } = works;
	out.push({
		title:
			construction === undefined
				? "Build something"
				: `Building ${construction.done}/${workOf(state, construction.what)}`,
		page: "district",
		about: "facilities",
	});
	out.push({ title: "Check the guards", page: "district", about: "people" });
	return out.filter((_, index) => index < MOST_ERRANDS);
}
