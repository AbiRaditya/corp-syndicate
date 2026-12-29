/**
 * What to do next: one thing on the pool table, and at most one other. It
 * only ever suggests. Nothing here starts, spends or decides anything.
 */

import { chapterLock, CHAPTERS, nextInChapter, phaseOf, Target, TARGETS } from "shared/campaign/chapters";
import { goalOn, Path } from "shared/campaign/paths";
import { perkChoice } from "shared/family/crewTraits";
import { deadlineOf, dollars, holdsDistrict, REVIVE_COST } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { ManageRequest } from "shared/family/messages";
import { JOBS } from "shared/jobs/catalog";
import { board, jobLocks } from "shared/jobs/unlocks";

export type Page = "family" | "hire" | "jobs" | "district" | "raid";

export interface NextStep {
	readonly title: string;
	readonly text: string;
	/** On the button. */
	readonly action: string;
	/** What the button does. Without one it opens a page, or the plan for the fight over `area`. */
	readonly request?: ManageRequest;
	readonly page?: Page;
	readonly area?: Target;
}

export interface Leads {
	readonly main: NextStep;
	readonly other?: NextStep;
}

const PAYROLL: NextStep = {
	title: "Payroll Run",
	text: `${dollars(JOBS.payroll.pay.cash)} and one crate, even on your own`,
	action: "Take the job",
	request: { kind: "job", job: "payroll" },
};

/** What comes next in one area's story. */
export function nextStepIn(state: FamilyState, area: Target): NextStep | undefined {
	const coming = nextInChapter(state, area);
	if (coming === undefined) return undefined;
	const plan = phaseOf(state, area) === "prepare";
	return { ...coming, area, request: plan ? undefined : { kind: "chapter", area } };
}

/** After a fight: the same one again, or the next area with a story to follow. */
export function leadAfter(state: FamilyState, area: Target): NextStep | undefined {
	return nextStepIn(state, area) ?? openChapters(state)[0];
}

/** The ones that can be played, the furthest along first. */
function openChapters(state: FamilyState): Array<NextStep> {
	const order = ["scout", "favor", "disrupt", "prepare"];
	const open = TARGETS.filter((area) => nextInChapter(state, area) !== undefined);
	open.sort((a, b) => order.indexOf(phaseOf(state, a)) > order.indexOf(phaseOf(state, b)));
	return open.map((area) => nextStepIn(state, area)!);
}

function promotionStep(state: FamilyState): NextStep | undefined {
	const waiting = state.recruits.find((each) => each.fellAt === undefined && perkChoice(each) !== undefined);
	if (waiting === undefined) return undefined;
	const text = "Pick one of two perks, or save it for later";
	return { title: `${waiting.name} earned a promotion`, text, action: "Choose a perk", page: "family" };
}

/** A phone call nobody has answered yet. */
function callStep(state: FamilyState): NextStep | undefined {
	const call = board(state.everything).find(
		(job) => state.cleared[job] !== true && jobLocks(state, job).size() === 0,
	);
	if (call === undefined) return undefined;
	const { title, caller, pay } = JOBS[call];
	const text = `${caller.split(",")[0]} is on the phone. ${dollars(pay.cash)} for it`;
	return { title, text, action: "Answer the phone", page: "jobs" };
}

function fallenStep(state: FamilyState, fallen: ReadonlyArray<Recruit>): NextStep {
	let first = fallen[0];
	for (const each of fallen) if (deadlineOf(each)! < deadlineOf(first)!) first = each;
	const due = fallen.size() * REVIVE_COST;
	const short = due - state.cash;
	const both = fallen.size() > 1 ? ` for all ${fallen.size()}` : "";
	const text =
		short > 0
			? `You have ${dollars(state.cash)} of ${dollars(due)}${both}. ${dollars(short)} to go`
			: `${dollars(due)}${both}, and you have ${dollars(state.cash)}`;
	return { title: `Bring ${first.name} back`, text, action: "See who's waiting", page: "family" };
}

/** Everything that has to be shown when the back room opens. */
export function leadsFor(state: FamilyState): Leads {
	const fallen = state.recruits.filter((each) => each.fellAt !== undefined);
	if (fallen.size() > 0) return { main: fallenStep(state, fallen), other: PAYROLL };
	if (!state.opened) return { main: { ...PAYROLL, text: "Your first job. Go alone or bring the founders" } };
	if (state.freeHires > 0) {
		const title = state.freeHires === 1 ? "One more founder" : "Choose two founders";
		const text = "They want in, and they join for free";
		return { main: { title, text, action: "Meet them", page: "hire" }, other: promotionStep(state) };
	}

	const extra = promotionStep(state) ?? callStep(state);
	if (!holdsDistrict(state)) {
		const open = openChapters(state);
		const { pinned } = state;
		const wish = pinned !== undefined && pinned in CHAPTERS ? nextStepIn(state, pinned as Target) : undefined;
		const main = wish ?? open[0];
		if (main === undefined) return { main: callStep(state) ?? PAYROLL };
		// At the fork both ways stand side by side.
		const fork = open.find((each) => each.area !== main.area);
		if (main.area === "viaduct crossing") return { main, other: rehearsal(state) };
		return { main, other: fork ?? extra };
	}
	if (state.practicedHome !== true) return { main: rehearsal(state), other: extra };
	const path = isPath(state.pinned) ? state.pinned : "family";
	return { main: goalOn(state, path), other: extra ?? goalOn(state, path === "rivals" ? "neighborhood" : "rivals") };
}

/** Against their own plan, with copies. Nothing can be lost. */
function rehearsal(state: FamilyState): NextStep {
	return {
		title: "Raid your own block",
		text: "Free practice against your own guards. Find the gap before somebody else does",
		action: "Try it",
		request: { kind: "practice", plan: state.defense },
	};
}

export function isPath(goal: unknown): goal is Path {
	return goal === "family" || goal === "rivals" || goal === "neighborhood";
}

/** Keep one goal on the pool table. Choosing it again lets go of it. */
export function pinGoal(state: FamilyState, goal: Target | Path): string | undefined {
	if (!isPath(goal)) {
		const lock = chapterLock(state, goal);
		if (lock !== undefined) return lock;
	}
	state.pinned = state.pinned === goal ? undefined : goal;
	return undefined;
}
