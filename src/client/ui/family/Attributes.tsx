/** Ten scores, what they do, and the points to raise them. Nothing is spent before it is confirmed. */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import {
	Beside,
	Button,
	Columns,
	Heading,
	Kicker,
	Note,
	Outline,
	Pad,
	Placed,
	Round,
	Rule,
	Text,
} from "client/ui/family/kit";
import { Bar } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { BODY, BRASS, CREAM, EDGE, GLOW, PANEL, STRONG, useSizes, useSurface } from "client/ui/family/theme";
import { perkChoice } from "shared/family/crewTraits";
import { gearOf } from "shared/family/familyRules";
import { firstName, plural } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import {
	ATTRIBUTE_INFO,
	ATTRIBUTES,
	AttributeId,
	DISCOVERY_LEVELS,
	MOST,
	POINT,
	Scores,
} from "shared/family/people/attributes";
import { previewOf } from "shared/family/people/preview";

type Spend = Partial<Record<AttributeId, number>>;

/** All ten at a glance, two by two. */
export function ScoreGrid({ scores, order }: { readonly scores: Scores } & Placed) {
	const { small } = useSizes();
	const surface = useSurface();
	return (
		<Columns order={order} count={2} gap={4}>
			{ATTRIBUTES.map((id) => (
				<frame key={id} Size={new UDim2(1, 0, 0, small + 2)} BackgroundTransparency={1}>
					<textlabel
						key="Name"
						Size={new UDim2(1, -30, 1, 0)}
						BackgroundTransparency={1}
						FontFace={BODY}
						Text={ATTRIBUTE_INFO[id].title}
						TextColor3={surface.text}
						TextSize={small}
						TextTruncate={Enum.TextTruncate.AtEnd}
						TextXAlignment={Enum.TextXAlignment.Left}
					/>
					<textlabel
						key="Score"
						AnchorPoint={new Vector2(1, 0)}
						Position={new UDim2(1, -8, 0, 0)}
						Size={new UDim2(0, 30, 1, 0)}
						BackgroundTransparency={1}
						FontFace={STRONG}
						Text={tostring(scores[id])}
						TextColor3={surface.accent}
						TextSize={small}
						TextXAlignment={Enum.TextXAlignment.Right}
					/>
				</frame>
			))}
		</Columns>
	);
}

interface ScoreProps extends Placed {
	readonly id: AttributeId;
	readonly score: number;
	readonly added: number;
	readonly talent: boolean;
	readonly picked: boolean;
	readonly onPress: () => void;
}

function Score({ id, score, added, talent, picked, onPress, order }: ScoreProps) {
	const { compact, narrow, small, body, tap } = useSizes();
	const size = compact ? small : body;
	const lit = picked || added > 0;
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, compact ? tap : 62)}
			BackgroundColor3={picked ? GLOW : PANEL}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: onPress }}
		>
			<Round radius={4} />
			<Outline color={picked ? BRASS : EDGE.Lerp(PANEL, 0.3)} />
			<Pad x={compact ? 9 : 14} y={compact ? 6 : 10} />
			<textlabel
				key="Name"
				Size={new UDim2(1, -52, 0, size)}
				BackgroundTransparency={1}
				FontFace={STRONG}
				Text={`${ATTRIBUTE_INFO[id].title}${talent && !narrow ? " · talent" : ""}`}
				TextColor3={CREAM}
				TextSize={size}
				TextTruncate={Enum.TextTruncate.AtEnd}
				TextXAlignment={Enum.TextXAlignment.Left}
			/>
			<textlabel
				key="Score"
				AnchorPoint={new Vector2(1, 0)}
				Position={UDim2.fromScale(1, 0)}
				Size={UDim2.fromOffset(70, size)}
				BackgroundTransparency={1}
				FontFace={STRONG}
				Text={added > 0 ? `${score} + ${added}` : `${score}`}
				TextColor3={lit ? BRASS : CREAM}
				TextSize={size}
				TextXAlignment={Enum.TextXAlignment.Right}
			/>
			<frame
				key="Place"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, compact ? 6 : 9)}
				BackgroundTransparency={1}
			>
				<Bar share={score / MOST} more={added / MOST} height={compact ? 6 : 9} />
			</frame>
		</textbutton>
	);
}

function discoveryText(recruit: Recruit): string {
	const coming = DISCOVERY_LEVELS[recruit.discovered];
	if (coming === undefined) return "Both hidden talents have come out.";
	return `${recruit.discovered === 0 ? "A hidden talent" : "Another hidden talent"} comes out at level ${coming}.`;
}

/** Points can be moved around until they are confirmed, or left for another night. */
export function usePromotion(recruit: Recruit) {
	const [spend, setSpend] = useState<Spend>({});
	let used = 0;
	for (const [, points] of pairs(spend)) used += points;
	// Spent already, or another person's page.
	const plan = used > recruit.points ? {} : spend;
	if (plan !== spend) used = 0;
	return { plan, used, left: recruit.points - used, setSpend };
}

