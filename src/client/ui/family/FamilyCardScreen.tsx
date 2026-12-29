/** What a family shows off, opened by tapping its car on the Strip. Tapping anything says how to get the same. */

import { capitals } from "client/ui/letters";
import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Columns, inOrder, Kicker, Note, Outline, Placed, Rule, Stack, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Likeness } from "client/ui/family/portrait";
import { Box } from "client/ui/family/Room";
import { Side, Split } from "client/ui/family/Split";
import { BRASS, CREAM, HEADING, INK, useSizes } from "client/ui/family/theme";
import { cardItems, FamilyCard } from "shared/family/card";
import { CardView, ChallengeRequest } from "shared/family/messages";
import { PRIMER, styleItem } from "shared/family/style";
import { LATER_ROUND } from "shared/jobs/unlocks";

const RUBBER = Color3.fromRGB(22, 22, 24);
const GLASS = Color3.fromRGB(48, 58, 70);

/** Their car at dusk, in their paint, with whoever stands beside it. */
export function Showcase({ card }: { readonly card: FamilyCard }) {
	const { heading } = useSizes();
	const [r, g, b] = styleItem(card.paint)?.color ?? PRIMER;
	const paint = Color3.fromRGB(r, g, b);
	return (
		<frame
			Size={UDim2.fromScale(1, 1)}
			BackgroundColor3={new Color3(1, 1, 1)}
			BorderSizePixel={0}
			ClipsDescendants={true}
		>
			<uicorner CornerRadius={new UDim(0, 5)} />
			<uigradient
				Rotation={90}
				Color={
					new ColorSequence([
						new ColorSequenceKeypoint(0, Color3.fromRGB(58, 44, 82)),
						new ColorSequenceKeypoint(0.45, Color3.fromRGB(186, 96, 84)),
						new ColorSequenceKeypoint(0.62, Color3.fromRGB(244, 166, 96)),
						new ColorSequenceKeypoint(0.63, Color3.fromRGB(44, 40, 44)),
						new ColorSequenceKeypoint(1, INK),
					])
				}
			/>
			<Outline />
			{[0.04, 0.13, 0.25, 0.7, 0.8, 0.9].map((x, index) => (
				<Box
					key={`Tower${index}`}
					x={x}
					y={0.34 + (index % 3) * 0.06}
					width={0.08}
					height={0.29 - (index % 3) * 0.06}
					color={Color3.fromRGB(46, 38, 58)}
				/>
			))}
			<Box key="Cabin" x={0.3} y={0.5} width={0.42} height={0.16} color={paint.Lerp(INK, 0.15)} radius={0.3}>
				<Box x={0.08} y={0.2} width={0.38} height={0.6} color={GLASS} radius={0.12} />
				<Box x={0.52} y={0.2} width={0.38} height={0.6} color={GLASS} radius={0.12} />
			</Box>
			<Box key="Body" x={0.1} y={0.61} width={0.84} height={0.15} color={paint} radius={0.25}>
				<uigradient
					Rotation={90}
					Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(120, 120, 130))}
				/>
				<Box x={0.02} y={0.28} width={0.05} height={0.24} color={BRASS} />
				<Box x={0.94} y={0.28} width={0.04} height={0.24} color={Color3.fromRGB(196, 48, 40)} />
				<Box x={0} y={0.62} width={1} height={0.07} color={CREAM} fade={0.2} />
			</Box>
			{[0.24, 0.74].map((x) => (
				<frame
					key={`Wheel${x}`}
					AnchorPoint={new Vector2(0.5, 0.5)}
					Position={UDim2.fromScale(x, 0.76)}
					Size={UDim2.fromScale(0.15, 0.15)}
					BackgroundColor3={RUBBER}
					BorderSizePixel={0}
				>
					<uiaspectratioconstraint AspectRatio={1} />
					<uicorner CornerRadius={new UDim(0.5, 0)} />
					<Box x={0.25} y={0.25} width={0.5} height={0.5} color={CREAM.Lerp(BRASS, 0.4)} radius={0.5} />
				</frame>
			))}
			{card.friend !== undefined && (
				<frame
					key="Friend"
					AnchorPoint={new Vector2(1, 1)}
					Position={UDim2.fromScale(1, 0.98)}
					Size={UDim2.fromScale(0.56, 0.86)}
					BackgroundTransparency={1}
					ZIndex={3}
				>
					<Likeness person={card.friend} whole={true} turn={-16} zoom={1} />
				</frame>
			)}
			<textlabel
				key="Who"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, 10, 1, -8)}
				Size={new UDim2(1, -20, 0, heading)}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text={capitals(card.friend?.name ?? "Just the car")}
				TextColor3={CREAM}
				TextSize={heading}
				TextTruncate={Enum.TextTruncate.AtEnd}
				TextXAlignment={Enum.TextXAlignment.Left}
				ZIndex={4}
			/>
		</frame>
	);
}

