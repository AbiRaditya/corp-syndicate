/** A family as it is saved. Plain data only: no maps, classes or functions. */

import { Night, RivalRecords } from "shared/night/night";
import { Caliber, OwnMeleeId } from "shared/combat/weapons";
import { Arms, Kit } from "shared/family/gear";
import { DefensePlan } from "shared/defense/plan";
import { RaidRecord } from "shared/raid/raidRules";
import { Purse } from "shared/shop/offers";
import { Social } from "shared/family/community/ties";
import { Bond } from "shared/family/home/bonds";
import { Deeds, Mark } from "shared/family/home/goals";
import { Memory } from "shared/family/home/memories";
import { Trust } from "shared/family/home/trust";
import { House } from "shared/family/house";
import { AttributeId, Scores } from "shared/family/people/attributes";
import { History } from "shared/family/people/history";
import { Outfit, Wardrobe } from "shared/family/wardrobe/outfit";
import { Clipping } from "shared/jobs/deeds";
import { CallRecord } from "shared/jobs/rotation";
import { RaidReport } from "shared/raid/settlement";

export type Specialty = "driver" | "enforcer" | "lookout" | "fixer";
export type Assignment = "field" | "guard" | "pool hall" | "garage" | "training" | "lead" | "reserve";
export type Building = "garage" | "lookout" | "clinic" | "warehouse" | "gym" | "pool hall";
export type TraitId =
	| "cautious"
	| "quick"
	| "steady"
	| "hothead"
	| "loyal"
	| "copycat"
	| "loner"
	| "grudge"
	| "greedy"
	| "showoff"
	| "scaredy"
	| "prankster"
	| "chatterbox"
	| "sleepyhead";
/** The five parts of a district. The pool hall is owned from the start. */
export type Area = "pool hall" | "garage row" | "market square" | "freight yard" | "viaduct crossing";

export type ChapterStep = "scout" | "favor" | "disrupt" | "prepare";

/** How far a family has come in one area's story. The rules are in campaign/chapters.ts. */
export interface ChapterRecord {
	/** What comes next. */
	step: ChapterStep;
	/** The trick they mean to use in the fight. */
	tactic?: string;
	/** The gap they marked in their own defense. */
	gap?: string;
	/** Who came along on the favor. */
	helper?: number;
}

/** What the pool hall can agree on with others. */
export type Agreement = "introduction" | "tool library" | "ringside" | "dock watch";
export type ProjectId = Building | Agreement;
export type Queue = "construction" | "contacts";

export interface Project {
	readonly what: ProjectId;
	/** Work put in so far. */
	done: number;
}

/** What is under way between operations. The rules are in projects.ts. */
export interface Works {
	construction?: Project;
	contacts?: Project;
	/** What the Boss would like to start next. */
	pins: Partial<Record<Queue, ProjectId>>;
	/** Where the project lead is helping. */
	lead?: Queue;
	/** Everything that was ever agreed. */
	agreements: Partial<Record<Agreement, boolean>>;
	/** The one line that is connected. */
	line?: Agreement;
	/** It was changed since the last success. */
	moved?: boolean;
	/** One extra treatment on the report on screen. */
	extra?: boolean;
}

/** Someone looking for work, exactly as they will be when they join. */
export interface Candidate {
	readonly name: string;
	readonly age: number;
	/** Which of the skin tones they have. */
	readonly complexion: number;
	/** The face they were born with, by id. See wardrobe/items.ts. */
	face?: string;
	/** Which jacket colour they came in. */
	readonly look: number;
	readonly specialty: Specialty;
	readonly trait: TraitId;
	/** Their life before the family, by id. See people/stories.ts. */
	readonly story: string;
	scores: Scores;
	/** What they came in, and their three looks. */
	wardrobe: Wardrobe;
	/** Two things they do not know about themselves yet. Never sent to a screen before they come out. */
	talents: Array<AttributeId>;
}

