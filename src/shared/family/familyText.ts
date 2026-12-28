/**
 * What the management screens say, worked out from the family's rules with no
 * engine calls. "Why not" answers come from trying the real rule on a copy, so
 * a screen cannot disagree with the server.
 */

import { Perk, PERK_LEVELS, perkChoice, TRAITS } from "shared/family/crewTraits";
import {
	assign,
	assignedTo,
	capacity,
	deadlineOf,
	findRecruit,
	incomeFor,
	INVESTMENTS,
	managerWorked,
	MAX_LEVEL,
	Pay,
	rankOf,
	rateOf,
	REVIVE_SECONDS,
	VETERAN_LEVEL,
} from "shared/family/familyRules";
import { Assignment, FamilyState, Recruit, Specialty, TraitId } from "shared/family/familyTypes";
import { JobId, JOBS, lineupOf } from "shared/family/operations";
import { Goods } from "shared/raid/raidRules";

export const HIGH_RISK_LABEL = `High Risk · ${REVIVE_SECONDS / 3600} hours to revive`;

export const ASSIGNMENTS: ReadonlyArray<{
	readonly id: Assignment;
	readonly title: string;
	readonly text: string;
}> = [
	{ id: "field", title: "Field", text: "Comes with you" },
	{ id: "guard", title: "Guard", text: "Defends your district" },
	{ id: "pool hall", title: "Pool hall", text: "Runs it for cash" },
	{ id: "garage", title: "Garage", text: "Runs it for cash" },
	{ id: "training", title: "Training", text: "A Veteran trains an Associate" },
	{ id: "reserve", title: "Reserve", text: "Stays out of it" },
];

export function assignmentTitle(assignment: Assignment): string {
	return ASSIGNMENTS.find((each) => each.id === assignment)?.title ?? assignment;
}

// ── Names ──────────────────────────────────────────────────────────────────

export function firstName(name: string): string {
	return name.split(" ")[0];
}

export function initials(name: string): string {
	return name
		.split(" ")
		.map((word) => word.sub(1, 1).upper())
		.join("");
}

