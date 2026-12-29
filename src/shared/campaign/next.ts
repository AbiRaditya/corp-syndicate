/** The next thing worth doing, as something a button can carry out. */

import { nextInChapter, phaseOf, Target, TARGETS } from "shared/campaign/chapters";
import { FamilyState } from "shared/family/familyTypes";
import { ManageRequest } from "shared/family/messages";

export interface NextStep {
	readonly title: string;
	readonly text: string;
	/** On the button. */
	readonly action: string;
	/** Undefined when it only opens the plan for a fight. */
	readonly request?: ManageRequest;
	readonly area?: Target;
}

/** What comes next in one area's story. */
export function nextStepIn(state: FamilyState, area: Target): NextStep | undefined {
	const coming = nextInChapter(state, area);
	if (coming === undefined) return undefined;
	const plan = phaseOf(state, area) === "prepare";
	return { ...coming, area, request: plan ? undefined : { kind: "chapter", area } };
}

/** After a fight: the same one again, or the next area with a story to follow. */
export function leadAfter(state: FamilyState, area: Target): NextStep | undefined {
	const here = nextStepIn(state, area);
	if (here !== undefined) return here;
	for (const other of TARGETS) {
		const lead = nextStepIn(state, other);
		if (lead !== undefined) return lead;
	}
	return undefined;
}
