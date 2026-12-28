/** "First Four": the founders' portrait, taken once and never retouched. */

import { FOUNDERS, MAX_LEVEL } from "shared/family/familyRules";
import { FamilyState, Founder } from "shared/family/familyTypes";

export interface Portrait {
	readonly people: ReadonlyArray<Founder>;
	/** All four have reached Capo, whatever became of them afterwards. */
	readonly gold: boolean;
}

function levelOf(state: FamilyState, id: number): number {
	const same = (each: { readonly id: number }) => each.id === id;
	return (state.recruits.find(same) ?? state.alumni.find(same) ?? state.graves.find(same))?.level ?? 0;
}

/** Missing until all four founders have been hired. */
export function portraitOf(state: FamilyState): Portrait | undefined {
	const { founders } = state;
	if (founders.size() < FOUNDERS) return undefined;
	return { people: founders, gold: founders.every((each) => levelOf(state, each.id) >= MAX_LEVEL) };
}
