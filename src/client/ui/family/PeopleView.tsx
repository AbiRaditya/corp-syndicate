/** Every post in the district, who stands there, and who else could. */

import React from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import type { BoardPage } from "client/ui/family/DistrictTab";
import { Beside, Button, Card, Heading, Kicker, Note, Placed, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { SPECIALTIES } from "shared/family/crewTraits";
import { ASSIGNMENTS, conditionOf, firstName, listNames } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";
import { coverText, previewMove, seatsAt } from "shared/family/moves";

function thereNow(state: FamilyState, post: Assignment): Array<Recruit> {
	return state.recruits.filter((each) => each.assignment === post && each.fellAt === undefined);
}

function PersonLine(props: { readonly recruit: Recruit; readonly post: Assignment } & Placed) {
	const { recruit, post, order } = props;
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const here = recruit.assignment === post;
	const to: Assignment = here ? "reserve" : post;
	const { blocked, givesUp, replaces } = previewMove(view.state, recruit, to);
	const size = compact ? 40 : 56;
	const note =
		blocked ??
		(givesUp !== undefined && replaces !== undefined ? `${givesUp}. ${replaces}` : (givesUp ?? replaces ?? ""));
	const nothing = here && post === "reserve";
	return (
		<Card order={order} shade={here ? "panel" : "quiet"}>
			<Beside
				after={true}
				sideWidth={compact ? 76 : 104}
				side={
					<Button
						text={here ? "Rest" : "Send"}
						sends={true}
						disabled={blocked !== undefined || nothing}
						onPress={() => send({ kind: "assign", id: recruit.id, to })}
					/>
				}
			>
				<Beside
					sideWidth={size}
					side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={size} />}
				>
					<Text face="strong" size="small" text={firstName(recruit.name)} cut={true} />
					<Note
						text={note !== "" ? note : `${SPECIALTIES[recruit.specialty].title} · ${conditionOf(recruit)}`}
						tone={note !== "" ? "bad" : "faded"}
					/>
				</Beside>
			</Beside>
		</Card>
	);
}

export function PeopleView({ page }: { readonly page: BoardPage }) {
	const { view, start } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const [picked, pick] = useKept<Assignment>("post", "field");
	const post = ASSIGNMENTS.find((each) => each.id === picked)!;
	const here = thereNow(state, picked);
	const others = state.recruits.filter((each) => each.fellAt === undefined && each.assignment !== picked);
	return (
		<Page
			{...page}
			kicker="District / Who stands where"
			title="People"
			note={coverText(state)}
			right={<Button text="Family wall" width="text" onPress={() => start("family")} />}
		>
			<Split shares={compact ? [0.44, 0.56] : [0.5, 0.5]}>
				<Side keep="posts" gap={compact ? 6 : 9}>
					{ASSIGNMENTS.map(({ id, title, text }) => {
						const people = thereNow(state, id);
						return (
							<Pick
								key={id}
								title={title}
								note={people.size() > 0 ? listNames(people.map((each) => each.name)) : text}
								value={seatsAt(state, id)}
								valueTone={people.size() > 0 ? "accent" : "faded"}
								picked={id === picked}
								slim={true}
								onPress={() => pick(id)}
							/>
						);
					})}
				</Side>
				<Side key={picked} on="panel" gap={compact ? 6 : 10}>
					<Heading text={post.title} size={compact ? "heading" : "title"} />
					<Note text={post.text} />
					{here.map((each) => (
						<PersonLine key={`Here${each.id}`} recruit={each} post={picked} />
					))}
					{here.size() === 0 && <Text size="small" text="Nobody is here now." />}
					<Kicker text="Could come over" />
					{others.map((each) => (
						<PersonLine key={`Other${each.id}`} recruit={each} post={picked} />
					))}
					{others.size() === 0 && <Note text="Everybody is here already." />}
				</Side>
			</Split>
		</Page>
	);
}
