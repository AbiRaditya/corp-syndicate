/**
 * The road from the first job to the first rebuild, in order. The game only
 * counts how far people get, to see where the fun stops.
 */

import { FamilyState } from "shared/family/familyTypes";
import { holdsDistrict } from "shared/family/familyRules";

interface Milestone {
	readonly title: string;
	readonly reached: (state: FamilyState) => boolean;
}

export const MILESTONES: ReadonlyArray<Milestone> = [
	{ title: "Cleared the first job", reached: (s) => s.opened },
	{ title: "Hired both founders", reached: (s) => s.opened && s.freeHires === 0 },
	{
		title: "First investment or building",
		reached: (s) => s.recruits.some((r) => r.invested > 0) || s.built.garage === true,
	},
	{ title: "Took Garage Row", reached: (s) => s.areas["garage row"] === true },
	{
		title: "Took a second area",
		reached: (s) => s.areas["market square"] === true || s.areas["freight yard"] === true,
	},
	{
		title: "Took both middle areas",
		reached: (s) => s.areas["market square"] === true && s.areas["freight yard"] === true,
	},
	{ title: "Changed the defense", reached: (s) => s.plansPublished > 0 },
	{ title: "Took the whole district", reached: holdsDistrict },
	{ title: "First real raid", reached: (s) => s.reports.some((report) => report.role === "attacker") },
	{ title: "Raided by someone", reached: (s) => s.reports.some((report) => report.role === "defender") },
	{ title: "Rebuilt after a loss", reached: (s) => s.rebuilt },
];

/** Milestones reached since last time, as places in the list. */
export function newlyReached(state: FamilyState): Array<number> {
	const out = new Array<number>();
	MILESTONES.forEach(({ title, reached }, index) => {
		if (state.milestones[title] === true || !reached(state)) return;
		state.milestones[title] = true;
		out.push(index);
	});
	return out;
}
