/** How it went: what happened to people first, then the money, each kind by itself, then one thing to do about it. */

import React from "@rbxts/react";
import { Place, useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Heading, Kicker, Note, Placed, Rule, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { REVIVE_COST, treat } from "shared/family/familyRules";
import { firstName, listNames, plural, waitingPromotions, whyNot } from "shared/family/familyText";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { leadsOf } from "shared/family/leads";
import { ManageRequest, OperationReport } from "shared/family/messages";
import { ReportLine } from "shared/family/operations";

/** What the campaign puts after its own scenes: one button that goes on with the story. */
export interface NextStep {
	readonly title: string;
	readonly text: string;
	readonly action: string;
	readonly request: ManageRequest;
}
export type ToldReport = OperationReport & { readonly next?: NextStep };

/** Whoever a line is about, so their face can stand beside it. */
function about(state: FamilyState, line: ReportLine): Recruit | undefined {
	return state.recruits.find((each) => line.text.find(each.name, 1, true)[0] !== undefined);
}

function Told({ line, order }: { readonly line: ReportLine } & Placed) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const who = about(state, line);
	const size = compact ? 36 : 52;
	const words = <Text size="small" face={line.good ? "body" : "strong"} text={`${line.text}.`} />;
	return (
		<Card order={order} shade={line.good ? "quiet" : "warning"}>
			{who !== undefined ? (
				<Beside
					sideWidth={size}
					side={<Face name={who.name} look={who.look} person={picture(who)} size={size} />}
				>
					{words}
				</Beside>
			) : (
				words
			)}
		</Card>
	);
}

/** The clinic, and the extra pair of hands from the ringside while this report is open. */
function Care({ order }: Placed) {
	const { view, send } = useDesk();
	const { state, spendable } = view;
	const patients = state.recruits.filter(
		(each) => whyNot(state, spendable, (copy) => treat(copy, each.id)) === undefined,
	);
	if (patients.size() === 0) return undefined;
	const extra = state.works.extra === true;
	return (
		<Card order={order} shade="panel" gap={6}>
			<Kicker text={extra ? "Ringside care / one extra treatment" : "The clinic is ready"} />
			<Note
				text={
					extra
						? "Only while this report is open. The clinic keeps its own treatment for later."
						: "One treatment brings somebody back an operation sooner, for free."
				}
			/>
			{patients.map((each) => (
				<Button
					key={`Treat${each.id}`}
					sends={true}
					text={`Treat ${firstName(each.name)}`}
					onPress={() => send({ kind: "treat", id: each.id })}
				/>
			))}
		</Card>
	);
}

function Money({ report }: { readonly report: OperationReport }) {
	const { compact } = useSizes();
	const { state } = useDesk().view;
	const { pay, income, wallet } = report;
	return (
		<Side on="paper" gap={compact ? 5 : 9}>
			<Kicker text="Pool hall / Receipt" />
			<Heading text="Family earnings" size={compact ? "heading" : "title"} />
			<Row label="Contract" value={money(pay.cash)} />
			<Row label="From your managers" value={income > 0 ? money(income) : "Nobody earning"} />
			<Row label="Family total" value={`+${money(pay.cash + income)}`} tone="good" />
			<Row label="Parts" value={pay.crates > 0 ? `+${crateCount(pay.crates)}` : "None"} />
			<Row label="Your own cash" value={wallet > 0 ? `+${money(wallet)}` : "Nothing"} />
			<Row label="Family cash now" value={money(state.cash)} tone="good" sum={true} bare={true} />
		</Side>
	);
}

interface Step extends Place {
	readonly title: string;
	readonly text: string;
	readonly action: string;
}

/** One useful thing to do next: go on with the story, save somebody, promote somebody, or whatever the back room would say. */
function stepAfter(state: FamilyState, ready: ReadonlyArray<Recruit>, story: NextStep | undefined): Step {
	if (story !== undefined) return { ...story, tab: "home" };
	const fallen = state.recruits.find((each) => each.fellAt !== undefined);
	if (fallen !== undefined) {
		const name = firstName(fallen.name);
		return {
			title: `Bring ${name} home`,
			text: `${name}'s time is running. ${money(REVIVE_COST)} brings them back.`,
			action: `Bring ${name} home`,
			tab: "person",
			about: fallen.id,
		};
	}
	const [first] = ready;
	if (first !== undefined) {
		const names = listNames(ready.map((each) => each.name));
		return {
			title: ready.size() === 1 ? `Promote ${names}` : `${ready.size()} promotions`,
			text: `${names} earned it.`,
			action: `Promote ${firstName(first.name)}`,
			tab: "person",
			about: `${first.id} promote`,
		};
	}
	const { main } = leadsOf(state);
	return { title: main.title, text: main.text, action: main.action, tab: main.screen, about: main.about };
}

interface ReportProps {
	readonly report: ToldReport;
}

export function ReportScreen({ report }: ReportProps) {
	const { view, close, goTo, send } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const { success, title, pay, income, wallet, lines, next: story } = report;
	const paid = pay.cash + pay.crates + income + wallet > 0;
	const bad = lines.filter((line) => !line.good);
	const good = lines.filter((line) => line.good);
	const ready = view.busy ? [] : waitingPromotions(state);
	const step = stepAfter(state, ready, story);
	const follow = () => {
		if (story !== undefined) {
			send(story.request);
			close();
		} else goTo(step.tab, step.about);
	};
	const people = (
		<Side key="People" gap={compact ? 6 : 10}>
			{bad.map((line, index) => (
				<Told key={`Bad${index}`} line={line} />
			))}
			<Care />
			{good.map((line, index) => (
				<Told key={`Good${index}`} line={line} />
			))}
			{lines.size() === 0 && <Note text="Everybody came home the way they left." />}
		</Side>
	);
	return (
		<Page
			kicker={`${title} / ${bad.size() === 0 ? "Everybody came home" : plural(bad.size(), "thing")}${bad.size() === 0 ? "" : " to deal with"}`}
			title={success ? (paid ? "The job is done" : "It's done") : "It fell apart"}
			tag={
				compact
					? undefined
					: {
							text: success ? "It went to plan" : "Nothing was lost but time",
							tone: success ? "good" : "bad",
						}
			}
			noBack={true}
			note={
				ready.size() > 1 && story === undefined
					? "Promotions can wait. Nothing is lost by saving them."
					: undefined
			}
			right={[
				<Button key="Hall" text="Back to the pool hall" width="text" onPress={close} />,
				<Button
					key="Next"
					kind="main"
					text={step.action}
					width="text"
					sends={story !== undefined}
					onPress={follow}
				/>,
			]}
		>
			<Split shares={[0.52, 0.48]}>
				{people}
				{paid ? (
					<Money report={report} />
				) : (
					<Side on="paper" gap={8}>
						<Kicker text="What comes next" />
						<Heading text={step.title} size="title" />
						<Text text={step.text} />
						<Rule />
						<Note
							text={
								success
									? "No money changed hands this time."
									: "A failed job costs nothing. The phone will ring again."
							}
						/>
					</Side>
				)}
			</Split>
		</Page>
	);
}
