/** The wall of portraits. Tapping one opens that person's page in the ledger. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import {
	Beside,
	Button,
	Card,
	Columns,
	Face,
	Pad,
	Placed,
	Round,
	Scroll,
	Text,
	picture as pictured,
} from "client/ui/family/kit";
import { CARD, DARK, FADED, GOLD, LIGHT, RAISED, WARNING, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { familyTitle } from "shared/family/house";
import { hasDecision } from "shared/family/home/talk";
import { hasToken } from "shared/family/gear";
import { perkChoice, SPECIALTIES } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { conditionOf, countdown, openSeats, reviveSecondsLeft, seatSummary } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { firstLookProblem } from "shared/family/style";

function Line({ text, y, color = LIGHT }: { readonly text: string; readonly y: number; readonly color?: Color3 }) {
	const { small } = useSizes();
	return (
		<textlabel
			Position={UDim2.fromOffset(0, y)}
			Size={new UDim2(1, 0, 0, small + 4)}
			BackgroundTransparency={1}
			Font={Enum.Font.GothamBold}
			Text={text}
			TextColor3={color}
			TextSize={small}
			TextTruncate={Enum.TextTruncate.AtEnd}
			TextXAlignment={Enum.TextXAlignment.Left}
		/>
	);
}

/** Short enough on a phone that the third row peeks out and invites a scroll. */
function pictureHeight(compact: boolean): number {
	return compact ? 48 : 84;
}

interface PortraitProps extends Placed {
	readonly recruit: Recruit;
	readonly now: number;
	readonly onOpen: () => void;
}

function Portrait({ recruit, now, onOpen, order }: PortraitProps) {
	const { compact, small } = useSizes();
	const left = reviveSecondsLeft(recruit, now);
	const fallen = left !== undefined;
	const promotion = !fallen && perkChoice(recruit) !== undefined;
	const wantsWord = hasDecision(useDesk().view.state, recruit);
	const picture = pictureHeight(compact);
	const line = small + 4;
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, picture + line * 3 + 20)}
			BackgroundColor3={CARD}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: onOpen }}
		>
			<Round />
			<Pad x={7} y={7} />
			<uistroke
				Color={promotion ? GOLD : fallen ? WARNING : RAISED}
				Thickness={2}
				ApplyStrokeMode={Enum.ApplyStrokeMode.Border}
			/>
			<Face
				name={recruit.name}
				look={recruit.look}
				person={pictured(recruit)}
				size={picture}
				wide={true}
				grey={fallen}
				low={promotion ? small + 6 : 0}
			>
				<textlabel
					key="Level"
					Position={UDim2.fromOffset(4, 4)}
					Size={UDim2.fromOffset(small * 2 + 10, small + 6)}
					BackgroundColor3={DARK}
					BackgroundTransparency={0.2}
					BorderSizePixel={0}
					Font={Enum.Font.GothamBold}
					Text={`Lv ${recruit.level}`}
					TextColor3={LIGHT}
					TextSize={small}
				>
					<Round radius={5} />
				</textlabel>
				{promotion && (
					<textlabel
						key="Promotion"
						AnchorPoint={new Vector2(0.5, 1)}
						Position={new UDim2(0.5, 0, 1, 0)}
						Size={new UDim2(1, 0, 0, small + 6)}
						BackgroundColor3={GOLD}
						BorderSizePixel={0}
						Font={Enum.Font.GothamBold}
						Text="Promotion waiting"
						TextColor3={DARK}
						TextSize={small}
					/>
				)}
			</Face>
			<Line y={picture + 5} text={recruit.name} />
			<Line
				y={picture + 5 + line}
				text={`${rankOf(recruit.level)} ${SPECIALTIES[recruit.specialty].title.lower()}`}
				color={FADED}
			/>
			<Line
				y={picture + 5 + line * 2}
				text={
					left !== undefined
						? `${countdown(left)} to revive`
						: wantsWord
							? "Wants a word"
							: conditionOf(recruit)
				}
				color={fallen || recruit.injury > 0 ? WARNING : GOLD}
			/>
		</textbutton>
	);
}

function EmptyFrame({ onOpen, order }: { readonly onOpen: () => void } & Placed) {
	const { compact, small } = useSizes();
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, pictureHeight(compact) + (small + 4) * 3 + 20)}
			BackgroundColor3={CARD}
			BackgroundTransparency={0.7}
			BorderSizePixel={0}
			Font={Enum.Font.GothamBold}
			Text={"Open seat\nSee who's looking"}
			TextColor3={FADED}
			TextSize={small}
			TextWrapped={true}
			Event={{ Activated: onOpen }}
		>
			<Round />
			<uistroke Color={CARD} Thickness={2} ApplyStrokeMode={Enum.ApplyStrokeMode.Border} />
		</textbutton>
	);
}

export function FamilyTab({ onOpen }: { readonly onOpen: (id: number) => void }) {
	const { view, goTo } = useDesk();
	const { compact, width } = useSizes();
	const { state, saved } = view;
	const now = useNow(state.recruits.some((each) => each.fellAt !== undefined));
	const freeLook = firstLookProblem(state) === undefined;
	const empty = new Array<number>();
	for (let seat = 1; seat <= openSeats(state); seat++) empty.push(seat);
	return (
		<Scroll>
			<Beside
				key="Seats"
				after={true}
				sideWidth={compact ? 390 : 560}
				side={
					<Columns
						width={compact ? 390 : 560}
						count={2 + (state.everything === true ? 1 : 0) + (state.house !== undefined ? 1 : 0)}
						gap={6}
					>
						<Button
							kind={freeLook ? "gold" : "plain"}
							text={freeLook ? "Free suit" : "Car and suit"}
							onPress={() => goTo("style")}
						/>
						<Button
							kind={hasToken(state) ? "gold" : "plain"}
							text={hasToken(state) ? "Rosa's token" : "Gear"}
							onPress={() => goTo("gear")}
						/>
						{state.everything === true && <Button text="Friends" onPress={() => goTo("club")} />}
						{state.house !== undefined && <Button text="Name" onPress={() => goTo("house")} />}
					</Columns>
				}
			>
				<Text text={familyTitle(state)} />
				<Text size="small" color={FADED} text={seatSummary(state)} />
			</Beside>
			{state.house === undefined && (
				<Card key="House" edge={GOLD}>
					<Beside
						after={true}
						sideWidth={compact ? 150 : 220}
						side={<Button kind="gold" text="Name the family" onPress={() => goTo("house")} />}
					>
						<Text text="Your family has no name yet" />
						<Text
							size="small"
							color={FADED}
							text="Pick one, and the two colors that go on the pool hall."
						/>
					</Beside>
				</Card>
			)}
			{!state.opened && (
				<Card key="Memory">
					<Text size="small" light={true} text={state.sharedMemory} />
				</Card>
			)}
			{!saved && <Text key="Unsaved" size="small" color={WARNING} text="This place can't save your progress" />}
			<Columns key="Wall" width={width} count={compact ? 4 : math.max(4, math.floor(width / 180))}>
				{state.recruits.map((recruit) => (
					<Portrait
						key={`Recruit${recruit.id}`}
						recruit={recruit}
						now={now}
						onOpen={() => onOpen(recruit.id)}
					/>
				))}
				{empty.map((seat) => (
					<EmptyFrame key={`Seat${seat}`} onOpen={() => goTo("hire")} />
				))}
			</Columns>
		</Scroll>
	);
}
