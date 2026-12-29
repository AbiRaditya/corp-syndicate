/** Where somebody stands now, where they could go, and what the family gives up for it. */

import React from "@rbxts/react";
import { Desk, useDesk } from "client/ui/family/desk";
import { Button, Columns, Heading, Items, Kicker, Note, Rule, Text } from "client/ui/family/kit";
import { Row } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { findRecruit, gearOf, retire } from "shared/family/familyRules";
import { ASSIGNMENTS, assignmentTitle, firstName, retireLosses, whyNot } from "shared/family/familyText";
import { Assignment, Recruit } from "shared/family/familyTypes";
import { previewMove, seatsAt } from "shared/family/moves";

interface PostProps {
	readonly recruit: Recruit;
	readonly picked: Assignment;
	readonly onPick: (post: Assignment) => void;
}

/** One radio goes out with the field crew and one stays with the guards. */
function radio(recruit: Recruit, { view, send }: Desk): Items {
	const { state } = view;
	const carrying = gearOf(state, recruit) === "radio";
	const holderId = recruit.assignment === "guard" ? state.radioHome : state.radioField;
	const holder = holderId !== undefined && !carrying ? findRecruit(state, holderId) : undefined;
	const has = holder !== undefined && holder.assignment === recruit.assignment ? firstName(holder.name) : undefined;
	return [
		<Rule key="RadioRule" />,
		<Kicker key="RadioTitle" text={carrying ? "Carries the radio" : "Radio / one for each crew"} />,
		<Note
			key="RadioText"
			text={`Lookouts mark rivals longer and Drivers call the car from anywhere. Without it they pick things up faster.${has !== undefined ? ` ${has} has it now.` : ""}`}
		/>,
		<Button
			key="RadioButton"
			text={carrying ? "Put it down" : "Carry the radio"}
			sends={true}
			onPress={() => send({ kind: "radio", id: recruit.id })}
		/>,
	];
}

function Retirement({ recruit }: { readonly recruit: Recruit }) {
	const { view, ask } = useDesk();
	const reason = whyNot(view.state, view.spendable, (copy) => retire(copy, recruit.id, 0));
	const name = firstName(recruit.name);
	return (
		<Button
			text={`Retire ${name}`}
			why={reason}
			onPress={() =>
				ask({
					title: `Retire ${name}?`,
					lines: [
						`${name} leaves for good and joins the alumni. Their seat opens. You lose:`,
						...retireLosses(recruit).map((each) => `•  ${each}`),
						"Nothing is refunded, and this can't be undone.",
					],
					yes: `Retire ${name}`,
					no: `Keep ${name}`,
					request: { kind: "retire", id: recruit.id },
				})
			}
		/>
	);
}

export function PostView({ recruit, picked, onPick }: PostProps) {
	const desk = useDesk();
	const { state } = desk.view;
	const { compact } = useSizes();
	const move = previewMove(state, recruit, picked);
	const here = picked === recruit.assignment;
	const onDuty = recruit.assignment === "field" || recruit.assignment === "guard";
	return (
		<Split shares={compact ? [0.5, 0.5] : [0.54, 0.46]}>
			<Side keep={`posts ${recruit.id}`} gap={compact ? 6 : 8}>
				{ASSIGNMENTS.map(({ id, title, text }) => {
					const { blocked } = previewMove(state, recruit, id);
					const now = recruit.assignment === id;
					return (
						<Pick
							key={title}
							title={title}
							note={now ? "Here now" : (blocked ?? text)}
							noteTone={now ? "good" : blocked !== undefined ? "bad" : "faded"}
							value={seatsAt(state, id)}
							valueTone="faded"
							picked={id === picked}
							slim={true}
							onPress={() => onPick(id)}
						/>
					);
				})}
				<Columns count={2}>
					<Retirement recruit={recruit} />
				</Columns>
			</Side>
			<Side key={picked} on="paper" gap={7}>
				<Kicker text={here ? "Where they are now" : "If you move them"} />
				<Heading text={assignmentTitle(picked)} size="title" />
				<Row label="From" value={assignmentTitle(recruit.assignment)} />
				<Row label="To" value={assignmentTitle(picked)} />
				<Text size="small" tone="good" text={`${move.gains}.`} />
				{move.givesUp !== undefined && <Text size="small" tone="bad" text={`${move.givesUp}.`} />}
				{move.replaces !== undefined && <Text size="small" text={`${move.replaces}.`} />}
				{!here && <Note text="The old post stays empty until you fill it." />}
				{here && onDuty && radio(recruit, desk)}
			</Side>
		</Split>
	);
}
