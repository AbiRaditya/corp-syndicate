/**
 * What an operation changes once it is over: money, marks, injuries, training
 * and new faces. Each result carries an id and is applied once.
 */

import { returnFavor, Target } from "shared/campaign/chapters";
import { NextStep } from "shared/campaign/next";
import { JobId } from "shared/jobs/catalog";
import { keepCutting } from "shared/jobs/cuttings";
import { Aftermath, Clipping, plainClipping } from "shared/jobs/deeds";
import { Goods } from "shared/raid/raidRules";
import { statsOf } from "shared/family/crewTraits";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import {
	assignedTo,
	findRecruit,
	giveMark,
	incomeFor,
	INVESTMENTS,
	managerWorked,
	rankOf,
	rateOf,
	VETERAN_LEVEL,
} from "shared/family/familyRules";
import { Rescue, settleLesson, settleLives } from "shared/family/home/settle";
import { ATTRIBUTE_INFO, TALENT } from "shared/family/people/attributes";
import { applicants, firstWanted, laterWanted } from "shared/family/people/generate";
import { GunId, GUNS, roundName } from "shared/combat/weapons";
import { roundPrice, spendRounds } from "shared/family/gear";
import { Heavy, learn, Proof, wound } from "shared/family/people/history";
import { rankAt, RANKS, Skill, SKILL_TITLES } from "shared/family/people/practice";
import { releaseLead, settleWork, Work } from "shared/family/projects";
import { Rng } from "shared/rng";

function plural(count: number, one: string): string {
	return `${count} ${count === 1 ? one : `${one}s`}`;
}

const RECEIPTS_KEPT = 60;
const OPERATIONS_PER_CANDIDATES = 2;
const JOBS_PER_JEWEL = 5;
const JEWEL_KINDS = ["watch", "ring", "chain"] as const;
export const WALLET_PER_MINUTE = 50;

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

export interface Practiced {
	readonly id: number;
	readonly skill: Skill;
}

export interface Fired {
	readonly gun: GunId;
	readonly rounds: number;
}

export interface Outcome {
	readonly id: string;
	readonly title: string;
	/** Where it was, for whoever looks back on it. */
	readonly place?: string;
	readonly progress: Progress;
	/** Which contract, when it was one. */
	readonly job?: JobId;
	/** A neighborhood favor, by the area it belongs to. It pays once and never again. */
	readonly favor?: Target;
	readonly lineup: Lineup;
	/** Listed minutes of a paid contract, or 0. */
	readonly minutes: number;
	readonly pay: Goods;
	/** Recruits who were knocked down, and the operations they have to miss. */
	readonly hurt: ReadonlyArray<{ readonly id: number; readonly misses: number }>;
	/** Recruits who carried a teammate out. */
	readonly rescuers: ReadonlyArray<number>;
	/** Who carried whom. 0 is the Boss. */
	readonly rescues?: ReadonlyArray<Rescue>;
	/** Left behind on purpose. */
	readonly abandoned?: ReadonlyArray<number>;
	/** Nobody went down, not even for a moment. */
	readonly clean?: boolean;
	/** Who really used a skill against somebody. */
	readonly practiced?: ReadonlyArray<Practiced>;
	/** A paid job or a first showdown, won or lost. A project lead gives it their turn. */
	readonly attempt?: boolean;
	/** Left down in a fight where that can stay with somebody. */
	readonly heavy?: ReadonlyArray<Heavy>;
	/** What people did that may become a habit. */
	readonly proofs?: ReadonlyArray<Proof>;
	/** What it left behind, when it was a paid contract. */
	readonly aftermath?: Aftermath;
	/** Everything done on the way, when it was a whole night. */
	readonly stops?: ReadonlyArray<{ readonly job: JobId; readonly aftermath?: Aftermath }>;
	/** Rounds the field crew fired. They stay spent, whatever the result. */
	readonly fired?: Fired;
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
	/** What the paper made of it. */
	readonly clipping?: Clipping;
	/** What to go on with straight away. */
	readonly next?: NextStep;
}

