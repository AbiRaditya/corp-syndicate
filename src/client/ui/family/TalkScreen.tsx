/** Somebody has asked the Boss something. A small card, never the whole screen. */

import React from "@rbxts/react";
import { Beside, Button, Dialog, Kicker, Quote, Stack } from "client/ui/family/kit";
import { Face } from "client/ui/family/portrait";
import { useSizes } from "client/ui/family/theme";
import { Candidate } from "shared/family/familyTypes";
import { Conversation } from "shared/family/home/talk";

interface TalkProps {
	readonly talk: Conversation;
	readonly person: Candidate | undefined;
	/** Undefined when they walk away without answering. */
	readonly onAnswer: (choice: number | undefined) => void;
}

export function TalkScreen({ talk, person, onAnswer }: TalkProps) {
	const { compact } = useSizes();
	const size = compact ? 88 : 148;
	return (
		<Dialog
			width={540}
			footer={
				<Stack gap={7}>
					{talk.answers.map((answer, index) => (
						<Button key={`Answer${index}`} text={answer} onPress={() => onAnswer(index)} />
					))}
					{talk.about !== "farewell" && (
						<Button key="Later" text="Another time" onPress={() => onAnswer(undefined)} />
					)}
				</Stack>
			}
		>
			<Beside
				gap={6}
				sideWidth={size}
				side={
					<Face
						name={talk.name}
						look={person?.look ?? 0}
						person={
							person && {
								complexion: person.complexion,
								outfit: person.wardrobe.home,
								story: person.story,
							}
						}
						size={size}
					/>
				}
			>
				<Kicker text={talk.name} />
				<Quote text={talk.line} />
			</Beside>
		</Dialog>
	);
}
