/** Three faces looking for work. They stay on show, with the reason, when nobody can be hired. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { ScoreList } from "client/ui/family/Attributes";
import { StoryLines } from "client/ui/family/LifeStory";
import { Beside, Button, Card, Columns, Face, Placed, Scroll, Stack, Text, picture } from "client/ui/family/kit";
import { FADED, GOLD, useSizes, WARNING } from "client/ui/family/theme";
import { money } from "client/world";
import { SPECIALTIES, TRAITS } from "shared/family/crewTraits";
import { hire, HIRE_COST } from "shared/family/familyRules";
import { firstName, firstPromotion, openSeats, plural, traitEffects, whyNot } from "shared/family/familyText";
import { Candidate } from "shared/family/familyTypes";

function Dossier({ face, index, order }: { readonly face: Candidate; readonly index: number } & Placed) {
	const { view, send } = useDesk();
	const { compact, gap } = useSizes();
	const { state, spendable } = view;
	const reason = whyNot(state, spendable, (copy, pay) => hire(copy, index, pay, 0));
	const [good, bad] = traitEffects(face.trait) as readonly [string, string | undefined];
	const [first, second] = firstPromotion(face.specialty);
	const price = state.freeHires > 0 ? `Free (${state.freeHires} left)` : `Hire for ${money(HIRE_COST)}`;
	return (
		<Stack order={order} gap={gap}>
			<Card>
				<Beside
					sideWidth={compact ? 44 : 64}
					side={<Face name={face.name} look={face.look} person={picture(face)} size={compact ? 44 : 64} />}
				>
					<Text text={face.name} />
					<Text size="small" color={FADED} text={`${SPECIALTIES[face.specialty].title} · ${face.age}`} />
				</Beside>
				<Text size="small" light={true} text={SPECIALTIES[face.specialty].text} />
				<Button
					key="Hire"
					kind="primary"
					text={price}
					disabled={reason !== undefined}
					onPress={() => send({ kind: "hire", index })}
				/>
				{reason !== undefined && <Text size="small" color={WARNING} text={reason} />}
			</Card>
			<Card>
				<StoryLines face={face} />
			</Card>
			<Card>
				<ScoreList face={face} />
			</Card>
			<Card>
				<Text text={TRAITS[face.trait].title} />
				<Text size="small" light={true} text={`+  ${good}`} />
				{bad !== undefined && <Text size="small" light={true} color={WARNING} text={`–  ${bad}`} />}
				<Text size="small" color={GOLD} text="First promotion, pick one" />
				<Text size="small" light={true} text={`${first.title}: ${first.text.lower()}`} />
				<Text size="small" light={true} text={`${second.title}: ${second.text.lower()}`} />
			</Card>
		</Stack>
	);
}

export function HireTab() {
	const { view, goTo } = useDesk();
	const { compact, width } = useSizes();
	const { state } = view;
	const seats = openSeats(state);
	const waiting = state.recruits.filter((each) => each.fellAt !== undefined);
	return (
		<Scroll>
			{seats > 0 ? (
				<Text key="Seats" text={plural(seats, "open seat")} />
			) : (
				<Beside
					key="Seats"
					after={true}
					sideWidth={compact ? 220 : 280}
					side={<Button text="Make room at the pool hall" onPress={() => goTo("district")} />}
				>
					<Text text="Every seat is taken" color={WARNING} />
					{waiting.size() > 0 && (
						<Text
							size="small"
							color={FADED}
							text={`${firstName(waiting[0].name)} keeps their seat while they can still be revived`}
						/>
					)}
				</Beside>
			)}
			{state.candidates.size() === 0 && (
				<Card>
					<Text text="Nobody is looking for work right now" />
					<Text size="small" color={FADED} text="New faces come by after you finish more jobs and raids" />
				</Card>
			)}
			<Columns key="Faces" width={width} count={3}>
				{state.candidates.map((face, index) => (
					<Dossier key={face.name} face={face} index={index} />
				))}
			</Columns>
		</Scroll>
	);
}
