/**
 * The choice at the car: go back for them, or leave. There is no close button,
 * and leaving takes two answers in different places on the screen.
 */

import React, { useEffect, useState } from "@rbxts/react";
import { Beside, Button, Card, Dialog, Face, Pair, Text } from "client/ui/family/kit";
import { FADED, GOLD, useSizes, WARNING } from "client/ui/family/theme";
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
	const size = compact ? 48 : 72;

	if (leaving) {
		return (
			<Dialog
				key="Confirm"
				edge={WARNING}
				footer={
					<Pair>
						<Button
							kind="outline"
							text={`Leave without ${names}`}
							disabled={waiting}
							onPress={() => answer("leave")}
						/>
						<Button kind="primary" text="Don't leave yet" onPress={() => setLeaving(false)} />
					</Pair>
				}
			>
				<Text size="title" text={`Leave without ${names}?`} />
				<Text
					text={`${one ? `${names} has` : "They each have"} ${hours} real hours. After that they're gone for good.`}
				/>
				<Text
					text={`Bringing them back costs ${money(reviveCost)}${one ? "" : " each"}, any time before the ${hours} hours run out.`}
				/>
				<Text color={WARNING} text="The clock keeps running while you're offline." />
				{people
					.filter((each) => each.invested > 0)
					.map((each) => (
						<Text
							key={`Risk${each.id}`}
							size="small"
							text={`${money(each.invested)} of gear and investments would be lost with ${firstName(each.name)}`}
						/>
					))}
			</Dialog>
		);
	}
	return (
		<Dialog
			key="Choice"
			edge={WARNING}
			footer={[
				<Button
					key="Back"
					kind="primary"
					height={compact ? 50 : 60}
					text={goBack}
					disabled={waiting}
					onPress={() => answer(resumed ? "forfeit" : "return")}
				/>,
				<Button
					key="Leave"
					kind="outline"
					text={`Leave without ${names}`}
					disabled={waiting}
					onPress={() => {
						setQuiet(SETTLE_SECONDS);
						setLeaving(true);
					}}
				/>,
			]}
		>
			<Text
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
						<Text text={person.name} />
						<Text size="small" color={FADED} text={`${rankOf(person.level)} · level ${person.level}`} />
						<Text
							size="small"
							color={GOLD}
							text={`${firstName(person.name)} brings in ${money(person.rate)} every two minutes as a manager`}
						/>
					</Beside>
				</Card>
			))}
		</Dialog>
	);
}
