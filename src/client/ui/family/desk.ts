/** What every screen needs: the family, a way to ask the server, and the way back. */

import React from "@rbxts/react";
import { FamilyView, ManageRequest } from "shared/family/messages";
import { NightRequest } from "shared/night/requests";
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

export type TabId =
	| "home"
	/** The wall, and the pages beside it. */
	| "family"
	| "hire"
	| "business"
	| "clinic"
	| "history"
	| "memorial"
	/** One person: `about` is their id. */
	| "person"
	/** The pad beside the phone: `about` is which job. */
	| "jobs"
	/** Before the door: whose block it is going to be. */
	| "night"
	| "district"
	/** Before the fight for an area: `about` is which one. */
	| "plan"
	| "defense"
	| "gear"
	| "raid"
	| "strip"
	| "style"
	| "house"
	| "club"
	| "offers"
	| "settings";

/** Somewhere to go, and what to look at there. */
export interface Place {
	readonly tab: TabId;
	readonly about?: string | number;
}

export interface Desk {
	readonly view: FamilyView;
	readonly place: Place;
	readonly send: (request: ManageRequest) => void;
	/** The server has not answered the last request yet. */
	readonly waiting: boolean;
	readonly ask: (question: Question) => void;
	/** One layer deeper. Back returns here, with everything as it was. */
	readonly goTo: (tab: TabId, about?: string | number) => void;
	/** One of the main rooms, with only the back room behind it. */
	readonly start: (tab: TabId) => void;
	readonly back: () => void;
	readonly close: () => void;
	/** What was picked and how far lists were scrolled, by name. It outlives the pages. */
	readonly kept: Map<string, defined>;
	/** Who can be raided. Missing until the server has answered. */
	readonly board: RaidBoard | undefined;
	/** Look again. The answer arrives in `board`. */
	readonly scout: () => void;
	readonly raid: (request: RaidRequest) => void;
	/** Anything a Boss can ask for on a night. The answer is the next view. */
	readonly night: (request: NightRequest) => void;
}

export const DeskContext = React.createContext<Desk | undefined>(undefined);

export function useDesk(): Desk {
	return React.useContext(DeskContext)!;
}

/** State that is still there after going somewhere else and back. */
export function useKept<T extends defined>(name: string, first: T): readonly [T, (value: T) => void] {
	const { kept } = useDesk();
	const [value, setValue] = React.useState<T>(() => (kept.get(name) as T | undefined) ?? first);
	const keep = (to: T) => {
		kept.set(name, to);
		setValue(to);
	};
	return [value, keep];
}
