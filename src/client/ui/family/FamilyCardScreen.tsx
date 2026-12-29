/** What a family shows off, opened by tapping its car on the Strip. Tapping anything says how to get the same. */

import React, { useState } from "@rbxts/react";
import { TabId } from "client/ui/family/desk";
import { LATER_ROUND } from "shared/jobs/unlocks";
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
	const { card, mine, problem, visitProblem, jobProblem, allianceProblem, rivalry } = view;
	const visits = visitProblem !== LATER_ROUND;
	const [doors, setDoors] = useState(view.doors ?? { closed: false, garden: false });
	const [chosen, setChosen] = useState<number>();
	const [muted, setMuted] = useState(view.muted);
	const inner = math.min(compact ? WIDTH : WIDTH * 1.2, screen.X - 24) - pad * 2 - 10;
	const items = cardItems(card);
	const mute = () => {
		onChallenge({ kind: "mute", on: !muted });
		setMuted(!muted);
	};
	const ask = (request: ChallengeRequest) => {
		onChallenge(request);
		onClose();
	};
	const choose = (closed: boolean, garden: boolean) => {
		onChallenge({ kind: "doors", closed, garden });
		setDoors({ closed, garden });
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
				mine ? (
					visits && (
						<Columns key="Doors" width={inner} count={2} gap={6}>
							<Button
								text={doors.closed ? "Visitors: not now" : "Visitors: welcome"}
								onPress={() => choose(!doors.closed, doors.garden)}
							/>
							<Button
								text={doors.garden ? "Quiet garden: open" : "Quiet garden: private"}
								disabled={doors.closed}
								onPress={() => choose(doors.closed, !doors.garden)}
							/>
						</Columns>
					)
				) : (
					<Columns
						key="Together"
						width={inner}
						count={1 + (visits ? 1 : 0) + (allianceProblem === undefined ? 1 : 0)}
						gap={6}
					>
						{visits && (
							<Button
								kind="gold"
								text="Visit their block"
								disabled={visitProblem !== undefined}
								onPress={() => ask({ kind: "visit", id: card.id })}
							/>
						)}
						{allianceProblem === undefined && (
							<Button
								text="Invite to your alliance"
								onPress={() => ask({ kind: "invite", id: card.id, about: "alliance" })}
							/>
						)}
						<Button
							text={rivalry !== undefined ? "End the rivalry" : "Ask to be rivals"}
							onPress={() =>
								ask(
									rivalry !== undefined
										? { kind: "end rivalry", id: card.id }
										: { kind: "invite", id: card.id, about: "rivalry" },
								)
							}
						/>
					</Columns>
				),
				<Columns key="Buttons" width={inner} count={3}>
					{mine && <Button text={muted ? "Allow invitations" : "Mute invitations"} onPress={mute} />}
					{mine && <Button text="Change your look" onPress={() => onClose("style")} />}
					{!mine && (
						<Button
							text="Invite to practice"
							disabled={problem !== undefined}
							onPress={() => ask({ kind: "invite", id: card.id, about: "practice" })}
						/>
					)}
					{!mine && jobProblem !== LATER_ROUND && (
						<Button
							text="Two Cars, One Score"
							disabled={jobProblem !== undefined}
							onPress={() => ask({ kind: "invite", id: card.id, about: "two cars" })}
						/>
					)}
					<Button kind="primary" text="Done" onPress={() => onClose()} />
				</Columns>,
			]}
		>
			<Text size="title" text={card.house ?? (mine ? "Your family card" : `${card.name}'s family`)} />
			{card.house !== undefined && <Text size="small" color={FADED} text={`${card.name} is the Boss`} />}
			{rivalry !== undefined && <Text size="small" color={GOLD} text={`Rivals. ${rivalry}`} />}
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
