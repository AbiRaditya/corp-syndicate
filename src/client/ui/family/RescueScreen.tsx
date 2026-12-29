/**
 * The choice at the car: go back for them, or leave. There is no close button,
 * and leaving takes two answers in different places on the screen.
 */

import React, { useEffect, useState } from "@rbxts/react";
import { Beside, Button, Card, Dialog, Heading, Kicker, Note, Pair, Text } from "client/ui/family/kit";
import { Face } from "client/ui/family/portrait";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { rankOf, REVIVE_SECONDS } from "shared/family/familyRules";
import { firstName, listNames } from "shared/family/familyText";
import { RescueAnswer, RescuePrompt } from "shared/family/messages";

/** Whoever is still tapping from the fight gets a moment to read first. */
const SETTLE_SECONDS = 0.7;
/** If no word comes back, let the Boss answer again. */
const RETRY_SECONDS = 4;

interface RescueProps {
	readonly prompt: RescuePrompt;
	readonly onAnswer: (answer: RescueAnswer) => void;
}

export function RescueScreen({ prompt, onAnswer }: RescueProps) {
	const { compact } = useSizes();
	const [leaving, setLeaving] = useState(false);
	const [quiet, setQuiet] = useState(SETTLE_SECONDS);
	useEffect(() => {
		if (quiet <= 0) return;
		const thread = task.delay(quiet, () => setQuiet(0));
		return () => task.cancel(thread);
	}, [quiet]);
	const waiting = quiet > 0;
	const answer = (choice: RescueAnswer) => {
		setQuiet(RETRY_SECONDS);
		onAnswer(choice);
	};
	const { people, reviveCost, resumed } = prompt;
	const names = listNames(people.map((each) => each.name));
	const one = people.size() === 1;
	const hours = REVIVE_SECONDS / 3600;
	const goBack = resumed ? "Forfeit the payout" : `Return for ${names}`;
	const size = compact ? 52 : 84;

	if (leaving) {
		return (
			<Dialog
				key="Confirm"
				warning={true}
				footer={
					<Pair>
						<Button text={`Leave without ${names}`} disabled={waiting} onPress={() => answer("leave")} />
						<Button kind="main" text="Don't leave yet" onPress={() => setLeaving(false)} />
					</Pair>
				}
			>
				<Kicker text="At the car / Are you sure?" tone="bad" />
				<Heading text={`Leave without ${names}?`} size="title" />
				<Text
					text={`${one ? `${names} has` : "They each have"} ${hours} real hours. After that they're gone for good.`}
				/>
				<Text
					text={`Bringing them back costs ${money(reviveCost)}${one ? "" : " each"}, any time before the ${hours} hours run out.`}
				/>
				<Text face="strong" tone="bad" text="The clock keeps running while you're offline." />
				{people
					.filter((each) => each.invested > 0)
					.map((each) => (
						<Note
							key={`Risk${each.id}`}
							text={`${money(each.invested)} of gear and investments would be lost with ${firstName(each.name)}.`}
						/>
					))}
			</Dialog>
		);
	}
	return (
		<Dialog
			key="Choice"
			warning={true}
			footer={[
				<Button
					key="Back"
					kind="main"
					text={goBack}
					disabled={waiting}
					onPress={() => answer(resumed ? "forfeit" : "return")}
				/>,
				<Button
					key="Leave"
					text={`Leave without ${names}`}
					disabled={waiting}
					onPress={() => {
						setQuiet(SETTLE_SECONDS);
						setLeaving(true);
					}}
				/>,
			]}
		>
			<Kicker text="At the car" tone="bad" />
			<Heading
				size="title"
				text={one ? `${names} is still in there` : `${people.size()} people are still in there`}
			/>
			{resumed && (
				<Text
					text={`You lost connection during the job. Give up the payout to bring ${names} home, or keep it and leave ${one ? "them" : "them all"}.`}
				/>
			)}
			{people.map((person) => (
				<Card key={`Person${person.id}`}>
					<Beside
						sideWidth={size}
						side={<Face name={person.name} look={person.look} person={person} size={size} />}
					>
						<Heading text={person.name} />
						<Note text={`${rankOf(person.level)} · level ${person.level}`} />
						<Text
							size="small"
							tone="accent"
							text={`Brings in ${money(person.rate)} every two minutes as a manager`}
						/>
					</Beside>
				</Card>
			))}
		</Dialog>
	);
}
