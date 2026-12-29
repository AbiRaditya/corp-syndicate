/**
 * What the back room puts in front of the Boss: one main lead, one other, and
 * how each street stands. The screens only draw what comes out of here.
 */

import { areaLock } from "shared/defense/editor";
import { perkChoice } from "shared/family/crewTraits";
import {
	AREAS,
	assignedTo,
	dollars,
	INVESTMENTS,
	isHealthy,
	openAreas,
	REVIVE_COST,
	titleCase,
} from "shared/family/familyRules";
import { firstName, listNames, openSeats, plural } from "shared/family/familyText";
import { Area, FamilyState } from "shared/family/familyTypes";
import { ManageRequest } from "shared/family/messages";
import { BUILDING_LIST, costOf, projectNeeds, projectTitle } from "shared/family/projects";
import { JOBS } from "shared/jobs/catalog";
import { board, jobLocks } from "shared/jobs/unlocks";
import { AREA_INFO, Target } from "shared/world/campaign";

/** The screens a lead can open. */
export type LeadScreen = "person" | "jobs" | "crew" | "hire" | "district" | "plan" | "clinic" | "business";

export interface Lead {
	readonly id: string;
	readonly title: string;
	readonly text: string;
	/** What it brings in, or what it costs. */
	readonly reward?: string;
	/** What the button says. */
	readonly action: string;
	/** Where the button goes, unless it asks the server for something. */
	readonly screen: LeadScreen;
	readonly about?: string | number;
	readonly request?: ManageRequest;
	/** Somebody's time is running out. */
	readonly urgent?: boolean;
	/** Why it cannot be followed yet. */
	readonly locked?: string;
}

export interface Leads {
	readonly main: Lead;
	readonly other?: Lead;
}

// ── The streets ────────────────────────────────────────────────────────────

export type StreetPhase = "locked" | "scout" | "favor" | "disrupt" | "prepare" | "owned";

export interface Tactic {
	readonly id: string;
	readonly title: string;
	readonly text: string;
}

/** Everything the board and the planning table say about one area. */
export interface Street {
	readonly area: Area;
	readonly title: string;
	readonly phase: StreetPhase;
	/** What to do there now. */
	readonly text: string;
	readonly gain: string;
	/** What the button says. Missing when there is nothing to do. */
	readonly action?: string;
	readonly lock?: string;
	/** Plays the next scene. Without it, the button opens the planning table. */
	readonly request?: ManageRequest;
	/** Who holds it now, and who asked for help. */
	readonly rival?: string;
	readonly contact?: string;
	/** Two ways to tip the fight. Changing between them is free. */
	readonly tactics?: ReadonlyArray<Tactic>;
	readonly tactic?: string;
}

/** The one place that turns the campaign into what the screens show. */
export function streetOf(state: FamilyState, area: Area): Street {
	if (area === "pool hall") {
		return {
			area,
			title: titleCase(area),
			phase: "owned",
			text: "Where it all started",
			gain: "Your back room, and the first business",
		};
	}
	const { title, goal, gain } = AREA_INFO[area];
	if (state.areas[area] === true) return { area, title, phase: "owned", text: "These streets are yours", gain };
	const lock = areaLock(state, area);
	return {
		area,
		title,
		phase: lock !== undefined ? "locked" : "prepare",
		text: goal,
		gain,
		action: area === "viaduct crossing" ? "Plan the last stand" : "Plan the fight",
		lock,
	};
}

export function streetsOf(state: FamilyState): Array<Street> {
	return AREAS.map((area) => streetOf(state, area));
}

// ── The leads ──────────────────────────────────────────────────────────────

function streetLead(state: FamilyState, area: Target): Lead {
	const { title, text, gain, action, request, lock } = streetOf(state, area);
	return {
		id: area,
		title,
		text,
		reward: gain,
		action: action ?? "Open the board",
		screen: "plan",
		about: area,
		request,
		locked: lock,
	};
}

function reviveLeads(state: FamilyState): Array<Lead> {
	return state.recruits
		.filter((each) => each.fellAt !== undefined)
		.map((each) => {
			const name = firstName(each.name);
			const short = REVIVE_COST - state.cash;
			return {
				id: "revive",
				title: `Bring ${name} home`,
				text: `${name}'s chair is still held. The clock keeps running while you're away.`,
				reward: dollars(REVIVE_COST),
				action: short > 0 ? `Earn ${dollars(short)} more` : `Go to ${name}`,
				screen: short > 0 ? "jobs" : "person",
				about: short > 0 ? undefined : each.id,
				urgent: true,
			} satisfies Lead;
		});
}

