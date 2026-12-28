/** What a Boss's own screen shows about alliances and the Motor Show. */

import { ShowPhase } from "shared/family/community/motorShow";

export interface AllianceView {
	readonly name: string;
	readonly members: ReadonlyArray<{ readonly id: number; readonly name: string; readonly leads: boolean }>;
	readonly mine: boolean;
	/** Joint jobs this week, and whether the photo has been taken. */
	readonly clears: number;
	readonly photo: boolean;
}

/** A car without a name. */
export interface BallotCar {
	readonly id: number;
	readonly paint?: string;
	readonly pose?: string;
}

export interface ShowView {
	readonly phase: ShowPhase;
	/** Server time. */
	readonly nextPart: number;
	readonly entered: boolean;
	readonly entries: number;
	readonly ballotsLeft: number;
	readonly ballot?: ReadonlyArray<BallotCar>;
	/** Last weekend's winner, or the finalists when it was too close. */
	readonly winner?: string;
	readonly finalists: ReadonlyArray<string>;
}

export interface CommunityView {
	readonly alliance?: AllianceView;
	readonly show: ShowView;
}

export type CommunityRequest =
	| { readonly kind: "found alliance"; readonly name: number }
	| { readonly kind: "leave alliance" }
	| { readonly kind: "enter show" }
	| { readonly kind: "ballot" }
	| { readonly kind: "vote"; readonly choice: number };
