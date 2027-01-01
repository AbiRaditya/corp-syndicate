/** The pages about the family's people, in the same order everywhere. */

import { TabId } from "client/ui/family/desk";
import { View } from "client/ui/family/Page";
import { waitingPromotions } from "shared/family/familyText";
import { FamilyState } from "shared/family/familyTypes";

export function familyViews(state: FamilyState): ReadonlyArray<View> {
	const hurt = state.recruits.some((each) => each.fellAt === undefined && each.injury > 0);
	const views: Array<View & { readonly id: TabId }> = [
		{ id: "family", title: "Everybody", mark: waitingPromotions(state).size() > 0 },
		{ id: "hire", title: "New people", mark: state.freeHires > 0 && state.candidates.size() > 0 },
		{ id: "business", title: "Businesses" },
	];
	if (state.built.clinic === true || hurt) views.push({ id: "clinic", title: "Clinic", mark: hurt });
	views.push({ id: "history", title: "Album" }, { id: "memorial", title: "Memorial" });
	return views;
}