function jobLead(state: FamilyState): Lead | undefined {
	const open = board(state.everything).filter((job) => jobLocks(state, job).size() === 0 && JOBS[job].coop !== true);
	const job = open.find((each) => state.cleared[each] !== true) ?? open[open.size() - 1];
	if (job === undefined) return undefined;
	const { title, caller, pay, minutes } = JOBS[job];
	return {
		id: "job",
		title: `${caller.split(",")[0]} is on the phone`,
		text: `${title} · ${plural(minutes, "minute")} · ${plural(pay.crates, "crate")}`,
		reward: dollars(pay.cash),
		action: "Pick up the phone",
		screen: "jobs",
		about: job,
	};
}

function peopleLeads(state: FamilyState): Array<Lead> {
	const out = new Array<Lead>();
	const patient = state.recruits.find(
		(each) => each.fellAt === undefined && each.injury >= 2 && each.revived !== true,
	);
	if (patient !== undefined && state.treatment) {
		out.push({
			id: "treat",
			title: `Treat ${firstName(patient.name)}`,
			text: "The clinic is ready. One treatment brings somebody back an operation sooner.",
			reward: "Free",
			action: "Open the clinic",
			screen: "clinic",
			about: patient.id,
		});
	}
	const promoted = state.recruits.filter(
		(each) => isHealthy(each) && (perkChoice(each) !== undefined || each.points > 0),
	);
	if (promoted.size() > 0) {
		const names = listNames(promoted.map((each) => each.name));
		out.push({
			id: "promote",
			title: promoted.size() === 1 ? `Promote ${names}` : `${plural(promoted.size(), "promotion")} waiting`,
			text: `${names} earned it. The choice can wait, but it doesn't help until you make it.`,
			action: "See the record",
			screen: "person",
			about: promoted[0].id,
		});
	}
	const idle = state.recruits.some((each) => isHealthy(each) && each.assignment === "reserve");
	const [manager] = assignedTo(state, "pool hall");
	if (manager === undefined && idle) {
		out.push({
			id: "manager",
			title: "Nobody runs the pool hall",
			text: "Put somebody behind the till and it earns on every paid job.",
			action: "Choose a manager",
			screen: "business",
		});
	} else if (manager !== undefined && manager.invested === 0 && state.cash >= INVESTMENTS[0].cost) {
		out.push({
			id: "invest",
			title: `Back ${firstName(manager.name)}'s business`,
			text: `${INVESTMENTS[0].title} brings in ${dollars(INVESTMENTS[0].adds)} more every two minutes of paid work.`,
			reward: dollars(INVESTMENTS[0].cost),
			action: "Open the ledger",
			screen: "business",
		});
	}
	return out;
}

function buildingLead(state: FamilyState): Lead | undefined {
	if (state.works.construction !== undefined) return undefined;
	const what = BUILDING_LIST.find((each) => {
		if (each === "pool hall" || state.built[each] === true || projectNeeds(state, each).size() > 0) return false;
		const cost = costOf(state, each);
		return state.cash >= cost.cash && state.crates >= cost.crates;
	});
	if (what === undefined) return undefined;
	return {
		id: "build",
		title: "The builders are free",
		text: `You can afford to start on this now: ${projectTitle(state, what)}.`,
		reward: dollars(costOf(state, what).cash),
		action: "See the project",
		screen: "district",
		about: what,
	};
}

/** In the order somebody should hear about them. Whoever is running out of time comes first. */
function allLeads(state: FamilyState): Array<Lead> {
	const leads = reviveLeads(state);
	const job = jobLead(state);
	if (!state.opened) {
		if (job !== undefined) leads.push(job);
		return leads;
	}
	if (state.freeHires > 0 && state.candidates.size() > 0 && openSeats(state) > 0) {
		leads.push({
			id: "hire",
			title: "Word is out",
			text: `${plural(state.candidates.size(), "person", "people")} want in. ${plural(state.freeHires, "hire is", "hires are")} free.`,
			reward: "Free",
			action: "Meet them",
			screen: "hire",
		});
	}
	for (const area of openAreas(state)) leads.push(streetLead(state, area as Target));
	const people = peopleLeads(state);
	for (const lead of people) if (lead.id === "treat") leads.push(lead);
	if (job !== undefined) leads.push(job);
	for (const lead of people) if (lead.id !== "treat") leads.push(lead);
	const building = buildingLead(state);
	if (building !== undefined) leads.push(building);
	return leads;
}

const QUIET: Lead = {
	id: "quiet",
	title: "A quiet night",
	text: "Nobody needs you right now. The phone is always there.",
	action: "Pick up the phone",
	screen: "jobs",
};

export function leadsOf(state: FamilyState): Leads {
	const [main, other] = allLeads(state);
	return { main: main ?? QUIET, other };
}
