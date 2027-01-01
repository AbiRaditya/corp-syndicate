/** Warnings about running out of money when somebody's life may depend on it. They never stop anyone. */

import { dollars, holdsDistrict, REVIVE_COST } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { hasBeenOut } from "shared/ui/nightText";

/** What it costs to bring back everybody who is waiting. */
function due(state: FamilyState): number {
	return state.recruits.filter((each) => each.fellAt !== undefined).size() * REVIVE_COST;
}

/**
 * What to say before paying this much, or undefined when there is nothing to
 * worry about. Nobody can die before their first night out, so it stays quiet until then.
 */
export function reviveWarning(state: FamilyState, price: number): string | undefined {
	const owed = due(state);
	if (!holdsDistrict(state) && !hasBeenOut(state) && owed === 0) return undefined;
	const needed = math.max(REVIVE_COST, owed);
	const left = state.cash - price;
	if (price <= 0 || left >= needed) return undefined;
	const who =
		owed > 0 ? `the ${dollars(owed)} your fallen need` : `the ${dollars(REVIVE_COST)} it takes to revive someone`;
	return `You'd have ${dollars(math.max(0, left))} left, ${dollars(needed - left)} short of ${who}`;
}
