/**
 * What a deployed crew can see and do together, as plain data. choose.ts turns
 * it into one task each, and crewBrain.ts carries that task out.
 */

import { Point } from "shared/carry/carryRules";
import { CrewOrder } from "shared/crew/orders";
import { Specialty, TraitId } from "shared/family/familyTypes";

export type HabitId = "watch" | "courier" | "responder";

/** Why somebody is doing it. The portrait and the debug view both say so. */
export type Reason = "order" | "carry" | "emergency" | "protect" | "objective" | "support";

export interface Task {
	readonly order: CrewOrder;
	readonly reason: Reason;
	/** Only one person at a time can have this. */
	readonly claim?: string;
	/** Set when this is who they are, more than what was needed. The portrait says so. */
	readonly trait?: TraitId;
	/** What the portrait says about it. */
	readonly line?: string;
}

/** One member of the crew who is on their feet. */
export interface Helper {
	readonly id: string;
	readonly name: string;
	/** The saved place in the crew. Settles what nothing else does. */
	readonly slot: number;
	readonly at: Point;
	readonly trait: TraitId;
	readonly specialty: Specialty;
	readonly habit?: HabitId;
	readonly holding: "nothing" | "loot" | "person";
	/** Studs a second with empty hands, with loot and with somebody over the shoulder. */
	readonly pace: number;
	readonly carryPace: number;
	readonly allyPace: number;
	readonly pickupSeconds: number;
	readonly liftSeconds: number;
	readonly shutterSeconds: number;
	/** What the Boss told them, for as long as it counts. */
	readonly given?: CrewOrder;
	readonly current?: Task;
	/** What they could not get to. Somebody else may still try. */
	readonly givenUp?: ReadonlySet<string>;
}

export interface Threat {
	readonly id: string;
	readonly at: Point;
	/** Knocked one of us down. */
	readonly wronged?: boolean;
}

export interface Cargo {
	readonly id: number;
	readonly at: Point;
	/** Where it has to go. */
	readonly to: Point;
	/** In dollars. */
	readonly worth?: number;
}

export interface Casualty {
	readonly id: string;
	readonly name: string;
	readonly at: Point;
	/** Where they are safe. A Boss is helped up on the spot. */
	readonly to?: Point;
	/** Seconds until it is too late, when there is such a moment. */
	readonly left?: number;
	/** Already in somebody's arms. */
	readonly carried: boolean;
}

export interface Shutter {
	readonly id: string;
	readonly at: Point;
}

/** Everything the crew knows at this moment. Nothing in here was seen through a wall. */
export interface Situation {
	readonly helpers: ReadonlyArray<Helper>;
	readonly boss: {
		readonly id: string;
		readonly at: Point;
		readonly up: boolean;
		readonly holding: boolean;
		/** Who they are fighting right now. */
		readonly fighting?: string;
		/** Badly enough to need a hand with it. */
		readonly hurt?: boolean;
	};
	readonly threats: ReadonlyArray<Threat>;
	/** Free, and the Boss has opened the way to it. */
	readonly cargo: ReadonlyArray<Cargo>;
	/** Where the next one is about to land. */
	readonly arriving?: Point;
	readonly casualties: ReadonlyArray<Casualty>;
	readonly shutters: ReadonlyArray<Shutter>;
	/** Who already has something: the Boss with their own hands, or a friend's crew. */
	readonly heldBy: (claim: string) => string | undefined;
}

export const lootClaim = (id: number): string => `loot ${id}`;
export const personClaim = (id: string): string => `person ${id}`;
export const shutterClaim = (id: string): string => `shutter ${id}`;
