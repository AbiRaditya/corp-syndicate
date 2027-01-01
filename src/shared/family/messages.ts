/** What the server and the management screens say to each other. */

import { OfferId, Purse } from "shared/shop/offers";
import { HabitId } from "shared/crew/tasks";
import { CommunityRequest, CommunityView } from "shared/family/community/view";
import { FamilyCard } from "shared/family/card";
import { DefensePlan } from "shared/defense/plan";
import { Agreement, Assignment, FamilyState, ProjectId, Queue } from "shared/family/familyTypes";
import { Caliber } from "shared/combat/weapons";
import { AccessoryId, Arms, GarmentId, GearId, Side } from "shared/family/gear";
import { Outfit, Slot } from "shared/family/wardrobe/outfit";
import { Conversation } from "shared/family/home/talk";
import { House } from "shared/family/house";
import { AttributeId } from "shared/family/people/attributes";
import { Report } from "shared/family/operations";
import { StyleKind } from "shared/family/style";
import { Shortcut } from "shared/family/testRound";
import { JobId } from "shared/jobs/catalog";
import { Goods } from "shared/raid/raidRules";
import { Target } from "shared/campaign/chapters";
import { Path } from "shared/campaign/paths";

/** Sent to the Boss whenever anything about their family changes. */
export interface FamilyView {
	readonly state: FamilyState;
	/** What can be spent now. Lower than what they own while a raid is on. */
	readonly spendable: Goods;
	/** On a job or in a raid, so nothing can be rearranged. */
	readonly busy: boolean;
	/** False when this place cannot save, such as an unpublished test. */
	readonly saved: boolean;
	/** Alliances and the Motor Show. Missing until the server has looked. */
	readonly community?: CommunityView;
}

/** Everything the Boss can ask for from the management screens. */
export type ManageRequest =
	| { readonly kind: "hire"; readonly index: number }
	| { readonly kind: "assign"; readonly id: number; readonly to: Assignment }
	/** Steps to the next weapon. */
	| { readonly kind: "weapon"; readonly id: number }
	/** Lead with a habit they have learned, or with none. */
	| { readonly kind: "habit"; readonly id: number; readonly habit?: HabitId }
	/** Healed marks can be hidden. What they cost stays. */
	| { readonly kind: "scars"; readonly id: number; readonly hidden: boolean }
	/** Turn flashes, shaking and vibration down, or back up. */
	| { readonly kind: "calm"; readonly on: boolean }
	| { readonly kind: "invest"; readonly id: number }
	/** Send exactly these two into the field. */
	| { readonly kind: "bring"; readonly ids: ReadonlyArray<number> }
	/** Stop and talk to somebody, from their portrait. */
	| { readonly kind: "talk"; readonly id: number }
	| {
			readonly kind: "answer";
			readonly id: number;
			readonly about: Conversation["about"];
			readonly choice: number;
	  }
	/** Put a stone along the path, or back among the others. */
	| { readonly kind: "path"; readonly id: number }
	/** Save one of someone's three looks. */
	| { readonly kind: "look"; readonly id: number; readonly slot: Slot; readonly outfit: Outfit }
	/** Put the family's colors on these people, in one of their looks. */
	| { readonly kind: "family colors"; readonly ids: ReadonlyArray<number>; readonly slot: Slot }
	/** The family's name and colors. */
	| { readonly kind: "house"; readonly house: House }
	| CommunityRequest
	/** Open Roblox's own purchase window. */
	| { readonly kind: "buy"; readonly offer: OfferId }
	| { readonly kind: "party" }
	/** Matching velvet for these people, from Midnight Tailor. */
	| { readonly kind: "tailor"; readonly ids: ReadonlyArray<number>; readonly color: string }
	/** Free choices that come with a collection. */
	| { readonly kind: "theme"; readonly deco: boolean; readonly backdrop?: Purse["backdrop"] }
	/** Show Rosa's token at the night window. */
	| { readonly kind: "meet nell" }
	/** For one person by id, or 0 for the Boss. */
	| { readonly kind: "buy gear"; readonly who: number; readonly item: GearId }
	/** Put it on, or take it off when it is on. */
	| { readonly kind: "wear gear"; readonly who: number; readonly item: GarmentId | AccessoryId }
	| { readonly kind: "buy rounds"; readonly gun: Caliber }
	/** Who carries the one gun on this side. Nobody when missing. */
	| { readonly kind: "arm"; readonly side: Side; readonly arms?: Arms }
	/** Spend promotion points: how many on which attribute. */
	| { readonly kind: "train"; readonly id: number; readonly spend: Partial<Record<AttributeId, number>> }
	| { readonly kind: "perk"; readonly id: number; readonly perk: string }
	/** Pay for a building or an agreement and start on it. */
	| { readonly kind: "build"; readonly what: ProjectId }
	/** Remember what to start next, or forget it. */
	| { readonly kind: "pin"; readonly what: ProjectId }
	/** Where the project lead helps. */
	| { readonly kind: "lead"; readonly queue: Queue }
	/** The one line on the switchboard, or none. */
	| { readonly kind: "line"; readonly line?: Agreement }
	/** The report has been closed. */
	| { readonly kind: "report read" }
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
	/** Go on with an area's story, or see one of its scenes again for fun. */
	| { readonly kind: "chapter"; readonly area: Target; readonly again?: "scout" | "favor" | "disrupt" }
	/** Keep this goal on the pool table, or let go of it. */
	| { readonly kind: "goal"; readonly goal: Target | Path }
	/** A free rehearsal of carrying somebody out. */
	| { readonly kind: "drill" }
	/** Change the trick for the fight. */
	| { readonly kind: "tactic"; readonly area: Target; readonly tactic: string }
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
	readonly complexion: number;
	readonly face?: string;
	readonly outfit: Outfit;
	readonly level: number;
	/** Cash per two minutes they bring in as a manager. */
	readonly rate: number;
	/** Family cash put into them, which would be lost with them. */
	readonly invested: number;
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
	/** Their own choices about visitors, on their own card. */
	readonly doors?: { readonly closed: boolean; readonly garden: boolean };
	/** Why their block cannot be visited. Missing when it can. */
	readonly visitProblem?: string;
	/** Why they cannot do a job together now. */
	readonly jobProblem?: string;
	/** Why they cannot be invited into the alliance. */
	readonly allianceProblem?: string;
	/** How the rivalry stands, once both agreed to one. */
	readonly rivalry?: string;
	/** Why the owner cannot be invited to practice. Missing when they can. */
	readonly problem?: string;
}

export type InviteAbout = "practice" | "rivalry" | "two cars" | "alliance";

/** Another Boss would like to do something together, such as practice against this family's plan. */
export interface Invitation {
	readonly from: string;
	readonly about: InviteAbout;
	/** Server time. */
	readonly endsAt: number;
}

export type ChallengeRequest =
	| { readonly kind: "invite"; readonly id: number; readonly about: InviteAbout }
	| { readonly kind: "visit"; readonly id: number }
	| { readonly kind: "end rivalry"; readonly id: number }
	/** Whether anyone may visit, and whether they may see the quiet garden. */
	| { readonly kind: "doors"; readonly closed: boolean; readonly garden: boolean }
	| { readonly kind: "answer"; readonly yes: boolean }
	/** Turn invitations off or on until they leave. */
	| { readonly kind: "mute"; readonly on: boolean };

export type RescueAnswer = "return" | "leave" | "forfeit";

export type OperationReport = Report;