/** "Frankie", "Frankie and Lou", "Frankie, Lou and Dom" */
export function listNames(names: ReadonlyArray<string>): string {
	const count = names.size();
	if (count === 0) return "";
	if (count === 1) return firstName(names[0]);
	const all = names.map((name) => firstName(name));
	return `${all.filter((_, index) => index < count - 1).join(", ")} and ${all[count - 1]}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
	return `${count} ${count === 1 ? one : many}`;
}

// ── Time ───────────────────────────────────────────────────────────────────

function twoDigits(value: number): string {
	return value < 10 ? `0${value}` : `${value}`;
}

/** "5h 04m 09s", "4m 09s", "9s" */
export function countdown(seconds: number): string {
	const left = math.max(0, math.ceil(seconds));
	const hours = math.floor(left / 3600);
	const minutes = math.floor((left % 3600) / 60);
	const rest = left % 60;
	if (hours > 0) return `${hours}h ${twoDigits(minutes)}m ${twoDigits(rest)}s`;
	return minutes > 0 ? `${minutes}m ${twoDigits(rest)}s` : `${rest}s`;
}

/** Seconds left to revive someone, or undefined when they are alive. */
export function reviveSecondsLeft(recruit: Recruit, now: number): number | undefined {
	const deadline = deadlineOf(recruit);
	return deadline !== undefined ? math.max(0, deadline - now) : undefined;
}

// ── The roster ─────────────────────────────────────────────────────────────

/** "7 living · 1 awaiting revival · 0 open" */
export function seatSummary(state: FamilyState): string {
	const fallen = state.recruits.filter((each) => each.fellAt !== undefined).size();
	const waiting = fallen > 0 ? ` · ${fallen} awaiting revival` : "";
	return `${state.recruits.size() - fallen} living${waiting} · ${openSeats(state)} open`;
}

export function openSeats(state: FamilyState): number {
	return math.max(0, capacity(state) - state.recruits.size());
}

/** What someone is up to, in a few words. The countdown is shown separately for the fallen. */
export function conditionOf(recruit: Recruit): string {
	if (recruit.fellAt !== undefined) return "Awaiting revival";
	if (recruit.injury > 0) return `Hurt · misses ${recruit.injury}`;
	return assignmentTitle(recruit.assignment);
}

/** What a trait gives and, for most, what it costs. */
export function traitEffects(trait: TraitId): ReadonlyArray<string> {
	const [good, bad] = TRAITS[trait].text.split(", but ");
	return bad !== undefined ? [good, bad.sub(1, 1).upper() + bad.sub(2)] : [good];
}

/** The first promotion choice someone of this specialty will get. */
export function firstPromotion(specialty: Specialty): readonly [Perk, Perk] {
	const example = { specialty, level: PERK_LEVELS[0], perks: [] as Array<string> };
	return perkChoice(example as unknown as Recruit)!;
}

/** Everyone with a promotion to pick. The fallen have to come back first. */
export function waitingPromotions(state: FamilyState): Array<Recruit> {
	return state.recruits.filter((each) => each.fellAt === undefined && perkChoice(each) !== undefined);
}

// ── Money ──────────────────────────────────────────────────────────────────

/** How many payroll-length jobs it takes for the next investment to earn its price back. */
export function jobsToRepay(tier: number): number {
	const { cost, adds } = INVESTMENTS[tier];
	return math.ceil(cost / incomeFor(adds, JOBS.payroll.minutes));
}

export function investedCash(recruit: Recruit): number {
	let spent = 0;
	for (let i = 0; i < recruit.invested; i++) spent += INVESTMENTS[i].cost;
	return spent;
}

/** What the managers should bring in during this job. */
export function expectedIncome(state: FamilyState, minutes: number): number {
	return lineupOf(state, "field").managers.reduce((total, each) => total + incomeFor(each.rate, minutes), 0);
}

function countMarkJobs(): number {
	const example = { level: 1, managed: 0 } as unknown as Recruit;
	let jobs = 1;
	while (!managerWorked(example)) jobs += 1;
	return jobs;
}

/** Paid jobs a manager has to work for one level. */
export const JOBS_PER_MARK = countMarkJobs();

export function markText(recruit: Recruit): string {
	if (recruit.level >= MAX_LEVEL) return "Already at the highest level";
	const left = JOBS_PER_MARK - recruit.managed;
	return `${plural(left, "more paid job")} in charge of a business to reach level ${recruit.level + 1}`;
}

/** What goes with someone who retires. */
export function retireLosses(recruit: Recruit): Array<string> {
	const lost = [`${rankOf(recruit.level)}, level ${recruit.level}`];
	const perks = recruit.perks.size();
	if (perks > 0) lost.push(plural(perks, "perk"));
	if (recruit.invested > 0) lost.push(`$${investedCash(recruit)} of investments`);
	lost.push(`$${rateOf(recruit)} per two minutes as a manager`);
	return lost;
}

// ── Why not ────────────────────────────────────────────────────────────────

function copyOf(state: FamilyState): FamilyState {
	return {
		...state,
		recruits: state.recruits.map((each) => ({
			...each,
			perks: [...each.perks],
			memories: [...each.memories],
		})),
		candidates: [...state.candidates],
		built: { ...state.built },
		areas: { ...state.areas },
		graves: [...state.graves],
		alumni: [...state.alumni],
	};
}

/** Try a decision on a copy of the family. Returns the reason it would be refused, if any. */
export function whyNot(
	state: FamilyState,
	spendable: Goods,
	decide: (copy: FamilyState, pay: Pay) => string | undefined,
): string | undefined {
	return decide(copyOf(state), (cost) => spendable.cash >= cost.cash && spendable.crates >= cost.crates);
}

export interface Move {
	/** Why they cannot go there. */
	readonly blocked?: string;
	/** Who would have to make room. */
	readonly replaces?: string;
}

export function tryMove(state: FamilyState, id: number, to: Assignment): Move {
	const copy = copyOf(state);
	const blocked = assign(copy, id, to);
	if (blocked !== undefined) return { blocked };
	const moved = copy.recruits.find(
		(each) => each.id !== id && each.assignment !== findRecruit(state, each.id)?.assignment,
	);
	return { replaces: moved?.name };
}

/** What is still missing before this job opens. Empty when it is open. */
export function jobLocks(state: FamilyState, job: JobId): Array<string> {
	const locks = new Array<string>();
	if (!JOBS[job].open) return ["Opens in a later round"];
	if (!JOBS[job].highRisk) return locks;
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

export function going(state: FamilyState): Array<Recruit> {
	return assignedTo(state, "field");
}

export function guarding(state: FamilyState): Array<Recruit> {
	return assignedTo(state, "guard");
}
