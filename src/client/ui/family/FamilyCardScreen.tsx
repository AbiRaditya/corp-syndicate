/** What a family shows off, opened by tapping its car on the Strip. Tapping anything says how to get the same. */

import React, { useState } from "@rbxts/react";
import { TabId } from "client/ui/family/desk";
import { Button, Card, Columns, Dialog, Text } from "client/ui/family/kit";
import { FADED, GOLD, RAISED, useSizes, WARNING } from "client/ui/family/theme";
import { Tile } from "client/ui/family/Tile";
import { cardItems } from "shared/family/card";
import { CardView, ChallengeRequest } from "shared/family/messages";

const WIDTH = 540;

interface FamilyCardProps {
	readonly view: CardView;
	/** Done with it. Open the back room on this tab, or not at all. */
	readonly onClose: (goTo?: TabId) => void;
	readonly onChallenge: (request: ChallengeRequest) => void;
}

export function FamilyCardScreen({ view, onClose, onChallenge }: FamilyCardProps) {
	const { compact, pad, screen } = useSizes();
	const { card, mine, problem } = view;
	const [chosen, setChosen] = useState<number>();
	const [muted, setMuted] = useState(view.muted);
	const inner = math.min(compact ? WIDTH : WIDTH * 1.2, screen.X - 24) - pad * 2 - 10;
	const items = cardItems(card);
	const mute = () => {
		onChallenge({ kind: "mute", on: !muted });
		setMuted(!muted);
	};
	const invite = () => {
		onChallenge({ kind: "invite", id: card.id });
		onClose();
	};
	return (
		<Dialog
			width={WIDTH}
			edge={GOLD}
			footer={[
				<Card key="How" color={RAISED}>
					<Text
						size="small"
						text={chosen !== undefined ? items[chosen].how : "Tap anything to see how to get it"}
					/>
				</Card>,
				!mine && (
					<Text
						key="Practice"
						size="small"
						color={problem !== undefined ? WARNING : FADED}
						text={
							problem !== undefined
								? `No practice raid now: ${problem}`
								: "A friendly practice raid uses copies of everything. Nobody can lose or earn a thing."
						}
					/>
				),
				<Columns key="Buttons" width={inner} count={mine ? 3 : 2}>
					{mine && <Button text={muted ? "Allow invitations" : "Mute invitations"} onPress={mute} />}
					{mine && <Button text="Change your look" onPress={() => onClose("style")} />}
					{!mine && <Button text="Invite to practice" disabled={problem !== undefined} onPress={invite} />}
					<Button kind="primary" text="Done" onPress={() => onClose()} />
				</Columns>,
			]}
		>
			<Text size="title" text={mine ? "Your family card" : `${card.name}'s family`} />
			<Columns width={inner} count={2} gap={6}>
				{items.map(({ label, value, color }, index) => (
					<Tile
						key={`${label}${index}`}
						title={value}
						note={label}
						color={color && Color3.fromRGB(color[0], color[1], color[2])}
						picked={chosen === index}
						onPress={() => setChosen(index)}
					/>
				))}
			</Columns>
		</Dialog>
	);
}
