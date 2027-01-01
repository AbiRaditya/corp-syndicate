/** Three faces looking for work, each with their whole story on the table before anybody is hired. */

import React from "@rbxts/react";
import { TabId, useDesk, useKept } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { ScoreGrid } from "client/ui/family/Attributes";
import { Button, Card, Columns, Heading, Kicker, Note, Quote, Rule, Stack, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { SPECIALTIES, TRAITS } from "shared/family/crewTraits";
import { capacity, hire, HIRE_COST } from "shared/family/familyRules";
import { firstName, firstPromotion, openSeats, plural, traitEffects, whyNot } from "shared/family/familyText";
import { Candidate } from "shared/family/familyTypes";
import { storyOf } from "shared/family/people/stories";
import { reviveWarning } from "shared/family/safety";

function Dossier({ face }: { readonly face: Candidate }) {
	const { compact } = useSizes();
	const story = storyOf(face.story);
	const [good, bad] = traitEffects(face.trait) as readonly [string, string | undefined];
	const [first, second] = firstPromotion(face.specialty);
	return (
		<Side key={face.name} on="panel" gap={compact ? 5 : 8}>
			<Kicker text={`${SPECIALTIES[face.specialty].title} / ${TRAITS[face.trait].title} / ${face.age}`} />
			<Heading text={face.name} size="title" />
			<Quote text={story.voice} />
			<Text size="small" text={`${story.before}. Wants to ${story.wants}.`} />
			<Rule />
			<ScoreGrid scores={face.scores} />
			<Rule />
			<Kicker text="On the street" />
			<Text size="small" text={SPECIALTIES[face.specialty].text} />
			<Text size="small" tone="good" text={`+  ${good}`} />
			{bad !== undefined && <Text size="small" tone="bad" text={`-  ${bad}`} />}
			<Kicker text="First perk, pick one" />
			<Text size="small" text={`${first.title}: ${first.text.lower()}`} />
			<Text size="small" text={`${second.title}: ${second.text.lower()}`} />
			<Kicker text="You and them" />
			<Note text={story.bond} />
		</Side>
	);
}

export function HireTab() {
	const { view, send, start, goTo } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const { candidates, recruits, freeHires } = state;
	const [picked, pick] = useKept("applicant", "");
	const index = math.max(
		0,
		candidates.findIndex((each) => each.name === picked),
	);
	const face = candidates[index] as Candidate | undefined;
	const free = freeHires > 0;
	const seats = openSeats(state);
	const after = recruits.size() + 1;
	const waiting = recruits.find((each) => each.fellAt !== undefined);
	const why = face && whyNot(state, spendable, (copy, pay) => hire(copy, index, pay, 0));
	const held = waiting !== undefined ? ` ${firstName(waiting.name)}'s chair stays held.` : "";
	return (
		<Page
			kicker={`${free ? "Founding the family" : "Looking for work"} / ${recruits.size()} of ${capacity(state)} seats`}
			title={free ? `Choose ${freeHires === 1 ? "one more" : "two founders"}` : "New people"}
			views={familyViews(state)}
			view="hire"
			onView={(id) => start(id as TabId)}
			why={why !== undefined ? (seats === 0 ? `${why}.${held}` : why) : undefined}
			caution={face && !free ? reviveWarning(state, HIRE_COST) : undefined}
			note={
				face &&
				`You take no seat. After this, ${after} of ${capacity(state)} are filled.${free ? " Free after Payroll Run." : ""}`
			}
			right={[
				seats === 0 && (
					<Button key="Room" text="Add seats" width="text" onPress={() => goTo("district", "pool hall")} />
				),
				face !== undefined && (
					<Button
						key="Hire"
						kind="main"
						sends={true}
						text={`Hire ${firstName(face.name)} · ${free ? "Free" : money(HIRE_COST)}`}
						disabled={why !== undefined}
						width="text"
						onPress={() => send({ kind: "hire", index })}
					/>
				),
			]}
		>
			{face === undefined ? (
				<Side key="Nobody">
					<Card shade="panel" gap={6}>
						<Heading text="Nobody at the door tonight" />
						<Note text="New faces come by after every second job or raid you finish." />
						<Columns count={compact ? 2 : 3}>
							<Button text="Pick up the phone" onPress={() => start("night")} />
						</Columns>
					</Card>
				</Side>
			) : (
				<Split key="Faces" shares={compact ? [0.42, 0.58] : [0.4, 0.6]}>
					<Side>
						{candidates.map((each) => (
							<Pick
								key={each.name}
								title={each.name}
								note={`${SPECIALTIES[each.specialty].title} · ${TRAITS[each.trait].title}`}
								picked={each === face}
								sideWidth={compact ? 52 : 92}
								side={
									<Face
										name={each.name}
										look={each.look}
										person={picture(each)}
										size={compact ? 52 : 92}
									/>
								}
								onPress={() => pick(each.name)}
							/>
						))}
						<Stack gap={2}>
							<Note
								text={
									free
										? "The same faces wait for you, however long you take."
										: `${plural(seats, "open seat")}. One hire from each group.`
								}
							/>
						</Stack>
					</Side>
					<Dossier face={face} />
				</Split>
			)}
		</Page>
	);
}
