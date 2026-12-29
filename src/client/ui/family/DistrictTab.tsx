/** The district board: the streets, what is being built, who stands where, who owes a favor, and what the next win brings. */

import React from "@rbxts/react";
import { ContactsView } from "client/ui/family/ContactsView";
import { useDesk, useKept } from "client/ui/family/desk";
import { FacilitiesView } from "client/ui/family/FacilitiesView";
import { NextView } from "client/ui/family/NextView";
import { View } from "client/ui/family/Page";
import { PeopleView } from "client/ui/family/PeopleView";
import { StreetsView } from "client/ui/family/StreetsView";
import { FamilyState } from "shared/family/familyTypes";
import { hasToken, canMeetNell } from "shared/family/gear";
import { streetsOf } from "shared/family/leads";
import { isAgreement, isProject } from "shared/family/projects";

type BoardView = "streets" | "facilities" | "people" | "contacts" | "next";

/** What every view of the board gets, so they all sit in the same frame. */
export interface BoardPage {
	readonly views: ReadonlyArray<View>;
	readonly view: string;
	readonly onView: (id: string) => void;
}

function viewsOf(state: FamilyState): ReadonlyArray<View> {
	return [
		{ id: "streets", title: "Streets", mark: streetsOf(state).some((street) => street.phase === "prepare") },
		{ id: "facilities", title: "Facilities" },
		{ id: "people", title: "People" },
		{
			id: "contacts",
			title: "Contacts",
			mark: canMeetNell(state) || (hasToken(state) && state.works.contacts === undefined),
		},
		{ id: "next", title: "Next operation" },
	];
}

/** A lead can point at one building, one contact or one view. */
function viewFor(about: string | number | undefined): BoardView | undefined {
	if (about === undefined) return undefined;
	if (isAgreement(about)) return "contacts";
	return isProject(about) ? "facilities" : (about as BoardView);
}

export function DistrictTab() {
	const { view, place, kept } = useDesk();
	const wanted = viewFor(place.about);
	const [shown, show] = useKept<BoardView>("board", "streets");
	// Arriving with something to show opens there once. After that, whatever was open last.
	const first = React.useRef(wanted);
	if (first.current !== undefined) {
		if (isProject(place.about)) kept.set(first.current === "contacts" ? "contact" : "facility", place.about);
		kept.set("board", first.current);
	}
	const here = first.current ?? shown;
	const page: BoardPage = {
		views: viewsOf(view.state),
		view: here,
		onView: (id) => {
			first.current = undefined;
			show(id as BoardView);
		},
	};
	if (here === "facilities") return <FacilitiesView page={page} />;
	if (here === "people") return <PeopleView page={page} />;
	if (here === "contacts") return <ContactsView page={page} />;
	if (here === "next") return <NextView page={page} />;
	return <StreetsView page={page} streets={streetsOf(view.state)} />;
}