/** Remember that a result has been paid. Returns false when it already was. */
export function claimReceipt(state: FamilyState, id: string): boolean {
	if (state.paid.includes(id)) return false;
	state.paid.push(id);
	while (state.paid.size() > RECEIPTS_KEPT) state.paid.remove(0);
	return true;
}

/** Tell of a promotion, and of anything it brought to light. */
function promoted(recruit: Recruit, lines: Array<ReportLine>, before: number): void {
	const points = plural(recruit.points, "point");
	lines.push({
		text: `${recruit.name} is now level ${recruit.level}, ${rankOf(recruit.level)}, with ${points} to train`,
		good: true,
	});
	if (recruit.discovered === before) return;
	const { title } = ATTRIBUTE_INFO[recruit.talents[before]];
	lines.push({ text: `Hidden talent: ${recruit.name} gains ${TALENT} ${title.lower()}`, good: true });
}

/** "Fired 3 rounds, $150 to replace" */
export function firedText(gun: GunId, rounds: number): string {
	const what = plural(rounds, roundName(GUNS[gun].takes));
	return `Fired ${what}, $${rounds * roundPrice(gun)} to replace`;
}

/** One credit for each skill, however often they used it. */
function practice(recruit: Recruit, outcome: Outcome, lines: Array<ReportLine>): void {
	for (const skill of ["melee", "firearms"] as const) {
		if (outcome.practiced?.some((each) => each.id === recruit.id && each.skill === skill) !== true) continue;
		const before = rankAt(recruit[skill]);
		recruit[skill] += 1;
		const rank = rankAt(recruit[skill]);
		if (rank === before) continue;
		lines.push({
			text: `${recruit.name} is now ${RANKS[rank].title.lower()} in ${SKILL_TITLES[skill].lower()}`,
			good: true,
		});
	}
}

function train(state: FamilyState, outcome: Outcome, lines: Array<ReportLine>): void {
	const pair = assignedTo(state, "training");
	const mentor = pair.find((each) => each.level >= VETERAN_LEVEL);
	const rookie = pair.find((each) => each.level === 1);
	if (mentor === undefined || rookie === undefined) return;
	const before = rookie.discovered;
	const rose = giveMark(rookie);
	rookie.mentorName = mentor.name;
	const gift = mentor.invested > 0 && rookie.invested === 0;
	if (gift) {
		rookie.invested = 1;
		rookie.gifted = true;
	}
	settleLesson(state, mentor, rookie, outcome.now, outcome.id);
	mentor.assignment = "reserve";
	rookie.assignment = "reserve";
	lines.push({
		text: `${mentor.name} trained ${rookie.name}${gift ? `, who now has ${INVESTMENTS[0].title.lower()}` : ""}`,
		good: true,
	});
	if (rose) promoted(rookie, lines, before);
}

function workText({ title, project, need, finishes, tools }: Work): string {
	const helped = tools ? ", with tools from the garage" : "";
	return finishes ? `${title} is finished${helped}` : `${title}: ${project.done} of ${need} done${helped}`;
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
		const before = manager.discovered;
		if (managerWorked(manager)) promoted(manager, lines, before);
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
	state.candidates = applicants(state, laterWanted(rng), rng);
	state.hiredFromGroup = false;
	lines.push({ text: "New faces are waiting at the pool hall", good: true });
}

