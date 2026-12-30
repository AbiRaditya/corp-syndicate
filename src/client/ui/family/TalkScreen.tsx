/** Somebody has asked the Boss something. A small card, never the whole screen. */

import React from "@rbxts/react";
import { Beside, Button, Columns, Dialog, Kicker, On, Outline, Pad, Quote, Round, Stack } from "client/ui/family/kit";
import { Face } from "client/ui/family/portrait";
import { BRASS, PINE, ROOM, useSizes } from "client/ui/family/theme";
import { Candidate } from "shared/family/familyTypes";
import { Conversation, isGame } from "shared/family/home/talk";

interface TalkProps {
	readonly talk: Conversation;
	readonly person: Candidate | undefined;
	/** Undefined when they walk away without answering. */
	readonly onAnswer: (choice: number | undefined) => void;
}

/** Low on the screen and out of the way, because what matters is what they are doing in front of you. */
function AskStrip({ talk, onAnswer }: Omit<TalkProps, "person">) {
	const { compact, pad, screen } = useSizes();
	return (
		<On surface={ROOM}>
			<frame
				AnchorPoint={new Vector2(0.5, 1)}
				Position={new UDim2(0.5, 0, 1, compact ? -8 : -26)}
				Size={UDim2.fromOffset(math.min(compact ? 600 : 780, screen.X - 24), 0)}
				AutomaticSize={Enum.AutomaticSize.Y}
				BackgroundColor3={PINE}
				BackgroundTransparency={0.08}
				BorderSizePixel={0}
				Active={true}
			>
				<Round />
				<Outline color={BRASS} thickness={2} />
				<Pad x={pad} y={compact ? 8 : 12} />
				<Stack gap={7}>
					<Kicker text={talk.name} />
					<Quote text={talk.line} />
					<Columns count={talk.answers.size() + 1}>
						{[
							...talk.answers.map((answer, index) => (
								<Button
									key={`Answer${index}`}
									order={index}
									text={answer}
									onPress={() => onAnswer(index)}
								/>
							)),
							<Button key="Later" order={9} text="Not now" onPress={() => onAnswer(undefined)} />,
						]}
					</Columns>
				</Stack>
			</frame>
		</On>
	);
}

export function TalkScreen({ talk, person, onAnswer }: TalkProps) {
	const { compact } = useSizes();
	const size = compact ? 88 : 148;
	if (isGame(talk)) return <AskStrip talk={talk} onAnswer={onAnswer} />;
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
