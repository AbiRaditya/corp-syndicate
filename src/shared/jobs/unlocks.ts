/** What still stands between a family and a job. */

import { FamilyState } from "shared/family/familyTypes";
import { rankOf, titleCase, VETERAN_LEVEL } from "shared/family/familyRules";
import { isReleased, JOB_ORDER, JobId, JOBS } from "shared/jobs/catalog";

/** Built, but not part of this round. */
export const LATER_ROUND = "Opens in a later round";

/** Everything missing, as things to do. Empty when the job can start. */
export function jobLocks(state: FamilyState, job: JobId): Array<string> {
	const { after, area, founders, highRisk } = JOBS[job];
	const locks = new Array<string>();
	if (!isReleased(job, state.everything)) return [LATER_ROUND];
	if (founders === true && (!state.opened || state.freeHires > 0)) {
		locks.push(state.opened ? "Hire your two free founders" : `Finish your first ${JOBS.payroll.title}`);
	}
	for (const id of after ?? []) if (state.cleared[id] !== true) locks.push(`Clear ${JOBS[id].title}`);
	if (area !== undefined && state.areas[area] !== true) locks.push(`Take ${titleCase(area)}`);
	if (highRisk !== true) return locks;

	let best = 0;
	for (const recruit of state.recruits) best = math.max(best, recruit.level);
	if (best < VETERAN_LEVEL) {
		locks.push(`Someone has to reach ${rankOf(VETERAN_LEVEL)}, level ${VETERAN_LEVEL}. Your best is level ${best}`);
	}
	if (state.rescueLesson) return locks;
	const lesson = "a short rescue lesson";
	locks.push(
		best < VETERAN_LEVEL ? `Then ${lesson} follows` : `Your next Payroll Run includes ${lesson}. Finish that first`,
	);
	return locks;
}

/** What rings at the pool hall. Jobs that aren't ready to play stay off the board. */
export function board(everything = false): ReadonlyArray<JobId> {
	return JOB_ORDER.filter((job) => isReleased(job, everything));
}

/** Clues in the receipt book, in the order they were found. */
export function clues(state: FamilyState): ReadonlyArray<string> {
	const out = new Array<string>();
	for (const id of JOB_ORDER) {
		const { clue } = JOBS[id];
		if (clue !== undefined && state.cleared[id] === true) out.push(clue);
	}
	return out;
}
