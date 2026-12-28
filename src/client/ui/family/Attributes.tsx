/** Ten scores, what they do, and the points to raise them. */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Placed, Round, Stack, Text } from "client/ui/family/kit";
import { DARK, FADED, GOLD, LIGHT, RAISED, useSizes } from "client/ui/family/theme";
import { gearOf } from "shared/family/familyRules";
import { firstName, plural } from "shared/family/familyText";
import { Candidate, Recruit } from "shared/family/familyTypes";
import {
	ATTRIBUTE_INFO,
	ATTRIBUTES,
	AttributeId,
	DISCOVERY_LEVELS,
	MOST,
	POINT,
} from "shared/family/people/attributes";
import { describePractice, nextBenefit, SKILL_TITLES } from "shared/family/people/practice";
import { previewOf } from "shared/family/people/preview";

type Spend = Partial<Record<AttributeId, number>>;

function Bar({
	score,
	added = 0,
	found = false,
}: {
	readonly score: number;
	readonly added?: number;
	readonly found?: boolean;
}) {
	return (
		<frame Size={new UDim2(1, 0, 0, 7)} BackgroundColor3={RAISED} BorderSizePixel={0}>
			<Round radius={4} />
			<frame
				key="After"
				Size={UDim2.fromScale((score + added) / MOST, 1)}
				BackgroundColor3={GOLD}
				BorderSizePixel={0}
			>
				<Round radius={4} />
			</frame>
			<frame
				key="Now"
				Size={UDim2.fromScale(score / MOST, 1)}
				BackgroundColor3={found ? Color3.fromRGB(150, 190, 214) : LIGHT}
				BorderSizePixel={0}
			>
				<Round radius={4} />
			</frame>
		</frame>
	);
}

/** All ten at a glance, one line each. */
export function ScoreList({ face, order }: { readonly face: Candidate } & Placed) {
	const { small } = useSizes();
	const line = small + 5;
	return (
		<Stack order={order} gap={2}>
			{ATTRIBUTES.map((id) => (
				<frame key={id} Size={new UDim2(1, 0, 0, line)} BackgroundTransparency={1}>
					<textlabel
						key="Name"
						Size={new UDim2(0.52, 0, 1, 0)}
						BackgroundTransparency={1}
						Font={Enum.Font.GothamMedium}
						Text={ATTRIBUTE_INFO[id].title}
						TextColor3={LIGHT}
						TextSize={small}
						TextTruncate={Enum.TextTruncate.AtEnd}
						TextXAlignment={Enum.TextXAlignment.Left}
					/>
					<textlabel
						key="Score"
						Position={UDim2.fromScale(0.52, 0)}
						Size={new UDim2(0.14, 0, 1, 0)}
						BackgroundTransparency={1}
						Font={Enum.Font.GothamBold}
						Text={tostring(face.scores[id])}
						TextColor3={LIGHT}
						TextSize={small}
					/>
					<frame
						key="Place"
						Position={new UDim2(0.68, 0, 0.5, -3)}
						Size={new UDim2(0.32, 0, 0, 7)}
						BackgroundTransparency={1}
					>
						<Bar score={face.scores[id]} />
					</frame>
				</frame>
			))}
		</Stack>
	);
}

interface RowProps extends Placed {
	readonly recruit: Recruit;
	readonly id: AttributeId;
	readonly points: number;
	readonly left: number;
	readonly onChange: (points: number) => void;
}

