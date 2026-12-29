/** One line telling a Boss what is worth doing next, for when no screen is open. */

import { leadsFor } from "shared/campaign/next";
import { FamilyState } from "shared/family/familyTypes";

export function nextStep(state: FamilyState): string {
	const { title, text } = leadsFor(state).main;
	return `${title}: ${text.sub(1, 1).lower()}${text.sub(2)}`;
}
