/** How it went: what happened to people first, then the money, each kind by itself, then one thing to do about it. */

import React from "@rbxts/react";
import { Place, useDesk } from "client/ui/family/desk";
import { Beside, Button, Heading, Items, Note, Placed, Rule, Stack, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { FullPaper, Row } from "client/ui/family/paper";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { NextStep } from "shared/campaign/next";
import { REVIVE_COST, treat } from "shared/family/familyRules";
import { firstName, listNames, waitingPromotions, whyNot } from "shared/family/familyText";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { leadsOf, placeOf } from "shared/family/leads";
import { OperationReport } from "shared/family/messages";
import { plainClipping } from "shared/jobs/deeds";
import { ReportLine } from "shared/family/operations";

/** Whoever a line is about, so their face can stand beside it. */
function about(state: FamilyState, line: ReportLine): Recruit | undefined {
	return state.recruits.find((each) => line.text.find(each.name, 1, true)[0] !== undefined);
}

/** One line about somebody or something, in the margin of the paper. */
function Told({ line, order }: { readonly line: ReportLine } & Placed) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const who = about(state, line);
	const size = compact ? 34 : 46;
	const words = (
		<Text
			size="small"
			face={line.good ? "body" : "strong"}
			tone={line.good ? "text" : "bad"}
			text={`${line.text}.`}
		/>
	);
	return (
		<Stack order={order} gap={compact ? 5 : 8}>
			<Rule />
			{who !== undefined ? (
				<Beside
					sideWidth={size + (compact ? 6 : 10)}
					side={<Face name={who.name} look={who.look} person={picture(who)} size={size} />}
				>
					{words}
				</Beside>
			) : (
				words
			)}
		</Stack>
	);
}

/** What the town reads next morning, and below it what the family knows better. */
function Ledger({ report, children }: { readonly report: OperationReport; readonly children?: Items }) {
	const { compact, title, heading } = useSizes();
	const { clipping, success, lines } = report;
	const { headline, text } =
		clipping ??
		plainClipping(
			success,
			lines.some((line) => !line.good),
		);
	return (
		<FullPaper color={NEWSPRINT} gap={compact ? 6 : 11} keep="ledger">
			<Text key="Name" text="The Ironvale Ledger" face="typed" size={compact ? "small" : "body"} tone="faded" />
			<Text key="Headline" text={headline} face="heading" size={compact ? heading + 3 : title} />
			<Text key="Story" text={text} />
			{children}
		</FullPaper>
	);
}
/** Newspaper, not yet yellow. */
const NEWSPRINT = Color3.fromRGB(226, 219, 201);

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
		<Stack order={order} gap={6}>
			<Rule />
			<Text face="strong" text={extra ? "Ringside care: one extra treatment" : "The clinic is ready"} />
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
		</Stack>
	);
}

function Money({ report }: { readonly report: OperationReport }) {
	const { compact } = useSizes();
	const { state } = useDesk().view;
	const { pay, income, wallet } = report;
	return (
		<Side on="paper" gap={compact ? 5 : 9}>
			<Heading text="What it brought" size={compact ? "heading" : "title"} />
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
	if (story !== undefined) return { ...story, ...placeOf(story) };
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
	readonly report: OperationReport;
}

export function ReportScreen({ report }: ReportProps) {
	const { view, close, goTo, send } = useDesk();
	const { state } = view;
	const { success, title, pay, income, wallet, lines, next: story } = report;
	const paid = pay.cash + pay.crates + income + wallet > 0;
	const bad = lines.filter((line) => !line.good);
	const good = lines.filter((line) => line.good);
	const ready = view.busy ? [] : waitingPromotions(state);
	const step = stepAfter(state, ready, story);
	const follow = () => {
		if (story?.request !== undefined) {
			send(story.request);
			close();
		} else goTo(step.tab, step.about);
	};
	const people = (
		<Ledger key="Ledger" report={report}>
			{bad.map((line, index) => (
				<Told key={`Bad${index}`} line={line} />
			))}
			<Care key="Care" />
			{good.map((line, index) => (
				<Told key={`Good${index}`} line={line} />
			))}
		</Ledger>
	);
	return (
		<Page
			kicker={title}
			title={success ? (paid ? "The job is done" : "It's done") : "It fell apart"}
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
					sends={story?.request !== undefined}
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
