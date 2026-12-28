/** What every management screen needs: the family, a way to ask the server, and a way to double-check. */

import React from "@rbxts/react";
import { FamilyView, ManageRequest } from "shared/family/messages";
import { RaidBoard, RaidRequest } from "shared/remotes";

/** A question before something that cannot be undone. */
export interface Question {
	readonly title: string;
	readonly label?: string;
	readonly lines: ReadonlyArray<string>;
	readonly yes: string;
	readonly no: string;
	readonly request: ManageRequest;
}

/** "style", "gear", "house", "club" and "offers" are pages of the family tab. */
export type TabId =
	| "family"
	| "style"
	| "gear"
	| "house"
	| "club"
	| "offers"
	| "hire"
	| "district"
	| "jobs"
	| "raid"
	| "memorial";

export interface Desk {
	readonly view: FamilyView;
	readonly send: (request: ManageRequest) => void;
	readonly ask: (question: Question) => void;
	readonly goTo: (tab: TabId) => void;
	/** Who can be raided. Missing until the server has answered. */
	readonly board: RaidBoard | undefined;
	/** Look again. The answer arrives in `board`. */
	readonly scout: () => void;
	readonly raid: (request: RaidRequest) => void;
}

export const DeskContext = React.createContext<Desk | undefined>(undefined);

export function useDesk(): Desk {
	return React.useContext(DeskContext)!;
}
