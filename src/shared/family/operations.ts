/**
 * What an operation changes once it is over: money, marks, injuries, training
 * and new faces. Each result carries an id and is applied once.
 */

import { Goods } from "shared/raid/raidRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import {
	assignedTo,
	findRecruit,
	giveMark,
	incomeFor,
	INVESTMENTS,
	managerWorked,
	newCandidates,
	rankOf,
	rateOf,
	remember,
	VETERAN_LEVEL,
} from "shared/family/familyRules";
import { Rng } from "shared/rng";

const RECEIPTS_KEPT = 60;
const OPERATIONS_PER_CANDIDATES = 2;
const JOBS_PER_JEWEL = 5;
const JEWEL_KINDS = ["watch", "ring", "chain"] as const;
const WALLET_PER_MINUTE = 50;

export type JobId = "payroll" | "pickup";

export interface JobInfo {
	readonly title: string;
	readonly text: string;
	readonly minutes: number;
	readonly pay: Goods;
	readonly highRisk: boolean;
	/** Built, but kept for a later round when false. */
	readonly open: boolean;
}

export const JOBS: Record<JobId, JobInfo> = {
	payroll: {
		title: "Payroll Run",
		text: "Take a case from the factory and get back to the car",
		minutes: 2,
		pay: { cash: 300, crates: 1 },
		highRisk: false,
		open: true,
	},
	pickup: {
		title: "Last Pickup",
		text: "Two cases in the vault. The car has two spaces, and a wounded recruit needs one",
		minutes: 4,
		/** For each case that reaches the car. */
		pay: { cash: 450, crates: 1 },
		highRisk: true,
		open: false,
	},
};

/** Who was doing what when the operation began, and what each manager earned then. */
export interface Lineup {
	readonly crew: ReadonlyArray<number>;
	readonly managers: ReadonlyArray<{ readonly id: number; readonly rate: number }>;
}

export function lineupOf(state: FamilyState, crew: "field" | "guard"): Lineup {
	return {
		crew: assignedTo(state, crew).map((each) => each.id),
		managers: [...assignedTo(state, "pool hall"), ...assignedTo(state, "garage")].map((each) => ({
			id: each.id,
			rate: rateOf(each),
		})),
	};
}

/**
 * What an operation counts for. "paid" is a successful contract. "saved" is a
 * high-risk job that brought everyone home but no case. "none" is anything
 * lost, called off or only practised.
 */
export type Progress = "paid" | "saved" | "takeover" | "raid" | "npc raid" | "none";

export interface Outcome {
	readonly id: string;
	readonly title: string;
	readonly progress: Progress;
	/** Which contract, when it was one. */
	readonly job?: JobId;
	readonly lineup: Lineup;
	/** Listed minutes of a paid contract, or 0. */
	readonly minutes: number;
	readonly pay: Goods;
	/** Recruits who were knocked down, and the operations they have to miss. */
	readonly hurt: ReadonlyArray<{ readonly id: number; readonly misses: number }>;
	/** Recruits who carried a teammate out. */
	readonly rescuers: ReadonlyArray<number>;
	readonly now: number;
}

export interface ReportLine {
	readonly text: string;
	readonly good: boolean;
}

export interface Report {
	readonly title: string;
	readonly success: boolean;
	readonly pay: Goods;
	readonly income: number;
	readonly wallet: number;
	readonly lines: Array<ReportLine>;
}

/** Remember that a result has been paid. Returns false when it already was. */
export function claimReceipt(state: FamilyState, id: string): boolean {
	if (state.paid.includes(id)) return false;
	state.paid.push(id);
	while (state.paid.size() > RECEIPTS_KEPT) state.paid.remove(0);
	return true;
}

function promoted(recruit: Recruit): ReportLine {
	return { text: `${recruit.name} is now level ${recruit.level}, ${rankOf(recruit.level)}`, good: true };
}

function train(state: FamilyState, lines: Array<ReportLine>): void {
	const pair = assignedTo(state, "training");
	const mentor = pair.find((each) => each.level >= VETERAN_LEVEL);
	const rookie = pair.find((each) => each.level === 1);
	if (mentor === undefined || rookie === undefined) return;
	giveMark(rookie);
	rookie.mentorName = mentor.name;
	const gift = mentor.invested > 0 && rookie.invested === 0;
	if (gift) rookie.invested = 1;
	remember(rookie, `Trained by ${mentor.name}`);
	remember(mentor, `Trained ${rookie.name}`);
	mentor.assignment = "reserve";
	rookie.assignment = "reserve";
	lines.push({
		text: `${mentor.name} trained ${rookie.name}${gift ? `, who now has ${INVESTMENTS[0].title.lower()}` : ""}`,
		good: true,
	});
}

