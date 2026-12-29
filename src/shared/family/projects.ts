/**
 * What the family is working on between operations: one building and one
 * contact at a time. Each is started once and finished by going out and
 * winning. Finished agreements can be plugged into the pool hall switchboard,
 * one at a time.
 */

import {
	AREA_OF,
	assignedTo,
	BUILDINGS,
	Cost,
	LAST_SEATS,
	Pay,
	priceTag,
	SAVE_VERSION,
	SEATS,
	titleCase,
} from "shared/family/familyRules";
import { Agreement, Building, FamilyState, Project, ProjectId, Queue, Works } from "shared/family/familyTypes";
import { tokenNeeds } from "shared/family/gear";

/** Never more than this from one operation, whoever helps. */
const MOST_WORK = 2;

interface AgreementInfo {
	readonly title: string;
	readonly text: string;
	readonly work: number;
	/** The ones on the switchboard only help while they're connected. */
	readonly wired: boolean;
}

export const AGREEMENTS: Record<Agreement, AgreementInfo> = {
	introduction: {
		title: "Rosa's introduction",
		text: "Meet Nell at the Night Window. Her door stays open for good",
		work: 2,
		wired: false,
	},
	"tool library": {
		title: "Rosa's tool library",
		text: "A staffed garage adds one work to construction on every paid job",
		work: 2,
		wired: true,
	},
	ringside: {
		title: "Ringside care",
		text: "One extra treatment on the report of every paid job",
		work: 2,
		wired: true,
	},
	"dock watch": {
		title: "Dock watch",
		text: "In a real raid, shows for 3 seconds where the first crate was picked up",
		work: 3,
		wired: true,
	},
};

export const AGREEMENT_LIST: ReadonlyArray<Agreement> = ["introduction", "tool library", "ringside", "dock watch"];
export const BUILDING_LIST: ReadonlyArray<Building> = ["garage", "clinic", "gym", "warehouse", "lookout", "pool hall"];

const BUILDING_WORK: Record<Exclude<Building, "pool hall">, number> = {
	garage: 1,
	clinic: 2,
	gym: 2,
	warehouse: 2,
	lookout: 1,
};
/** The second floor, the apartment and the clubhouse. */
const SEAT_WORK: ReadonlyArray<number> = [2, 3, 4];

export function newWorks(): Works {
	return { pins: {}, agreements: {} };
}

export function isAgreement(what: unknown): what is Agreement {
	return AGREEMENTS[what as Agreement] !== undefined;
}

export function isProject(what: unknown): what is ProjectId {
	return isAgreement(what) || BUILDING_LIST.includes(what as Building);
}

export function queueOf(what: ProjectId): Queue {
	return isAgreement(what) ? "contacts" : "construction";
}

/** What is being worked on. For the pool hall that is always the next extension. */
export function projectTitle(state: FamilyState, what: ProjectId): string {
	if (isAgreement(what)) return AGREEMENTS[what].title;
	if (what === "pool hall") return SEATS[math.min(state.seatsBought + 1, LAST_SEATS)].title;
	return BUILDINGS[what].title;
}

/** "the clinic", to put inside a sentence. */
export function shortTitle(state: FamilyState, what: ProjectId): string {
	if (isAgreement(what)) return AGREEMENTS[what].title;
	return `the ${what === "pool hall" ? projectTitle(state, what).lower() : BUILDINGS[what].short}`;
}

export function workOf(state: FamilyState, what: ProjectId): number {
	if (isAgreement(what)) return AGREEMENTS[what].work;
	return what === "pool hall" ? SEAT_WORK[math.min(state.seatsBought, LAST_SEATS - 1)] : BUILDING_WORK[what];
}

export function costOf(state: FamilyState, what: ProjectId): Cost {
	if (isAgreement(what)) return { cash: 0, crates: 0 };
	if (what === "pool hall") return SEATS[math.min(state.seatsBought + 1, LAST_SEATS)].cost;
	return BUILDINGS[what].cost;
}

export function isFinished(state: FamilyState, what: ProjectId): boolean {
	if (what === "introduction") return state.metNell === true || state.works.agreements.introduction === true;
	if (isAgreement(what)) return state.works.agreements[what] === true;
	return what === "pool hall" ? state.seatsBought >= LAST_SEATS : state.built[what] === true;
}

/** What still has to happen before this can be started, whatever it costs. */
export function projectNeeds(state: FamilyState, what: ProjectId): ReadonlyArray<string> {
	const needs = new Array<string>();
	const built = (building: Exclude<Building, "pool hall">) => {
		if (state.built[building] !== true) needs.push(`Finish the ${BUILDINGS[building].short}`);
	};
	if (what === "introduction") return tokenNeeds(state);
	if (what === "tool library") built("garage");
	else if (what === "ringside") {
		built("clinic");
		built("gym");
	} else if (what === "dock watch") {
		built("warehouse");
		built("lookout");
	} else if (what !== "pool hall" && state.areas[AREA_OF[what]] !== true) {
		needs.push(`Take ${titleCase(AREA_OF[what])}`);
	}
	return needs;
}