export type Promotion = ReturnType<typeof usePromotion>;

interface PromoteProps {
	readonly recruit: Recruit;
	readonly promotion: Promotion;
	readonly picked: AttributeId;
	readonly onPick: (id: AttributeId) => void;
}

export function PromoteView({ recruit, promotion, picked, onPick }: PromoteProps) {
	const { view } = useDesk();
	const { compact } = useSizes();
	const { plan, left, setSpend } = promotion;
	const score = recruit.scores[picked];
	const points = plan[picked] ?? 0;
	const shown = previewOf(recruit, picked, math.max(points, recruit.points > 0 ? 1 : 0), gearOf(view.state, recruit));
	const { now, later, where, note } = shown;
	const canAdd = left > 0 && score + (points + 1) * POINT <= MOST;
	const size = compact ? 40 : 64;
	const change = (by: number) => setSpend({ ...plan, [picked]: points + by });
	const target = math.min(MOST, score + math.max(1, points) * POINT);
	return (
		<Split shares={compact ? [0.56, 0.44] : [0.6, 0.4]}>
			<Side keep={`scores ${recruit.id}`} gap={compact ? 6 : 10}>
				<Kicker
					text={
						recruit.points > 0
							? `Attributes / ${left} of ${plural(recruit.points, "point")} left`
							: "Attributes / two points with every level"
					}
				/>
				<Columns count={2} gap={compact ? 6 : 10}>
					{ATTRIBUTES.map((id) => (
						<Score
							key={id}
							id={id}
							score={recruit.scores[id]}
							added={(plan[id] ?? 0) * POINT}
							talent={recruit.talents.includes(id)}
							picked={id === picked}
							onPress={() => onPick(id)}
						/>
					))}
				</Columns>
				<Note text={`Each point adds ${POINT}. ${discoveryText(recruit)}`} />
			</Side>
			<Side on="paper" gap={compact ? 5 : 8}>
				<Beside
					sideWidth={size}
					side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={size} />}
				>
					<Kicker text={recruit.points > 0 ? `Preview / ${score} to ${target}` : `Now ${score}`} />
					<Heading text={ATTRIBUTE_INFO[picked].title} size={compact ? "heading" : "title"} />
				</Beside>
				<Text size="small" text={ATTRIBUTE_INFO[picked].text} />
				{recruit.talents.includes(picked) && (
					<Text size="small" tone="good" text="A hidden talent that came out." />
				)}
				<Rule />
				<Kicker text={where} />
				<Text face="strong" text={now} />
				{later !== undefined && <Text face="strong" tone="good" text={`Then: ${later}`} />}
				{note !== undefined && <Text size="small" tone="bad" text={note} />}
				{recruit.points > 0 && (
					<Columns count={2} gap={8}>
						<Button text="Take back" disabled={points === 0} onPress={() => change(-1)} />
						<Button text="Add a point" disabled={!canAdd} onPress={() => change(1)} />
					</Columns>
				)}
				{recruit.points > 0 && !canAdd && (
					<Note
						text={
							left === 0
								? "Every point has a place. Confirm, or take one back."
								: "This one can't go higher."
						}
					/>
				)}
			</Side>
		</Split>
	);
}

/** One of two perks. What is passed over comes back at a later level. */
export function PerkView({
	recruit,
	picked,
	onPick,
}: {
	readonly recruit: Recruit;
	readonly picked: string | undefined;
	readonly onPick: (id: string) => void;
}) {
	const { compact } = useSizes();
	const choice = perkChoice(recruit);
	const chosen = choice?.find((each) => each.id === picked) ?? choice?.[0];
	if (choice === undefined || chosen === undefined) {
		return (
			<Side on="paper">
				<Heading text="No perk to choose" size="title" />
				<Text text="Perks come at levels 2, 4 and 7. They are separate from attribute points." />
			</Side>
		);
	}
	return (
		<Split shares={[0.5, 0.5]}>
			<Side>
				{choice.map((perk) => (
					<Pick
						key={perk.id}
						title={perk.title}
						note={compact ? undefined : perk.text}
						picked={perk === chosen}
						onPress={() => onPick(perk.id)}
					/>
				))}
				<Note text="No attribute points are used. The other one comes back at a later level." />
			</Side>
			<Side on="paper" gap={8}>
				<Kicker text={`Preview / ${firstName(recruit.name)}`} />
				<Heading text={chosen.title} size="title" />
				<Text text={`${chosen.text}.`} />
				<Rule />
				<Text
					size="small"
					face="strong"
					text="Pick one, or leave it for later. Once picked, it can't be changed."
				/>
			</Side>
		</Split>
	);
}
