/** Two more people on watch, for any place: they walk somebody else's round the other way. */

import { GuardPlan, WatchPlan } from "shared/watch/plan";

const NAMES: ReadonlyArray<string> = ["Overtime Ollie", "Double-shift Dot"];

export function withMoreGuards(plan: WatchPlan): WatchPlan {
	// Somebody who stands still has nothing to walk, and a clerk is no guard.
	const rounds = plan.guards.filter((each) => each.round.size() > 1 && each.harmless !== true);
	const more = new Array<GuardPlan>();
	NAMES.forEach((name, index) => {
		const like = rounds[index] as GuardPlan | undefined;
		if (like === undefined) return;
		const last = like.round.size() - 1;
		more.push({ ...like, name, round: like.round.map((_, step) => like.round[last - step]) });
	});
	return { ...plan, guards: [...plan.guards, ...more] };
}
