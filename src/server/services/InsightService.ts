/**
 * Numbers for finding out what is not fun: how far people get, how raids end
 * and which weapons and crews they use. Shown on the Creator Dashboard. Only
 * totals, never what anyone said or wrote.
 */

import { Family } from "server/services/FamilyService";
import { MILESTONES, newlyReached } from "shared/family/milestones";

const AnalyticsService = game.GetService("AnalyticsService");
const RunService = game.GetService("RunService");

/** Logging must never get in the way of playing. */
function log(send: () => void): void {
	if (RunService.IsStudio()) return;
	const [ok, problem] = pcall(send);
	if (!ok) warn(`[Insight] ${problem}`);
}

/** Note anything this family has just done for the first time. */
export function noteProgress(family: Family): void {
	if (family.gone) return;
	for (const index of newlyReached(family.state)) {
		log(() => AnalyticsService.LogOnboardingFunnelStepEvent(family.player, index + 1, MILESTONES[index].title));
	}
}

/** One thing that happened, optionally with a number such as seconds or dollars. */
export function note(family: Family, what: string, amount = 1): void {
	if (!family.gone) log(() => AnalyticsService.LogCustomEvent(family.player, what, amount));
}
