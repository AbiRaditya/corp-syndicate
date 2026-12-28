/** Who somebody is when nobody is fighting. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Card, Placed, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD } from "client/ui/family/theme";
import { firstName } from "shared/family/familyText";
import { bondLine } from "shared/family/home/bonds";
import { isReady, needsOf } from "shared/family/home/goals";
import { feelingOf } from "shared/family/home/trust";
import { Candidate, Recruit } from "shared/family/familyTypes";
import { storyOf } from "shared/family/people/stories";

/** The short version, on a dossier. */
export function StoryLines({ face, order }: { readonly face: Candidate } & Placed) {
	const story = storyOf(face.story);
	return (
		<Stack order={order} gap={4}>
			<Text size="small" color={GOLD} text={`“${story.voice}”`} />
			<Text size="small" light={true} text={`${story.before}.`} />
			<Text size="small" light={true} text={`Wants to ${story.wants}.`} />
			<Text size="small" light={true} color={FADED} text={story.bond} />
		</Stack>
	);
}

export function LifeStory({ face, order }: { readonly face: Recruit } & Placed) {
	const { state } = useDesk().view;
	const story = storyOf(face.story);
	const name = firstName(face.name);
	const needs = needsOf(state, face);
	return (
		<Stack order={order} gap={6}>
			<Card gap={5}>
				<Text size="small" color={GOLD} text={`“${story.voice}”`} />
				<Text text="Before Ironvale" />
				<Text size="small" light={true} text={`${story.before}. ${face.age} years old.`} />
				<Text size="small" color={FADED} text={`Always carries ${story.object}. ${name} ${story.habit}.`} />
			</Card>
			<Card gap={5} edge={isReady(state, face) ? GOLD : undefined}>
				<Text text="What matters now" />
				<Text size="small" light={true} text={`${name} wants to ${story.wants}.`} />
				{face.goalDone !== undefined ? (
					<Text
						size="small"
						color={GOLD}
						text={`It happened. What's left of it hangs in the hall: ${story.mark}`}
					/>
				) : (
					<Stack gap={2}>
						{needs.map((need) => (
							<Text
								key={need.text}
								size="small"
								color={need.done ? GOLD : FADED}
								text={`${need.done ? "✓" : "•"}  ${need.text}`}
							/>
						))}
						{isReady(state, face) && (
							<Text size="small" color={GOLD} text={`${name} has something to show you`} />
						)}
					</Stack>
				)}
			</Card>
			<Card gap={5}>
				<Text text="People" />
				<Text size="small" light={true} text={`You: ${feelingOf(face)}. ${story.bond}`} />
				{state.recruits
					.filter((each) => each.id !== face.id)
					.map((each) => ({ each, line: bondLine(state, face, each) }))
					.filter(({ line }) => line !== undefined)
					.map(({ each, line }) => (
						<Text
							key={`Bond${each.id}`}
							size="small"
							light={true}
							text={`${firstName(each.name)}: ${line}`}
						/>
					))}
			</Card>
		</Stack>
	);
}
