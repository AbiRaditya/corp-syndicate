/** Who holds which street and what to do about it. Draws whatever streets it is given. */

import React from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import type { BoardPage } from "client/ui/family/DistrictTab";
import { Button, Heading, Kicker, Line, Rule, Tag, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/facts";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { StreetMap } from "client/ui/family/StreetMap";
import { Tone, useSizes } from "client/ui/family/theme";
import { AREA_OF, AREAS, areasHeld, BUILDINGS } from "shared/family/familyRules";
import { Area } from "shared/family/familyTypes";
import { familyTitle } from "shared/family/house";
import { Street, StreetPhase } from "shared/family/leads";
import { BUILDING_LIST } from "shared/family/projects";

const PHASES: Record<StreetPhase, { readonly title: string; readonly tone: Tone }> = {
	locked: { title: "Locked", tone: "faded" },
	scout: { title: "Scout", tone: "accent" },
	favor: { title: "Favor", tone: "accent" },
	disrupt: { title: "Disrupt", tone: "accent" },
	prepare: { title: "Showdown", tone: "accent" },
	owned: { title: "Yours", tone: "good" },
};
/** The way from a first look to owning it. */
const STEPS: ReadonlyArray<StreetPhase> = ["scout", "favor", "disrupt", "prepare", "owned"];

function StreetCard({ street }: { readonly street: Street }) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const { area, title, phase, text, gain, lock, rival, contact } = street;
	const { title: called, tone } = PHASES[phase];
	const buildings = BUILDING_LIST.mapFiltered((each) =>
		each !== "pool hall" && AREA_OF[each] === area ? each : undefined,
	);
	const step = STEPS.indexOf(phase);
	return (
		<Side key={area} on="panel" gap={compact ? 6 : 10}>
			<Line center={true}>
				<Tag text={called} tone={tone} />
				{step >= 0 && phase !== "owned" && rival !== undefined && (
					<Tag text={`Step ${step + 1} of ${STEPS.size() - 1}`} tone="faded" />
				)}
			</Line>
			<Heading text={title} size="title" />
			<Text size={compact ? "small" : "body"} text={phase === "owned" ? `${text}.` : `${text}.`} />
			<Rule />
			{rival !== undefined && <Row label="Held by" value={rival} tone="bad" />}
			{contact !== undefined && <Row label="Asked for help" value={contact} />}
			<Kicker text={phase === "owned" ? "Gave you" : "Opens"} />
			<Text size="small" face="strong" text={gain} />
			{buildings.map((each) => (
				<Row
					key={each}
					label={BUILDINGS[each].title}
					value={
						state.built[each] === true
							? "Finished"
							: state.works.construction?.what === each
								? "Being built"
								: phase === "owned"
									? "Can be built"
									: "Not yet"
					}
					tone={state.built[each] === true ? "good" : phase === "owned" ? "accent" : "faded"}
				/>
			))}
			{lock !== undefined && <Text size="small" face="strong" tone="bad" text={`${lock}.`} />}
		</Side>
	);
}

export function StreetsView({ page, streets }: { readonly page: BoardPage; readonly streets: ReadonlyArray<Street> }) {
	const { view, goTo, send, kept } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const ready = streets.find((street) => street.phase !== "owned" && street.phase !== "locked");
	const [picked, pick] = useKept<Area>("street", ready?.area ?? "pool hall");
	const street = streets.find((each) => each.area === picked) ?? streets[0];
	const { area, phase, action, lock, request } = street;
	const [building] = BUILDING_LIST.filter(
		(each) => each !== "pool hall" && AREA_OF[each] === area && state.built[each] !== true,
	);
	const owned = phase === "owned";
	return (
		<Page
			{...page}
			kicker={`Ironvale / ${familyTitle(state)} / ${areasHeld(state)} of ${AREAS.size()}`}
			title={compact ? "District" : "District board"}
			why={lock}
			right={[
				<Button key="Defend" text="Defenses" width="text" onPress={() => goTo("defense")} />,
				!owned && (
					<Button
						key="Act"
						kind="main"
						width="text"
						sends={request !== undefined}
						text={lock !== undefined ? "Locked" : (action ?? "Go")}
						disabled={lock !== undefined}
						onPress={() => (request !== undefined ? send(request) : goTo("plan", area))}
					/>
				),
				owned && building !== undefined && (
					<Button
						key="Build"
						kind="main"
						width="text"
						text="See project"
						onPress={() => {
							kept.set("facility", building);
							page.onView("facilities");
						}}
					/>
				),
			]}
		>
			<Split shares={compact ? [0.44, 0.56] : [0.6, 0.4]}>
				{compact ? (
					<Side keep="streets" gap={6}>
						{streets.map((each) => (
							<Pick
								key={each.title}
								title={each.title}
								value={PHASES[each.phase].title}
								valueTone={PHASES[each.phase].tone}
								note={each.lock}
								noteTone="bad"
								picked={each === street}
								slim={true}
								onPress={() => pick(each.area)}
							/>
						))}
					</Side>
				) : (
					<StreetMap streets={streets} picked={area} onPick={pick} />
				)}
				<StreetCard street={street} />
			</Split>
		</Page>
	);
}