export interface Recruit extends Candidate {
	readonly id: number;
	readonly hiredAt: number;
	/** Promotion points that have not been spent. */
	points: number;
	/** How many of their talents have come out. */
	discovered: number;
	/** Operations in which they really used a skill. */
	melee: number;
	firearms: number;
	weapon: OwnMeleeId;
	assignment: Assignment;
	level: number;
	/** Paid contracts in charge of a business, counted towards their next mark. */
	managed: number;
	perks: Array<string>;
	/** Personal investments bought, 0 to 3. */
	invested: number;
	/** The first of them came from a mentor, for free. */
	gifted?: boolean;
	/** Protection, accessories and guns that are theirs for good. */
	kit: Kit;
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
	memories: Array<Memory>;
	/** What they think of the Boss, and why. */
	trust: Trust;
	/** What they have done that their own goal may ask for. */
	deeds: Deeds;
	/** When their goal came true. */
	goalDone?: number;
	/** Habits, scars and one lasting injury. Missing until there is something to tell. */
	history?: History;
	/** Server time they fell. Missing while they are alive. */
	fellAt?: number;
}

/** Someone in the founders' portrait, as they looked that day. */
export interface Founder {
	readonly id: number;
	readonly name: string;
	readonly specialty: Specialty;
	readonly look: number;
	readonly complexion: number;
	readonly face?: string;
	/** That day's clothes, whatever they wear now. */
	readonly outfit: Outfit;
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
	readonly complexion: number;
	readonly face?: string;
	/** The last thing they were pictured in. */
	readonly outfit: Outfit;
	readonly story: string;
	readonly hiredAt: number;
	readonly leftAt: number;
	readonly jobs: number;
	readonly rescues: number;
	readonly earned: number;
	readonly lastAssignment: Assignment;
	readonly memory: string;
	/** Nobody has said goodbye yet. */
	readonly farewell?: boolean;
	/** What was left on the stone. */
	readonly keepsake?: string;
	/** One of the stones along the path. */
	readonly onPath?: boolean;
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

/** Somebody in a picture: who it is, 0 for the Boss, and how they stood. */
export interface Posed {
	readonly id: number;
	readonly pose: string;
	/** Studs to the right of the middle, and behind the front row. */
	readonly across: number;
	readonly back: number;
}

/** Everybody who was there. It stays that way, whatever becomes of them. */
export interface FamilyPhotograph {
	readonly at: number;
	readonly who: ReadonlyArray<Posed>;
}

export interface FamilyState {
	version: number;
	name: string;
	/** The family's own name and colors, once the Boss has picked them. */
	house?: House;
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
	/** What the first two remember about each other. */
	sharedMemory: string;
	/** What the Boss wears, under their own head. */
	bossLook: Outfit;
	/** What the Boss carries. */
	bossWeapon: OwnMeleeId;
	bossKit: Kit;
	/** Nell's door is open for good. */
	metNell?: boolean;
	/** Rounds the family owns that are not set aside for the guards. */
	ammo: Record<Caliber, number>;
	/** Who carries the one gun on jobs and raids, and who carries it at home. */
	fieldArms?: Arms;
	homeArms?: Arms;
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
	/** What the Boss decided about somebody on a job, by job. The last time counts. */
	deeds: Record<string, string>;
	/** What the Ironvale Ledger wrote because of them, the newest last. */
	cuttings: Array<Clipping>;
	/** The picture on the wall of the hall, once somebody has taken one. */
	photograph?: FamilyPhotograph;
	/** Areas won. They are never lost again. */
	areas: Record<string, boolean>;
	/** Stories under way, by area. Areas already won need none. */
	chapters: Partial<Record<Area, ChapterRecord>>;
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
	/** Buildings and contacts being worked on. */
	works: Works;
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
	/** What two people are to each other, by both their ids. */
	bonds: Record<string, Bond>;
	/** What people's goals left in the pool hall. */
	marks: Array<Mark>;
	/** What they bought with Robux. */
	purse: Purse;
	/** What they have with other Bosses. */
	social: Social;
	/** The last things anyone said at home. */
	heard: Array<string>;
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
	/** A night they are in the middle of. */
	night?: Night;
	/** What happened with each of the rivals who are always there. */
	rivals: RivalRecords;
	/** The goal they keep on the pool table: an area, or one of the paths after the last stand. */
	pinned?: string;
	/** They have raided their own block for practice. */
	practicedHome?: boolean;
	/** A tester who sees what is still kept back for later rounds. */
	everything?: boolean;
	/** Whether the rescue lesson has been completed. */
	rescueLesson: boolean;
}