/** Everything on the card. Tap one to read how to get the same. */
export function CardFacts({ card, order }: { readonly card: FamilyCard } & Placed) {
	const { compact } = useSizes();
	const [chosen, setChosen] = useState<number>();
	const items = cardItems(card);
	return (
		<Stack order={order} gap={compact ? 6 : 9}>
			<Text
				size="small"
				tone={chosen !== undefined ? "accent" : "faded"}
				text={chosen !== undefined ? items[chosen].how : "Tap anything to see how to get it"}
			/>
			<Columns count={2} gap={compact ? 6 : 9}>
				{items.map(({ label, value, color }, index) => (
					<Pick
						key={`${label}${index}`}
						title={value}
						note={label}
						picked={chosen === index}
						slim={true}
						sideWidth={color !== undefined ? 22 : 0}
						side={
							color !== undefined ? (
								<frame
									Size={UDim2.fromOffset(22, 30)}
									BackgroundColor3={Color3.fromRGB(color[0], color[1], color[2])}
									BorderSizePixel={0}
								>
									<uicorner CornerRadius={new UDim(0, 3)} />
								</frame>
							) : undefined
						}
						onPress={() => setChosen(index)}
					/>
				))}
			</Columns>
		</Stack>
	);
}

interface FamilyCardProps {
	readonly view: CardView;
	readonly onChallenge: (request: ChallengeRequest) => void;
}

export function FamilyCardScreen({ view, onChallenge }: FamilyCardProps) {
	const { close, goTo } = useDesk();
	const { compact } = useSizes();
	const { card, mine, problem, visitProblem, jobProblem, allianceProblem, rivalry } = view;
	const visits = visitProblem !== LATER_ROUND;
	const practices = problem !== LATER_ROUND;
	const [doors, setDoors] = useState(view.doors ?? { closed: false, garden: false });
	const [muted, setMuted] = useState(view.muted);
	const mute = () => {
		onChallenge({ kind: "mute", on: !muted });
		setMuted(!muted);
	};
	const ask = (request: ChallengeRequest) => {
		onChallenge(request);
		close();
	};
	const choose = (closed: boolean, garden: boolean) => {
		onChallenge({ kind: "doors", closed, garden });
		setDoors({ closed, garden });
	};
	const own = [
		<Button key="Mute" text={muted ? "Allow invitations" : "Mute invitations"} onPress={mute} />,
		visits && (
			<Button
				key="Doors"
				text={doors.closed ? "Visitors: not now" : "Visitors: welcome"}
				onPress={() => choose(!doors.closed, doors.garden)}
			/>
		),
		visits && (
			<Button
				key="Garden"
				text={doors.garden ? "Quiet garden: open" : "Quiet garden: private"}
				why={doors.closed ? "Let visitors in first" : undefined}
				onPress={() => choose(doors.closed, !doors.garden)}
			/>
		),
	];
	const theirs = [
		visits && (
			<Button
				key="Visit"
				text="Visit their block"
				why={visitProblem}
				onPress={() => ask({ kind: "visit", id: card.id })}
			/>
		),
		jobProblem !== LATER_ROUND && (
			<Button
				key="Job"
				text="Two Cars, One Score"
				why={jobProblem}
				onPress={() => ask({ kind: "invite", id: card.id, about: "two cars" })}
			/>
		),
		practices && (
			<Button
				key="Practice"
				text="Invite to practice"
				why={problem}
				onPress={() => ask({ kind: "invite", id: card.id, about: "practice" })}
			/>
		),
		allianceProblem === undefined && (
			<Button
				key="Alliance"
				text="Invite to your alliance"
				onPress={() => ask({ kind: "invite", id: card.id, about: "alliance" })}
			/>
		),
	];
	const offers = inOrder(mine ? own : theirs);
	return (
		<Page
			kicker={`The Strip / ${card.house !== undefined ? `${card.name} is the Boss` : "Family card"}`}
			title={card.house ?? (mine ? "Your family card" : `${card.name}'s family`)}
			tag={rivalry !== undefined && !compact ? { text: "Rivals", tone: "bad" } : undefined}
			noBack={true}
			right={[
				!mine && (
					<Button
						key="Rival"
						text={rivalry !== undefined ? "End the rivalry" : "Ask to be rivals"}
						width="text"
						onPress={() =>
							ask(
								rivalry !== undefined
									? { kind: "end rivalry", id: card.id }
									: { kind: "invite", id: card.id, about: "rivalry" },
							)
						}
					/>
				),
				mine && <Button key="Look" text="Change your look" width="text" onPress={() => goTo("style")} />,
				<Button key="Done" kind="main" text="Done" width="text" onPress={close} />,
			]}
		>
			<Split shares={compact ? [0.38, 0.62] : [0.46, 0.54]}>
				<Showcase card={card} />
				<Side on="panel" gap={compact ? 6 : 10}>
					{rivalry !== undefined && (
						<Text size="small" face="strong" tone="bad" text={`Rivals. ${rivalry}`} />
					)}
					<CardFacts card={card} />
					{offers.size() > 0 && <Rule />}
					{offers.size() > 0 && <Kicker text={mine ? "At your door" : "Together"} />}
					{offers.size() > 0 && <Columns count={2}>{offers}</Columns>}
					{!mine && practices && (
						<Note text="A practice raid uses copies of everything. Nobody can lose or earn a thing." />
					)}
				</Side>
			</Split>
		</Page>
	);
}