export function applyOutcome(state: FamilyState, outcome: Outcome, rng: Rng): Report | undefined {
	if (!claimReceipt(state, outcome.id)) return undefined;
	const { favor } = outcome;
	if (favor !== undefined && outcome.progress === "paid" && !returnFavor(state, favor, outcome.lineup.crew[0])) {
		return undefined;
	}
	const lines = new Array<ReportLine>();
	const { lineup, progress } = outcome;
	const paid = progress === "paid";
	const counts = progress !== "none";
	const marks = counts && progress !== "npc raid";

	if (outcome.fired !== undefined && outcome.fired.rounds > 0) {
		const { gun, rounds } = outcome.fired;
		spendRounds(state, "field", gun, rounds);
		lines.push({ text: firedText(gun, rounds), good: true });
	}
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
			const before = recruit.discovered;
			if (giveMark(recruit)) promoted(recruit, lines, before);
			practice(recruit, outcome, lines);
		}
		if (outcome.rescuers.includes(id)) {
			recruit.rescues += 1;
		}
		if (injury === undefined || injury.misses === 0) continue;
		recruit.injury = injury.misses;
		recruit.assignment = "reserve";
		const misses = injury.misses === 1 ? "one operation" : `${injury.misses} operations`;
		lines.push({ text: `${recruit.name} is hurt and misses ${misses}`, good: false });
	}

	// Only a real result teaches anything, or leaves a mark.
	if (marks) {
		const evening = { from: outcome.id, title: outcome.place ?? outcome.title, at: outcome.now };
		for (const line of learn(state, outcome.proofs ?? [], evening)) lines.push(line);
		for (const line of wound(state, outcome.heavy ?? [], evening, (recruit) => statsOf(recruit))) lines.push(line);
	}

	const wallet = paid ? outcome.minutes * WALLET_PER_MINUTE : 0;
	state.cash += outcome.pay.cash + income;
	state.crates += outcome.pay.crates;
	state.wallet += wallet;
	const { aftermath, job } = outcome;
	if (job !== undefined) {
		const hurt = lines.some((line) => !line.good);
		keepCutting(state.cuttings, aftermath?.clipping ?? plainClipping(counts, hurt));
	}
	if (paid && job !== undefined && aftermath?.deed !== undefined) state.deeds[job] = aftermath.deed;
	for (const stop of outcome.stops ?? []) {
		state.cleared[stop.job] = true;
		const clipping = stop.aftermath?.clipping;
		if (clipping !== undefined) keepCutting(state.cuttings, clipping);
		if (stop.aftermath?.deed !== undefined) state.deeds[stop.job] = stop.aftermath.deed;
	}
	if (paid) {
		state.raid.paidJobs += 1;
		// One for the job and one for the first time. A favor only has a first time.
		state.reputation += favor !== undefined ? 2 : 1;
		if (outcome.job !== undefined && state.cleared[outcome.job] !== true) {
			state.cleared[outcome.job] = true;
			state.reputation += 1;
			if (outcome.job === "paid in full") {
				lines.push({ text: "The merchants framed a signed receipt for your wall", good: true });
				lines.push({ text: "Sal slides a cup across the counter: “Coffee's on the house. Once.”", good: true });
			}
		}
		train(state, outcome, lines);
		awardJewel(state, outcome.now, lines);
		if (!state.opened) {
			state.opened = true;
			state.freeHires = 2;
			state.candidates = applicants(state, firstWanted(state, rng), rng);
			lines.push({ text: "Word is out. Two more people want in, for free", good: true });
		}
	}
	if (progress !== "npc raid") {
		const ready = settleLives(
			state,
			{
				id: outcome.id,
				title: outcome.title,
				kind: progress === "raid" ? "raid" : progress === "takeover" ? "takeover" : "job",
				contract: outcome.job,
				won: marks,
				paid,
				crew: lineup.crew,
				managers: lineup.managers.map((each) => each.id),
				rescues: outcome.rescues ?? [],
				hurt: outcome.hurt.map((each) => each.id),
				abandoned: outcome.abandoned ?? [],
				clean: outcome.clean,
				now: outcome.now,
			},
			rng,
		);
		for (const name of ready) lines.push({ text: `${name} has something to show you at home`, good: true });
	}
	if (paid || progress === "takeover") {
		// By now the old lineup has been paid. What is finished here helps from the next operation on.
		const staffed = lineup.managers.some((each) => findRecruit(state, each.id)?.assignment === "garage");
		for (const work of settleWork(state, paid, staffed)) lines.push({ text: workText(work), good: true });
	} else if (outcome.attempt === true || progress === "saved") releaseLead(state);
	if (counts) {
		if (state.built.clinic) state.treatment = true;
		bringCandidates(state, rng, lines);
	}
	return { title: outcome.title, success: counts, pay: outcome.pay, income, wallet, lines };
}
