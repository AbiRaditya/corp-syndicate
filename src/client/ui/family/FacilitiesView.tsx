/** What the family can build, one project at a time. */

import React from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import type { BoardPage } from "client/ui/family/DistrictTab";
import { Button, Note } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { ProjectPaper } from "client/ui/family/ProjectPaper";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { AREA_OF, assignedTo, BUILDINGS, LAST_SEATS, SEATS, titleCase } from "shared/family/familyRules";
import { whyNot } from "shared/family/familyText";
import { Building, FamilyState } from "shared/family/familyTypes";
import {
	BUILDING_LIST,
	costOf,
	isFinished,
	projectNeeds,
	projectTitle,
	startProject,
	workOf,
} from "shared/family/projects";
import { reviveWarning } from "shared/family/safety";

/** "Clinic: treatment room" is a place and what goes in it. */
function partsOf(state: FamilyState, what: Building): readonly [string, string] {
	if (what === "pool hall") return ["Pool hall", projectTitle(state, what)];
	const [place, room] = BUILDINGS[what].title.split(": ");
	return [place, `${room.sub(1, 1).upper()}${room.sub(2)}`];
}

function textOf(state: FamilyState, what: Building): string {
	if (what !== "pool hall") return BUILDINGS[what].text;
	const larger = SEATS[math.min(state.seatsBought + 1, LAST_SEATS)];
	return `${larger.slots} seats in all, instead of ${SEATS[state.seatsBought].slots}`;
}

export function FacilitiesView({ page }: { readonly page: BoardPage }) {
	const { view, send, start } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const { works } = state;
	const [picked, pick] = useKept<Building>(
		"facility",
		(works.construction?.what as Building | undefined) ??
			BUILDING_LIST.find((each) => !isFinished(state, each) && projectNeeds(state, each).size() === 0) ??
			"garage",
	);
	const running = works.construction?.what === picked;
	const done = isFinished(state, picked);
	const why = running || done ? undefined : whyNot(state, spendable, (copy, pay) => startProject(copy, picked, pay));
	const cost = costOf(state, picked);
	const pinned = works.pins.construction === picked;
	const [lead] = assignedTo(state, "lead");
	const [place] = partsOf(state, picked);
	return (
		<Page
			{...page}
			kicker={`District / ${works.construction !== undefined ? `Building ${projectTitle(state, works.construction.what)}` : "The builders are free"}`}
			title="Facilities"
			why={why}
			caution={running || done ? undefined : reviveWarning(state, cost.cash)}
			right={[
				!done && !running && (
					<Button
						key="Pin"
						text={pinned ? "Unpin" : "Pin next"}
						kind={pinned ? "picked" : "plain"}
						sends={true}
						width="text"
						onPress={() => send({ kind: "pin", what: picked })}
					/>
				),
				running && lead !== undefined && works.lead !== "construction" && (
					<Button
						key="Lead"
						text="Send the lead here"
						sends={true}
						width="text"
						onPress={() => send({ kind: "lead", queue: "construction" })}
					/>
				),
				running && lead === undefined && (
					<Button
						key="Assign"
						kind="main"
						text="Assign a lead"
						width="text"
						onPress={() => page.onView("people")}
					/>
				),
				running && lead !== undefined && works.lead === "construction" && (
					<Button key="Job" kind="main" text="Choose a job" width="text" onPress={() => start("jobs")} />
				),
				!done && !running && (
					<Button
						key="Start"
						kind="main"
						sends={true}
						width="text"
						text={compact ? "Start project" : `Start · ${money(cost.cash)} + ${crateCount(cost.crates)}`}
						disabled={why !== undefined}
						onPress={() => send({ kind: "build", what: picked })}
					/>
				),
			]}
		>
			<Split shares={compact ? [0.46, 0.54] : [0.54, 0.46]}>
				<Side keep="facilities" gap={compact ? 6 : 10}>
					{BUILDING_LIST.map((each) => {
						const [where, room] = partsOf(state, each);
						const price = costOf(state, each);
						const finished = isFinished(state, each);
						const building = works.construction?.what === each;
						const locked = projectNeeds(state, each).size() > 0;
						const area = each === "pool hall" ? undefined : AREA_OF[each];
						return (
							<Pick
								key={each}
								title={room}
								note={
									locked && area !== undefined && !finished
										? `${where} · take ${titleCase(area)} first`
										: `${where}${works.pins.construction === each ? " · pinned next" : ""}`
								}
								noteTone={locked && !finished ? "bad" : "faded"}
								value={
									finished
										? "Done"
										: building
											? `${works.construction!.done} / ${workOf(state, each)}`
											: money(price.cash)
								}
								valueTone={finished ? "good" : locked ? "faded" : "accent"}
								picked={each === picked}
								slim={compact}
								onPress={() => pick(each)}
							/>
						);
					})}
					<Note text="Pin what comes next for free. Nothing starts by itself." />
				</Side>
				<ProjectPaper what={picked} kicker={place} text={textOf(state, picked)} />
			</Split>
		</Page>
	);
}
