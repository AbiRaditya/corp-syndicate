/** A family as it is saved. Plain data only: no maps, classes or functions. */

import { GunId, MeleeId } from "shared/combat/weapons";
import { DefensePlan } from "shared/defense/plan";
import { RaidRecord } from "shared/raid/raidRules";
import { CallRecord } from "shared/jobs/rotation";
import { RaidReport } from "shared/raid/settlement";

export type Specialty = "driver" | "enforcer" | "lookout" | "fixer";
export type Assignment = "field" | "guard" | "pool hall" | "garage" | "training" | "reserve";
export type Building = "garage" | "lookout" | "clinic" | "warehouse" | "gym" | "pool hall";
export type TraitId = "cautious" | "quick" | "steady";
/** The five parts of a district. The pool hall is owned from the start. */
export type Area = "pool hall" | "garage row" | "market square" | "freight yard" | "viaduct crossing";

export interface Recruit {
	readonly id: number;
	readonly name: string;
	readonly specialty: Specialty;
	readonly trait: TraitId;
	/** Which jacket colour they wear. */
	readonly look: number;
	readonly hiredAt: number;
	weapon: MeleeId;
	assignment: Assignment;
	level: number;
	/** Paid contracts in charge of a business, counted towards their next mark. */
	managed: number;
	perks: Array<string>;
	/** Personal investments bought, 0 to 3. */
	invested: number;
	/** Operations they still have to sit out. */
	injury: number;
	/** Getting over a revival, which no clinic can hurry. */
	revived?: boolean;
	mentorName?: string;
	jobs: number;
	raids: number;
	rescues: number;
	earned: number;
	/** The latest things worth remembering, newest last. */
	memories: Array<string>;
	/** Server time they fell. Missing while they are alive. */
	fellAt?: number;
}

export interface Candidate {
	readonly name: string;
	readonly specialty: Specialty;
	readonly trait: TraitId;
	readonly look: number;
}

/** Someone in the founders' portrait, as they looked that day. */
export interface Founder {
	readonly id: number;
	readonly name: string;
	readonly specialty: Specialty;
	readonly look: number;
}

/** How the family looks on the Strip. The items are in style.ts. */
export interface FamilyStyle {
	/** By item id. */
	owned: Record<string, boolean>;
	paint?: string;
	suit?: string;
	pose?: string;
	/** The recruit who stands beside the car. */
	friend?: number;
	/** The free first picks have been made. */
	chosen: boolean;
}

/** What stays of someone who has gone for good. */
export interface Memorial {
	readonly id: number;
	readonly name: string;
	readonly specialty: Specialty;
	readonly level: number;
	readonly look: number;
	readonly hiredAt: number;
	readonly leftAt: number;
	readonly jobs: number;
	readonly rescues: number;
	readonly earned: number;
	readonly lastAssignment: Assignment;
	readonly memory: string;
}

/** Something precious a family earned, or took. Each one exists once. */
export interface Jewel {
	readonly id: string;
	readonly kind: "ring" | "watch" | "chain";
	/** The family that first earned it. */
	readonly origin: string;
	readonly madeAt: number;
	/** When it last changed hands, if it has. */
	readonly takenAt?: number;
}

/** A gift from the neighbors, with the story behind it. */
export interface Keepsake {
	readonly kind: "ignition key" | "pocket watch" | "framed receipt" | "block photograph";
	readonly sender: string;
	readonly note: string;
	readonly at: number;
	/** The recruit it thanks, if one stood out. */
	readonly hero?: string;
}

/** A raid that had started but not settled when this was saved. */
export interface PendingRaid {
	readonly id: string;
	readonly role: "attacker" | "defender";
	/** What the outfitter was paid. It comes back if the raid never finished. */
	readonly fee: number;
	readonly rivalId: number;
	/** After this, no result means nothing changed hands. */
	readonly settledBy: number;
}

/** A high-risk job that stopped while someone was still down inside. */
export interface PendingRescue {
	/** The job's result id, so it is settled once. */
	readonly id: string;
	readonly crew: Array<number>;
	readonly managers: Array<{ readonly id: number; readonly rate: number }>;
	/** Still down and not carried out. */
	readonly left: Array<number>;
	/** Carried to the car. */
	readonly saved: Array<number>;
	/** Cases in the car. */
	readonly cases: number;
}

export interface FamilyState {
	version: number;
	name: string;
	cash: number;
	crates: number;
	/** The Boss's own money, for looks only. */
	wallet: number;
	style: FamilyStyle;
	/** The first four, in the order they joined. */
	founders: Array<Founder>;
	/** Rivals this family lost nothing to, by id, until there are enough for the Untouchable sign. */
	stopped: Array<number>;
	nextId: number;
	/** What the Boss carries. */
	bossWeapon: MeleeId;
	/** For the friends' round: a gun for the Boss, with a full allowance every time. */
	testGun?: GunId;
	/** Fights without flashes, shaking and vibration. */
	calm?: boolean;
	recruits: Array<Recruit>;
	candidates: Array<Candidate>;
	/** Free hires left from the opening. */
	freeHires: number;
	/** Completed operations since new faces last came by. */
	sinceCandidates: number;
	/** One paid hire from each group of faces. */
	hiredFromGroup: boolean;
	/** Whether the first job has been cleared. */
	opened: boolean;
	/** Paid contracts cleared at least once. */
	cleared: Record<string, boolean>;
	/** Which versions of each job they have played. */
	calls: Record<string, CallRecord>;
	/** Areas won. They are never lost again. */
	areas: Record<string, boolean>;
	/** Standing in the neighborhood. Never needed for anything that works. */
	reputation: number;
	/** The clinic has a treatment ready. */
	treatment: boolean;
	/** Who carries the family's one radio in the field, and at home. */
	radioField?: number;
	radioHome?: number;
	jewelry: Array<Jewel>;
	/** The one piece kept in the vault, out of anyone's reach. */
	vaulted?: string;
	/** Which piece stands in the case. The newest when missing. */
	shown?: string;
	album: Array<Keepsake>;
	/** The plan that defends the block, and one still being worked on. */
	defense: DefensePlan;
	draft?: DefensePlan;
	plansPublished: number;
	/** Published a new plan after losing something to a raid. */
	rebuilt: boolean;
	/** What this family has done at least once, by title. */
	milestones: Record<string, boolean>;
	/** Pool hall extensions bought, 0 to 3. */
	seatsBought: number;
	built: Record<string, boolean>;
	graves: Array<Memorial>;
	alumni: Array<Memorial>;
	raid: RaidRecord;
	/** The latest raids, newest last, for looking back at. */
	reports: Array<RaidReport>;
	/** Reports the Boss has not seen yet. */
	unread: number;
	/** Results already paid, newest last, so none is ever paid twice. */
	paid: Array<string>;
	pendingRaid?: PendingRaid;
	pendingRescue?: PendingRescue;
	/** Whether the rescue lesson has been completed. */
	rescueLesson: boolean;
}
