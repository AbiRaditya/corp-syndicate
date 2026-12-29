/** The planning table before the fight for an area. Draws whatever street it is given. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Heading, Kicker, Line, Note, Rule, Tag, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { companyText } from "shared/defense/editor";
import { SPECIALTIES } from "shared/family/crewTraits";
import { limitWarning } from "shared/family/people/history";
import { Target } from "shared/campaign/chapters";
import { assignedTo } from "shared/family/familyRules";
import { firstName } from "shared/family/familyText";
import { Area, Recruit } from "shared/family/familyTypes";
import { Street, streetOf } from "shared/family/leads";
import { ManageRequest } from "shared/family/messages";
import { LAST_STAND_SECONDS } from "shared/world/campaign";

function Company({
	people,
	stand,
	order,
}: {
	readonly people: ReadonlyArray<Recruit>;
	readonly stand: boolean;
	readonly order?: number;
}) {
	const { compact } = useSizes();
	const size = compact ? 40 : 56;
	return (
		<Line order={order} gap={8}>
			{people.map((each) => (
				<Face key={`Company${each.id}`} name={each.name} look={each.look} person={picture(each)} size={size} />
			))}
			{people.size() === 0 && (
				<Text size="small" tone="bad" text={stand ? "Nobody is on guard." : "Nobody comes along."} />
			)}
		</Line>
	);
}

interface PlanningProps {
	readonly street: Street;
	/** Who fights beside the Boss: the field crew, or the guards in the last stand. */
	readonly people: ReadonlyArray<Recruit>;
	readonly company: string;
	readonly onTactic: (tactic: string) => void;
}

function Planning({ street, people, company, onTactic }: PlanningProps) {
	const { compact } = useSizes();
	const { area, title, text, gain, rival, tactics, tactic } = street;
	const stand = area === "viaduct crossing";
	return (
		<Split shares={[0.5, 0.5]}>
			<Side keep={`plan ${area}`} gap={compact ? 6 : 10}>
				{tactics !== undefined && tactics.size() > 0 && <Kicker text="Your trick / change it for free" />}
				{(tactics ?? []).map((each) => (
					<Pick
						key={each.id}
						title={each.title}
						note={each.text}
						picked={each.id === tactic}
						slim={compact}
						onPress={() => {
							if (each.id !== tactic) onTactic(each.id);
						}}
					/>
				))}
				<Card shade="panel" gap={6}>
					<Kicker text={stand ? "Your guards" : "Your crew"} />
					<Company people={people} stand={stand} />
					<Text size="small" text={`${company}.`} />
					{people.map((each) => (
						<Note
							key={`About${each.id}`}
							text={`${firstName(each.name)}: ${SPECIALTIES[each.specialty].text.lower()}`}
						/>
					))}
					{!stand &&
						people.mapFiltered((each) => {
							const warning = limitWarning(each);
							if (warning === undefined) return undefined;
							return <Text key={`Limit${each.id}`} size="small" tone="bad" text={`${warning}.`} />;
						})}
				</Card>
			</Side>
			<Side on="paper" gap={compact ? 5 : 8}>
				<Kicker
					text={rival !== undefined ? `Held by / ${rival}` : stand ? "The last local crew" : "The fight for"}
				/>
				<Heading text={title} size="title" />
				<Text text={`${text}.`} />
				<Rule />
				<Kicker text="If you win" />
				<Text size="small" face="strong" tone="good" text={`${gain}.`} />
				{stand && (
					<Text
						size="small"
						text={`Keep the ledger safe for ${LAST_STAND_SECONDS} seconds. They come down the main road first, then up the service lane.`}
					/>
				)}
				{stand && (
					<Text
						size="small"
						face="strong"
						tone="bad"
						text="Winning also opens your family to raids, even while you're away."
					/>
				)}
				<Rule />
				<Text size="small" text="It costs nothing. People can get hurt, but nobody can die." />
				<Tag text="No deaths" />
			</Side>
		</Split>
	);
}

export function PlanTab() {
	const { view, send, ask, goTo, place } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const area = place.about as Area;
	const street = streetOf(state, area);
	const stand = area === "viaduct crossing";
	const people = assignedTo(state, stand ? "guard" : "field");
	const company = companyText(state, area);
	const { title, lock, phase } = street;
	const request: ManageRequest = { kind: "takeover", area: area as Target };
	const start = () => {
		if (!stand) {
			send(request);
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
			no: "Stay at four areas",
			request,
		});
	};
	return (
		<Page
			kicker={`District / ${title}`}
			title={stand ? "The last stand" : "Plan the fight"}
			why={lock}
			left={[
				stand && <Button key="Defense" text="Edit defenses" width="text" onPress={() => goTo("defense")} />,
				phase !== "owned" && lock === undefined && (
					<Button
						key="Pin"
						text={state.pinned === area ? "Unpin" : "Pin this lead"}
						kind={state.pinned === area ? "picked" : "plain"}
						sends={true}
						width="text"
						onPress={() => send({ kind: "goal", goal: area as Target })}
					/>
				),
			]}
			right={[
				<Button
					key="People"
					text={stand ? "Change guards" : "Change crew"}
					width="text"
					onPress={() => goTo("district", "people")}
				/>,
				<Button
					key="Start"
					kind="main"
					sends={true}
					width="text"
					text={
						phase === "owned"
							? "Already yours"
							: stand
								? "Make the last stand"
								: compact
									? "Take it"
									: `Take ${title}`
					}
					disabled={lock !== undefined || phase === "owned"}
					onPress={start}
				/>,
			]}
		>
			<Planning
				street={street}
				people={people}
				company={company}
				onTactic={(tactic) => send({ kind: "tactic", area: area as Target, tactic })}
			/>
		</Page>
	);
}
