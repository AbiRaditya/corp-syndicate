/** Somebody has asked the Boss something. A small card, never the whole screen. */

import React from "@rbxts/react";
import { Beside, Button, Dialog, Face, Stack, Text } from "client/ui/family/kit";
import { GOLD, useSizes } from "client/ui/family/theme";
import { Conversation } from "shared/family/home/talk";
import { Candidate } from "shared/family/familyTypes";

interface TalkProps {
	readonly talk: Conversation;
	readonly person: Candidate | undefined;
	/** Undefined when they walk away without answering. */
	readonly onAnswer: (choice: number | undefined) => void;
}

export function TalkScreen({ talk, person, onAnswer }: TalkProps) {
	const { compact } = useSizes();
	const size = compact ? 72 : 104;
	return (
		<Dialog
			width={520}
			edge={GOLD}
			footer={
				<Stack gap={6}>
					{talk.answers.map((answer, index) => (
						<Button key={`Answer${index}`} text={answer} onPress={() => onAnswer(index)} />
					))}
					{talk.about !== "farewell" && (
						<Button key="Later" kind="outline" text="Another time" onPress={() => onAnswer(undefined)} />
					)}
				</Stack>
			}
		>
			<Beside
				sideWidth={size}
				side={
					<Face
						name={talk.name}
						look={person?.look ?? 0}
						person={person && { complexion: person.complexion, outfit: person.wardrobe.home }}
						size={size}
					/>
				}
			>
				<Text text={talk.name} color={GOLD} />
				<Text light={true} text={talk.line} />
			</Beside>
		</Dialog>
	);
}
