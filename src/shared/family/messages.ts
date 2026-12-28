/** What the server and the management screens say to each other. */

import { DefensePlan } from "shared/defense/plan";
import { Assignment, Building, FamilyState } from "shared/family/familyTypes";
import { JobId, Report } from "shared/family/operations";
import { Shortcut } from "shared/family/testRound";
import { Goods } from "shared/raid/raidRules";
import { Target } from "shared/world/campaign";

/** Sent to the Boss whenever anything about their family changes. */
export interface FamilyView {
	readonly state: FamilyState;
	/** What can be spent now. Lower than what they own while a raid is on. */
	readonly spendable: Goods;
	/** On a job or in a raid, so nothing can be rearranged. */
	readonly busy: boolean;
	/** False when this place cannot save, such as an unpublished test. */
	readonly saved: boolean;
}

/** Everything the Boss can ask for from the management screens. */
export type ManageRequest =
	| { readonly kind: "hire"; readonly index: number }
	| { readonly kind: "assign"; readonly id: number; readonly to: Assignment }
	/** Steps to the next weapon. */
	| { readonly kind: "weapon"; readonly id: number }
	| { readonly kind: "invest"; readonly id: number }
	| { readonly kind: "perk"; readonly id: number; readonly perk: string }
	| { readonly kind: "build"; readonly what: Building }
	| { readonly kind: "retire"; readonly id: number }
	| { readonly kind: "revive"; readonly id: number }
	/** Use the clinic's one treatment on someone. */
	| { readonly kind: "treat"; readonly id: number }
	/** Hand over the family's radio, for whichever crew they are in. */
	| { readonly kind: "radio"; readonly id: number }
	/** Lock one piece of jewelry away, or put one in the case. */
	| { readonly kind: "vault"; readonly jewel: string }
	| { readonly kind: "show"; readonly jewel: string }
	/** Keep a plan to work on, or make it the one that defends the block. */
	| { readonly kind: "plan"; readonly plan: DefensePlan; readonly publish: boolean }
	/** Attack this plan with copies of everything. */
	| { readonly kind: "practice"; readonly plan: DefensePlan }
	| { readonly kind: "takeover"; readonly area: Target }
	/** A shortcut for the friends' test round. */
	| { readonly kind: "shortcut"; readonly what: Shortcut }
	/** The latest raid reports are on screen. */
	| { readonly kind: "seen" }
	| { readonly kind: "job"; readonly job: JobId };

/** Someone who would be left behind on a high-risk job. */
export interface LeftBehind {
	readonly id: number;
	readonly name: string;
	readonly look: number;
	readonly level: number;
	/** Cash per two minutes they bring in as a manager. */
	readonly rate: number;
}

/** Asked at the car on a high-risk job. Also shown again after reconnecting. */
export interface RescuePrompt {
	readonly people: ReadonlyArray<LeftBehind>;
	readonly reviveCost: number;
	/** True after reconnecting: the only choices are to forfeit the payout or leave them. */
	readonly resumed: boolean;
}

export type RescueAnswer = "return" | "leave" | "forfeit";

export type OperationReport = Report;
