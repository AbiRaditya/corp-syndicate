/** What the server and the management screens say to each other. */

import { FamilyCard } from "shared/family/card";
import { DefensePlan } from "shared/defense/plan";
import { Assignment, Building, FamilyState } from "shared/family/familyTypes";
import { Report } from "shared/family/operations";
import { StyleKind } from "shared/family/style";
import { Shortcut } from "shared/family/testRound";
import { JobId } from "shared/jobs/catalog";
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
	/** Turn flashes, shaking and vibration down, or back up. */
	| { readonly kind: "calm"; readonly on: boolean }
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
	/** The free suit, paint and pose, and who stands beside the car. */
	| {
			readonly kind: "first look";
			readonly picks: Record<StyleKind, string>;
			readonly friend: number;
	  }
	/** Style items, by id. Buying one puts it on. */
	| { readonly kind: "buy style"; readonly item: string }
	| { readonly kind: "wear"; readonly item: string }
	/** Who stands beside the car. Nobody when missing. */
	| { readonly kind: "feature"; readonly id?: number }
	/** A shortcut for the friends' test round. */
	| { readonly kind: "shortcut"; readonly what: Shortcut }
	/** The latest raid reports are on screen. */
	| { readonly kind: "seen" }
	/** A favorite version, "retry" for the setup they failed, or missing for a surprise. */
	| { readonly kind: "job"; readonly job: JobId; readonly version?: string };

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

/** A family's card, for the Boss who tapped their car. */
export interface CardView {
	readonly card: FamilyCard;
	readonly mine: boolean;
	/** On the Boss's own card: whether invitations are turned off. */
	readonly muted: boolean;
	/** Why the owner cannot be invited to practice. Missing when they can. */
	readonly problem?: string;
}

/** Another Boss would like to practice against this family's plan. */
export interface Invitation {
	readonly from: string;
	/** Server time. */
	readonly endsAt: number;
}

export type ChallengeRequest =
	| { readonly kind: "invite"; readonly id: number }
	| { readonly kind: "answer"; readonly yes: boolean }
	/** Turn invitations off or on until they leave. */
	| { readonly kind: "mute"; readonly on: boolean };

export type RescueAnswer = "return" | "leave" | "forfeit";

export type OperationReport = Report;