function Row({ recruit, id, points, left, onChange, order }: RowProps) {
	const { view } = useDesk();
	const { small, body } = useSizes();
	const score = recruit.scores[id];
	const { now, later, where, note } = previewOf(recruit, id, points, gearOf(view.state, recruit));
	const canAdd = left > 0 && score + (points + 1) * POINT <= MOST;
	const talent = recruit.talents.includes(id);
	const shown = points > 0 ? `${score} → ${score + points * POINT}` : `${score}`;
	const side = body + small;
	const nudge = (text: string, position: UDim2, active: boolean, change: number) => (
		<textbutton
			key={text}
			AnchorPoint={new Vector2(1, 0)}
			Position={position}
			Size={UDim2.fromOffset(side, side)}
			BackgroundColor3={GOLD}
			BackgroundTransparency={active ? 0 : 0.8}
			BorderSizePixel={0}
			AutoButtonColor={active}
			Active={active}
			Font={Enum.Font.GothamBold}
			Text={text}
			TextColor3={DARK}
			TextSize={body}
			Event={{ Activated: () => active && onChange(points + change) }}
		>
			<Round radius={6} />
		</textbutton>
	);
	const spending = recruit.points > 0;
	return (
		<Card order={order} color={RAISED} gap={3}>
			<frame Size={new UDim2(1, 0, 0, spending ? side : body + 2)} BackgroundTransparency={1}>
				<textlabel
					key="Title"
					Size={new UDim2(1, spending ? -side * 2 - 12 : 0, 1, 0)}
					BackgroundTransparency={1}
					Font={Enum.Font.GothamBold}
					Text={`${ATTRIBUTE_INFO[id].title}  ${shown}${talent ? "  ·  talent" : ""}`}
					TextColor3={points > 0 ? GOLD : LIGHT}
					TextSize={body}
					TextTruncate={Enum.TextTruncate.AtEnd}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
				{spending && nudge("–", new UDim2(1, -side - 6, 0, 0), points > 0, -1)}
				{spending && nudge("+", new UDim2(1, 0, 0, 0), canAdd, 1)}
			</frame>
			<Bar score={score} added={points * POINT} found={talent} />
			<Text size="small" light={true} text={later !== undefined ? `${now}\n→ ${later}` : now} />
			{note !== undefined && <Text size="small" color={GOLD} text={note} />}
			<Text size="small" color={FADED} text={where} />
		</Card>
	);
}

function discoveryText(recruit: Recruit): string {
	const coming = DISCOVERY_LEVELS[recruit.discovered];
	if (coming === undefined) return "Both hidden talents have come out";
	const which = recruit.discovered === 0 ? "A hidden talent" : "Another hidden talent";
	return `${which} comes out at level ${coming}`;
}

/** Points can be moved around until they are confirmed. */
export function AttributesCard({
	recruit,
	width,
	order,
}: { readonly recruit: Recruit; readonly width: number } & Placed) {
	const { send } = useDesk();
	const { pad } = useSizes();
	const [spend, setSpend] = useState<Spend>({});
	const [open, setOpen] = useState(false);
	let used = 0;
	for (const [, points] of pairs(spend)) used += points;
	// Spent already, or another person's page.
	const plan = used > recruit.points ? {} : spend;
	if (plan !== spend) used = 0;
	const left = recruit.points - used;
	const name = firstName(recruit.name);
	return (
		<Stack order={order} gap={6}>
			<Card gap={6} edge={recruit.points > 0 ? GOLD : undefined}>
				<Text text="Attributes" />
				<Text
					size="small"
					color={recruit.points > 0 ? GOLD : FADED}
					text={
						recruit.points > 0
							? `${plural(left, "point")} to train. Each adds ${POINT}. Nothing is final until you confirm.`
							: "Every promotion brings two points to train"
					}
				/>
				{used > 0 && (
					<Columns width={width - pad * 2} count={2}>
						<Button
							kind="gold"
							text={`Train ${name}`}
							onPress={() => {
								send({ kind: "train", id: recruit.id, spend: plan });
								setSpend({});
							}}
						/>
						<Button kind="outline" text="Undo" onPress={() => setSpend({})} />
					</Columns>
				)}
				<Text size="small" light={true} text={discoveryText(recruit)} />
				{!open && <ScoreList face={recruit} />}
				<Button
					kind={recruit.points > 0 && !open ? "gold" : "outline"}
					text={open ? "Show less" : recruit.points > 0 ? "Choose what to train" : "What each one does"}
					onPress={() => setOpen(!open)}
				/>
			</Card>
			{open && (
				<Columns width={width} count={2} gap={6}>
					{ATTRIBUTES.map((id) => (
						<Row
							key={id}
							recruit={recruit}
							id={id}
							points={plan[id] ?? 0}
							left={left}
							onChange={(points) => setSpend({ ...plan, [id]: points })}
						/>
					))}
				</Columns>
			)}
		</Stack>
	);
}

/** Learned by doing, never bought. */
export function PracticeCard({ recruit, order }: { readonly recruit: Recruit } & Placed) {
	return (
		<Card order={order} gap={5}>
			<Text text="Practice" />
			{(["melee", "firearms"] as const).map((skill) => (
				<Stack key={skill} gap={2}>
					<Text size="small" text={`${SKILL_TITLES[skill]} · ${describePractice(recruit[skill])}`} />
					<Text
						size="small"
						light={true}
						color={FADED}
						text={nextBenefit(skill, recruit[skill]) ?? "Nothing left to learn"}
					/>
				</Stack>
			))}
			<Text
				size="small"
				color={FADED}
				text="One credit for each operation they come through after really using it"
			/>
		</Card>
	);
}
