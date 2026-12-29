/**
 * What the back room puts in front of the Boss: one main lead, one other, and
 * how each street stands. The screens only draw what comes out of here.
 */

import { chapterLock, CHAPTERS, nextInChapter, phaseOf } from "shared/campaign/chapters";
import { leadsFor, NextStep, Page } from "shared/campaign/next";
import { AREAS, titleCase } from "shared/family/familyRules";
import { Area, FamilyState } from "shared/family/familyTypes";
import { ManageRequest } from "shared/family/messages";
import { AREA_INFO } from "shared/world/campaign";

/** The screens a lead can open. */
export type LeadScreen = "family" | "person" | "jobs" | "hire" | "district" | "plan" | "raid";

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
	const { title, gain } = AREA_INFO[area];
	const { rival, crew, reopened, tactics, favor } = CHAPTERS[area];
	const phase = phaseOf(state, area);
	if (phase === "owned") return { area, title, phase, text: reopened.gsub("%.$", "")[0], gain };
	const coming = nextInChapter(state, area);
	return {
		area,
		title,
		phase,
		text: coming !== undefined ? coming.text : CHAPTERS[area].lead.gsub("%.$", "")[0],
		gain,
		action: coming?.action,
		lock: chapterLock(state, area),
		request: phase === "prepare" || phase === "locked" ? undefined : { kind: "chapter", area },
		rival: `${rival} and ${crew}`,
		contact: phase === "favor" ? favor.client : undefined,
		tactics: phase === "prepare" ? tactics : undefined,
		tactic: state.chapters[area]?.tactic,
	};
}

export function streetsOf(state: FamilyState): Array<Street> {
	return AREAS.map((area) => streetOf(state, area));
}

// ── The leads ──────────────────────────────────────────────────────────────

const PAGES: Record<Page, LeadScreen> = {
	family: "family",
	hire: "hire",
	jobs: "jobs",
	district: "district",
	raid: "raid",
};

/** Where a next step goes when it does not ask the server for something. */
export function placeOf(step: NextStep): { readonly tab: LeadScreen; readonly about?: string } {
	if (step.page !== undefined) return { tab: PAGES[step.page] };
	return step.area !== undefined ? { tab: "plan", about: step.area } : { tab: "jobs" };
}

function leadFrom(step: NextStep): Lead {
	const { title, text, action, request, area } = step;
	const { tab, about } = placeOf(step);
	return { id: title, title, text, action, request, screen: tab, about, reward: area && CHAPTERS[area].gain };
}

/** The campaign decides what matters most. Somebody who can still be saved gets a clock and a way to their own page. */
export function leadsOf(state: FamilyState): Leads {
	const { main, other } = leadsFor(state);
	const fallen = state.recruits.find((each) => each.fellAt !== undefined);
	const first = leadFrom(main);
	return {
		main: fallen !== undefined ? { ...first, screen: "person", about: fallen.id, urgent: true } : first,
		other: other && leadFrom(other),
	};
}
