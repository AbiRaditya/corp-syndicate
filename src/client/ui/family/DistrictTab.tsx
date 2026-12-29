/** The areas still to win, the plan that defends them, and what the family could build next. */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Placed, Scroll, Text } from "client/ui/family/kit";
import { RebuildScreen } from "client/ui/family/RebuildScreen";
import { FADED, GOLD, useSizes, WARNING } from "client/ui/family/theme";
import { areaLock, companyText } from "shared/defense/editor";
import {
	AREAS,
	areasHeld,
	BUILDINGS,
	capacity,
	openAreas,
	priceTag,
	SEATS,
	titleCase,
} from "shared/family/familyRules";
import { startProject } from "shared/family/projects";
import { plural, whyNot } from "shared/family/familyText";
import { Building } from "shared/family/familyTypes";
import { Target } from "shared/campaign/chapters";
import { AREA_INFO, LAST_STAND_SECONDS } from "shared/world/campaign";

const ORDER: ReadonlyArray<Exclude<Building, "pool hall">> = ["garage", "lookout", "clinic", "warehouse", "gym"];

interface PlanProps extends Placed {
	readonly title: string;
	readonly text: string;
	readonly what: Building;
	readonly price: string;
	readonly built: boolean;
	/** Something else that has to be built before this. */
	readonly after?: string;
}

function Plan({ title, text, what, price, built, after, order }: PlanProps) {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const short = whyNot(view.state, view.spendable, (copy, pay) => startProject(copy, what, pay));
	const reason = after !== undefined ? `Finish the ${after.lower()} first` : short;
	return (
		<Card order={order}>
			<Beside
				after={true}
				sideWidth={compact ? 220 : 290}
				side={
					built ? (
						<Text text="Finished" center={true} color={GOLD} />
					) : (
						<Button
							kind="primary"
							text={`Start for ${price}`}
							disabled={reason !== undefined}
							onPress={() => send({ kind: "build", what })}
						/>
					)
				}
			>
				<Text text={title} />
				<Text size="small" light={true} color={FADED} text={text} />
				{!built && reason !== undefined && <Text size="small" color={WARNING} text={reason} />}
			</Beside>
		</Card>
	);
}

function AreaCard({ area, order }: { readonly area: Target } & Placed) {
	const { view, send, ask } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const { title, goal, gain } = AREA_INFO[area];
	const lock = areaLock(state, area);
	const lastStand = area === "viaduct crossing";
	const company = companyText(state, area);
	const start = () => {
		if (!lastStand) {
			send({ kind: "takeover", area });
			return;
		}
		ask({
			title: "Make your last stand?",
			label: "Winning opens your family to raids",
			lines: [
				"Once you win, other families can raid you, both while you're online and while you're away. They can take cash, crates and the jewelry on show, and your guards can get hurt. This can't be undone.",
				"You can raid other families too.",
				`Keep the ledger in your safe for ${LAST_STAND_SECONDS} seconds. Two rivals come down the main road, then two more up the service lane.`,
				`${company}. The fight uses your published plan${state.draft !== undefined ? ", not your draft" : ""}.`,
			],
			yes: "Start the defense",
			no: "Not yet",
			request: { kind: "takeover", area },
		});
	};
	return (
		<Card order={order}>
			<Beside
				after={true}
				sideWidth={compact ? 220 : 290}
				side={
					<Button
						kind="primary"
						text={lock !== undefined ? "Locked" : lastStand ? "Make the last stand" : `Take ${title}`}
						disabled={lock !== undefined}
						onPress={start}
					/>
				}
			>
				<Text text={title} />
				<Text size="small" light={true} text={goal} />
				<Text size="small" light={true} color={FADED} text={`Gives you: ${gain}`} />
				{lock === undefined && (
					<Text
						size="small"
						text={`${company}. It costs nothing. People can get hurt, but nobody can die.`}
					/>
				)}
				{lock !== undefined && <Text size="small" color={WARNING} text={lock} />}
			</Beside>
		</Card>
	);
}

export function DistrictTab() {
	const { view } = useDesk();
	const { state } = view;
	const [planning, setPlanning] = useState(false);
	if (planning) return <RebuildScreen onBack={() => setPlanning(false)} />;
	// What can be done now comes first.
	const open = openAreas(state);
	const later = AREAS.filter((area) => state.areas[area] !== true && !open.includes(area));
	return (
		<Scroll>
			<Text text={`${areasHeld(state)} of ${AREAS.size()} areas are yours`} />
			<Text
				size="small"
				color={GOLD}
				text={AREAS.filter((area) => state.areas[area] === true)
					.map(titleCase)
					.join(" · ")}
			/>
			{open.map((area) => (
				<AreaCard key={area} area={area as Target} />
			))}
			<Button key="Plan" kind="gold" text="Plan the defense" onPress={() => setPlanning(true)} />
			{state.draft !== undefined && (
				<Text key="Draft" size="small" color={FADED} text="You have a draft that isn't published yet" />
			)}
			{later.map((area) => (
				<AreaCard key={area} area={area as Target} />
			))}
			<Text text="Buildings" />
			{ORDER.map((what) => (
				<Plan
					key={what}
					what={what}
					title={BUILDINGS[what].title}
					text={BUILDINGS[what].text}
					price={priceTag(BUILDINGS[what].cost)}
					built={state.built[what] === true}
				/>
			))}
			<Text text={`Pool hall: seats for ${capacity(state)}`} />
			{SEATS.map((step, index) => (
				<Plan
					key={step.title}
					what="pool hall"
					title={step.title}
					text={
						index === 0
							? `${step.slots} seats`
							: `${plural(step.slots - SEATS[index - 1].slots, "more seat")}, ${step.slots} in all`
					}
					price={priceTag(step.cost)}
					built={index <= state.seatsBought}
					after={index > state.seatsBought + 1 ? SEATS[index - 1].title : undefined}
				/>
			))}
		</Scroll>
	);
}
