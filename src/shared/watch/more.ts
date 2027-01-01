/** What can make any watched place harder: two more people who walk somebody else's round the other way, or a gun for whoever runs it. */

import { Skills } from "shared/family/crewTraits";
import { GuardPlan, WatchPlan } from "shared/watch/plan";

const NAMES: ReadonlyArray<string> = ["Overtime Ollie", "Double-shift Dot"];

export function withMoreGuards(plan: WatchPlan): WatchPlan {
	// Somebody who stands still has nothing to walk, and a clerk is no guard.
	const rounds = plan.guards.filter((each) => each.round.size() > 1 && each.harmless !== true);
	const more = new Array<GuardPlan>();
	NAMES.forEach((name, index) => {
		const like = rounds[index % math.max(1, rounds.size())] as GuardPlan | undefined;
		if (like === undefined) return;
		const { round } = like;
		const count = round.size();
		// With one round for both of them, the second starts half of it later.
		const shift = index >= rounds.size() ? math.floor(count / 2) : 0;
		const back = round.map((_, step) => round[(count - 1 - step + shift) % count]);
		more.push({ ...like, name, chief: undefined, round: back });
	});
	return { ...plan, guards: [...plan.guards, ...more] };
}

/** Good enough to hit something with it. */
const ARMED: Skills = { level: 3, trait: "steady", specialty: "lookout", gun: "revolver", rounds: 3 };

export function withArmedChief(plan: WatchPlan): WatchPlan {
	return {
		...plan,
		guards: plan.guards.map((each) =>
			each.chief === true
				? {
						...each,
						health: undefined,
						skills: { ...(each.skills ?? ARMED), gun: ARMED.gun, rounds: ARMED.rounds },
					}
				: each,
		),
	};
}