/** Everyone who was already recovering gets one operation better. */
function heal(state: FamilyState, lines: Array<ReportLine>): void {
	for (const recruit of state.recruits) {
		if (recruit.injury === 0 || recruit.fellAt !== undefined) continue;
		recruit.injury -= 1;
		if (recruit.injury > 0) continue;
		recruit.revived = undefined;
		lines.push({ text: `${recruit.name} is fit again`, good: true });
	}
}

function payManagers(state: FamilyState, outcome: Outcome, lines: Array<ReportLine>): number {
	let income = 0;
	for (const { id, rate } of outcome.lineup.managers) {
		const manager = findRecruit(state, id);
		if (manager === undefined) continue;
		const earned = incomeFor(rate, outcome.minutes);
		income += earned;
		manager.earned += earned;
		lines.push({ text: `${manager.name} brought in $${earned} at the ${manager.assignment}`, good: true });
		if (managerWorked(manager)) lines.push(promoted(manager));
	}
	return income;
}

/** Every fifth contract somebody pays with something prettier than cash. */
function awardJewel(state: FamilyState, now: number, lines: Array<ReportLine>): void {
	const jobs = state.raid.paidJobs;
	if (jobs % JOBS_PER_JEWEL !== 0) return;
	const kind = JEWEL_KINDS[(jobs / JOBS_PER_JEWEL - 1) % JEWEL_KINDS.size()];
	state.jewelry.push({ id: `${state.name}:${jobs}:${math.floor(now)}`, kind, origin: state.name, madeAt: now });
	lines.push({ text: `A client threw in a ${kind}. It's in the jewelry case`, good: true });
}

function bringCandidates(state: FamilyState, rng: Rng, lines: Array<ReportLine>): void {
	state.sinceCandidates += 1;
	if (state.sinceCandidates < OPERATIONS_PER_CANDIDATES) return;
	state.sinceCandidates = 0;
	// Nobody new until the founders have been chosen.
	if (state.freeHires > 0) return;
	state.candidates = newCandidates(state, rng);
	state.hiredFromGroup = false;
	lines.push({ text: "New faces are waiting at the pool hall", good: true });
}

export function applyOutcome(state: FamilyState, outcome: Outcome, rng: Rng): Report | undefined {
	if (!claimReceipt(state, outcome.id)) return undefined;
	const lines = new Array<ReportLine>();
	const { lineup, progress } = outcome;
	const paid = progress === "paid";
	const counts = progress !== "none";
	const marks = counts && progress !== "npc raid";

	// Old injuries advance before anyone new is hurt.
	if (counts) heal(state, lines);
	const income = paid ? payManagers(state, outcome, lines) : 0;

	for (const id of lineup.crew) {
		const recruit = findRecruit(state, id);
		if (recruit === undefined || recruit.fellAt !== undefined) continue;
		const injury = outcome.hurt.find((each) => each.id === id);
		if (marks) {
			if (progress === "raid") recruit.raids += 1;
			else recruit.jobs += 1;
			if (giveMark(recruit)) lines.push(promoted(recruit));
		}
		if (outcome.rescuers.includes(id)) {
			recruit.rescues += 1;
			remember(recruit, `Carried a teammate out of ${outcome.title}`);
		} else if (marks) remember(recruit, `Came through ${outcome.title}${injury ? " the hard way" : ""}`);
		if (injury === undefined || injury.misses === 0) continue;
		recruit.injury = injury.misses;
		recruit.assignment = "reserve";
		const misses = injury.misses === 1 ? "one operation" : `${injury.misses} operations`;
		lines.push({ text: `${recruit.name} is hurt and misses ${misses}`, good: false });
	}

	const wallet = paid ? outcome.minutes * WALLET_PER_MINUTE : 0;
	state.cash += outcome.pay.cash + income;
	state.crates += outcome.pay.crates;
	state.wallet += wallet;
	if (paid) {
		state.raid.paidJobs += 1;
		state.reputation += 1;
		if (outcome.job !== undefined && state.cleared[outcome.job] !== true) {
			state.cleared[outcome.job] = true;
			state.reputation += 1;
		}
		train(state, lines);
		awardJewel(state, outcome.now, lines);
		if (!state.opened) {
			state.opened = true;
			state.freeHires = 2;
			state.candidates = newCandidates(state, rng, ["lookout", "fixer"]);
			lines.push({ text: "Word is out. Two more people want in, for free", good: true });
		}
	}
	if (counts) {
		if (state.built.clinic) state.treatment = true;
		bringCandidates(state, rng, lines);
	}
	return { title: outcome.title, success: counts, pay: outcome.pay, income, wallet, lines };
}
