/** Who the family knows: introductions and agreements to earn, and the one line on the switchboard. */

import React from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import type { BoardPage } from "client/ui/family/DistrictTab";
import { Button, Kicker, Note, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { ProjectPaper } from "client/ui/family/ProjectPaper";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { assignedTo, VETERAN_LEVEL } from "shared/family/familyRules";
import { whyNot } from "shared/family/familyText";
import { Agreement, FamilyState } from "shared/family/familyTypes";
import { canMeetNell, tokenNeeds } from "shared/family/gear";
import { AGREEMENT_LIST, AGREEMENTS, connect, isFinished, projectNeeds, startProject } from "shared/family/projects";

/** Every condition for Nell by itself, so it is clear which one is missing. */
function nellChecks(state: FamilyState): Array<React.Element> {
	const open = state.metNell === true;
	const needs = tokenNeeds(state);
	const check = (label: string, done: boolean) => (
		<Row key={label} label={label} value={done ? "Done" : "Not yet"} tone={done ? "good" : "bad"} />
	);
	return [
		check("Own the Freight Yard", open || state.areas["freight yard"] === true),
		check(
			`Somebody reached level ${VETERAN_LEVEL}`,
			open || needs.every((need) => need.find("Veteran")[0] === undefined),
		),
		check("Rosa's introduction", open || state.works.agreements.introduction === true),
		check("Meet Nell", open),
	];
}

function stateOf(state: FamilyState, what: Agreement): string {
	const { works } = state;
	if (works.line === what) return "Connected";
	if (isFinished(state, what)) return what === "introduction" && state.metNell !== true ? "Meet her" : "Agreed";
	if (works.contacts?.what === what) return `${works.contacts.done} / ${AGREEMENTS[what].work}`;
	return projectNeeds(state, what).size() > 0 ? "Locked" : "Free";
}

export function ContactsView({ page }: { readonly page: BoardPage }) {
	const { view, send, goTo, start } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const { works } = state;
	const [picked, pick] = useKept<Agreement>("contact", "introduction");
	const { title, text, wired } = AGREEMENTS[picked];
	const done = isFinished(state, picked);
	const running = works.contacts?.what === picked;
	const [lead] = assignedTo(state, "lead");
	const connected = works.line === picked;
	const wiring = done && wired;
	const why = wiring
		? whyNot(state, spendable, (copy) => connect(copy, connected ? undefined : picked))
		: !done && !running
			? whyNot(state, spendable, (copy, pay) => startProject(copy, picked, pay))
			: undefined;
	const meeting = picked === "introduction" && canMeetNell(state);
	const pinned = works.pins.contacts === picked;
	return (
		<Page
			{...page}
			kicker={`District / ${works.line !== undefined ? `Connected to ${AGREEMENTS[works.line].title}` : "No line connected"}`}
			title="Contacts"
			why={why}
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
				!done && !running && (
					<Button
						key="Start"
						kind="main"
						sends={true}
						width="text"
						text="Start · Free"
						disabled={why !== undefined}
						onPress={() => send({ kind: "build", what: picked })}
					/>
				),
				running && lead !== undefined && works.lead !== "contacts" && (
					<Button
						key="Lead"
						text="Send the lead here"
						sends={true}
						width="text"
						onPress={() => send({ kind: "lead", queue: "contacts" })}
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
				running && lead !== undefined && works.lead === "contacts" && (
					<Button key="Job" kind="main" text="Choose a job" width="text" onPress={() => start("jobs")} />
				),
				wiring && (
					<Button
						key="Wire"
						kind="main"
						sends={true}
						width="text"
						text={connected ? "Disconnect" : "Connect this line"}
						disabled={why !== undefined}
						onPress={() => send({ kind: "line", line: connected ? undefined : picked })}
					/>
				),
				meeting && (
					<Button
						key="Meet"
						kind="main"
						sends={true}
						width="text"
						text="Meet Nell"
						onPress={() => send({ kind: "meet nell" })}
					/>
				),
				state.metNell === true && picked === "introduction" && (
					<Button key="Nell" kind="main" text="Nell's counter" width="text" onPress={() => goTo("gear")} />
				),
			]}
		>
			<Split shares={compact ? [0.46, 0.54] : [0.5, 0.5]}>
				<Side keep="contacts" gap={compact ? 6 : 10}>
					{AGREEMENT_LIST.map((each) => {
						const said = stateOf(state, each);
						return (
							<Pick
								key={each}
								title={AGREEMENTS[each].title}
								note={
									compact
										? undefined
										: `${AGREEMENTS[each].text}${works.pins.contacts === each ? " · pinned next" : ""}`
								}
								value={said}
								valueTone={
									said === "Connected" || said === "Agreed"
										? "good"
										: said === "Locked"
											? "faded"
											: "accent"
								}
								picked={each === picked}
								slim={compact}
								onPress={() => pick(each)}
							/>
						);
					})}
					<Kicker text="The switchboard" />
					<Note text="One agreement can be connected at a time. The operator can change it once after every win." />
				</Side>
				<ProjectPaper
					what={picked}
					kicker={picked === "introduction" ? "Nell / The Night Window" : "Agreement / Free"}
					text={text}
				>
					{picked === "introduction" && nellChecks(state)}
					{wired && done && (
						<Row
							label="Switchboard"
							value={connected ? "Connected" : "Not connected"}
							tone={connected ? "good" : "faded"}
						/>
					)}
					{wired && done && !connected && (
						<Text size="small" text={`${title} only helps while its line is connected.`} />
					)}
				</ProjectPaper>
			</Split>
		</Page>
	);
}
