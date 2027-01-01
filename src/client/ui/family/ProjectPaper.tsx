/** The sheet for one project: what it takes, how far it is, and what a win with this crew would add. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Heading, Items, Kicker, Note, Rule, Text } from "client/ui/family/kit";
import { Row, Steps } from "client/ui/family/facts";
import { Side } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { assignedTo } from "shared/family/familyRules";
import { plural } from "shared/family/familyText";
import { ProjectId } from "shared/family/familyTypes";
import { costOf, isFinished, projectNeeds, projectTitle, queueOf, workAhead, workOf } from "shared/family/projects";

/** Two work at most from one win, so a lead halves it, rounded up. */
export function winsWithLead(left: number): number {
	return math.ceil(left / 2);
}

interface ProjectProps {
	readonly what: ProjectId;
	readonly kicker: string;
	readonly text: string;
	readonly children?: Items;
}

export function ProjectPaper({ what, kicker, text, children }: ProjectProps) {
	const { view } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const cost = costOf(state, what);
	const free = cost.cash === 0 && cost.crates === 0;
	const need = workOf(state, what);
	const running = state.works[queueOf(what)];
	const mine = running?.what === what ? running : undefined;
	const left = need - (mine?.done ?? 0);
	const done = isFinished(state, what);
	const needs = projectNeeds(state, what);
	const ahead = workAhead(state, true, assignedTo(state, "garage").size() > 0).find((work) => work.project === mine);
	const [cash, crates] = [spendable.cash - cost.cash, spendable.crates - cost.crates];
	const missing = [...(cash < 0 ? [money(-cash)] : []), ...(crates < 0 ? [crateCount(-crates)] : [])].join(" and ");
	return (
		<Side key={what} on="panel" gap={compact ? 5 : 8}>
			<Kicker text={`${kicker} / ${done ? "Finished" : plural(need, "work point")}`} />
			<Heading text={projectTitle(state, what)} size="title" />
			<Text size="small" text={`${text}.`} />
			{done && <Text size="small" face="strong" tone="good" text="Finished, and yours for good." />}
			{mine !== undefined && <Row label="Work done" value={`${mine.done} of ${need}`} bare={true} />}
			{mine !== undefined && <Steps done={mine.done} need={need} adds={ahead?.adds} />}
			{mine !== undefined && ahead !== undefined && (
				<Text
					size="small"
					tone="good"
					text={
						ahead.finishes
							? "The next win finishes it."
							: `The next win adds ${ahead.adds}.${ahead.adds === 1 ? " A project lead would add one more." : ""}`
					}
				/>
			)}
			{!done && mine === undefined && (
				<Row label="Cost" value={free ? "Free" : `${money(cost.cash)} + ${crateCount(cost.crates)}`} />
			)}
			{!done && mine === undefined && !free && (
				<Row
					label="After you pay"
					value={missing === "" ? `${money(cash)} + ${crateCount(crates)}` : `${missing} short`}
					tone={missing === "" ? "text" : "bad"}
				/>
			)}
			{!done && <Row label="Without a lead" value={plural(left, "win")} />}
			{!done && <Row label="With a lead" value={plural(winsWithLead(left), "win")} />}
			{!done && needs.map((each) => <Row key={each} label={each} value="Not yet" tone="bad" />)}
			{children}
			{!done && (
				<Note text="Win a paid job or take a street to move it along. A lead stays home for that operation." />
			)}
			{!done && <Rule />}
			{!done && <Note text="One building and one contact can be under way at a time." />}
		</Side>
	);
}