/** Pay once and begin. Returns why not. */
export function startProject(state: FamilyState, what: ProjectId, pay: Pay): string | undefined {
	const { works } = state;
	const queue = queueOf(what);
	if (isFinished(state, what)) return what === "pool hall" ? "The clubhouse is finished" : "Already done";
	const current = works[queue];
	if (current !== undefined) {
		return current.what === what ? "Work is already under way" : `Finish ${shortTitle(state, current.what)} first`;
	}
	const [need] = projectNeeds(state, what);
	if (need !== undefined) return `${need} first`;
	const cost = costOf(state, what);
	if (!pay(cost)) return `You need ${priceTag(cost)}`;
	works[queue] = { what, done: 0 };
	if (works.pins[queue] === what) works.pins[queue] = undefined;
	return undefined;
}

/** A wish for later. It reserves nothing. Choosing it again takes it away. */
export function pinProject(state: FamilyState, what: ProjectId): string | undefined {
	if (isFinished(state, what)) return "Already done";
	const queue = queueOf(what);
	const { pins } = state.works;
	pins[queue] = pins[queue] === what ? undefined : what;
	return undefined;
}

/** Send the project lead to the other line of work. */
export function leadTo(state: FamilyState, queue: Queue): string | undefined {
	if (state.works[queue] === undefined) return "Nothing is under way there";
	state.works.lead = queue;
	return undefined;
}

// ── What an operation adds ─────────────────────────────────────────────────

export interface Work {
	readonly queue: Queue;
	readonly project: Project;
	readonly title: string;
	readonly need: number;
	readonly adds: number;
	/** Whether that finishes it. */
	readonly finishes: boolean;
	/** The tool library is where the second one comes from. */
	readonly tools: boolean;
}

/** What one success would do for everything under way. `paid` is a contract or a favor, not a showdown. */
export function workAhead(state: FamilyState, paid: boolean, garageStaffed: boolean): Array<Work> {
	const { works } = state;
	const out = new Array<Work>();
	const leading = assignedTo(state, "lead").some((each) => each.injury === 0 && each.fellAt === undefined);
	for (const queue of ["construction", "contacts"] as const) {
		const project = works[queue];
		if (project === undefined) continue;
		const led = leading && works.lead === queue;
		const tools = paid && garageStaffed && queue === "construction" && works.line === "tool library";
		const need = workOf(state, project.what);
		const adds = math.min(MOST_WORK, 1 + (led ? 1 : 0) + (tools ? 1 : 0), need - project.done);
		out.push({
			queue,
			project,
			title: projectTitle(state, project.what),
			need,
			adds,
			finishes: project.done + adds >= need,
			tools: tools && !led,
		});
	}
	return out;
}

/** The lead has done their turn, whether it came to anything or not. */
export function releaseLead(state: FamilyState): void {
	for (const each of assignedTo(state, "lead")) each.assignment = "reserve";
	state.works.lead = undefined;
}

function complete(state: FamilyState, what: ProjectId): void {
	if (isAgreement(what)) state.works.agreements[what] = true;
	else if (what === "pool hall") state.seatsBought += 1;
	else {
		state.built[what] = true;
		if (what === "clinic") state.treatment = true;
	}
}

/** Put the work in after a success. Returns what moved, for the report. */
export function settleWork(state: FamilyState, paid: boolean, garageStaffed: boolean): Array<Work> {
	const { works } = state;
	const moved = workAhead(state, paid, garageStaffed);
	// One extra patient, on this report only.
	works.extra = paid && works.line === "ringside" && state.built.clinic === true ? true : undefined;
	for (const { queue, project, adds, finishes } of moved) {
		project.done += adds;
		if (!finishes) continue;
		works[queue] = undefined;
		complete(state, project.what);
	}
	releaseLead(state);
	// The operator has time to change the line again.
	works.moved = undefined;
	return moved;
}

// ── The switchboard ────────────────────────────────────────────────────────

/** Connect one agreement, or nothing at all. */
export function connect(state: FamilyState, line: Agreement | undefined): string | undefined {
	const { works } = state;
	if (works.line === line) return undefined;
	if (line !== undefined) {
		if (!AGREEMENTS[line].wired) return "That one doesn't need a line";
		if (works.agreements[line] !== true) return `Settle ${AGREEMENTS[line].title} first`;
	}
	if (works.moved === true) return "The operator is free again after your next successful job";
	works.line = line;
	works.moved = true;
	return undefined;
}

/** Bring an older save up to date. Nothing that was already earned has to be earned again. */
export function bringUpToDate(state: FamilyState): void {
	const old = state as Partial<Pick<FamilyState, "works" | "chapters">> & FamilyState;
	if (old.chapters === undefined) state.chapters = {};
	if (old.works !== undefined) return;
	state.version = SAVE_VERSION;
	state.works = newWorks();
	// Rosa had already left them the token, so she keeps her word.
	if (state.metNell === true || tokenNeeds(state).size() === 0) state.works.agreements.introduction = true;
}
