/**
 * The family's history: what it keeps, how its raids went, and the people it
 * remembers. The memorial is kept quiet: no counts, no colour, nothing to buy.
 */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { FirstFour, Gifts, Jewelry, newestFirst, PastRaids } from "client/ui/family/HistorySections";
import { Beside, Button, Card, Columns, Face, Placed, Round, Scroll, Text } from "client/ui/family/kit";
import { DARK, FADED, STONE, useSizes } from "client/ui/family/theme";
import { localDate } from "client/ui/family/time";
import { money } from "client/world";
import { stonesInOrder } from "shared/family/home/farewell";
import { SPECIALTIES } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { assignmentTitle, plural } from "shared/family/familyText";
import { Memorial } from "shared/family/familyTypes";
import { TesterTools } from "client/ui/family/TesterTools";
import { TEST_ROUND } from "shared/family/testRound";

const ENGRAVED = Color3.fromRGB(212, 210, 206);

function Headstone({ grave, order }: { readonly grave: Memorial } & Placed) {
	const { small, body, compact } = useSizes();
	return (
		<frame
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, compact ? 88 : 116)}
			BackgroundColor3={STONE}
			BorderSizePixel={0}
		>
			<Round radius={compact ? 30 : 40} />
			<frame
				key="Foot"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={UDim2.fromScale(1, 0.5)}
				BackgroundColor3={STONE}
				BorderSizePixel={0}
			/>
			<textlabel
				key="Name"
				Position={new UDim2(0, 6, 0.2, 0)}
				Size={new UDim2(1, -12, 0.42, 0)}
				BackgroundTransparency={1}
				Font={Enum.Font.GothamBold}
				Text={grave.name}
				TextColor3={ENGRAVED}
				TextSize={body}
				TextWrapped={true}
				ZIndex={2}
			/>
			<textlabel
				key="Date"
				Position={new UDim2(0, 4, 0.66, 0)}
				Size={new UDim2(1, -8, 0, small + 4)}
				BackgroundTransparency={1}
				Font={Enum.Font.GothamMedium}
				Text={localDate(grave.leftAt)}
				TextColor3={ENGRAVED}
				TextSize={small}
				ZIndex={2}
			/>
		</frame>
	);
}

function Entry({ person, gone, order }: { readonly person: Memorial; readonly gone: boolean } & Placed) {
	const { send } = useDesk();
	const { compact } = useSizes();
	const size = compact ? 44 : 64;
	return (
		<Card order={order}>
			<Beside
				sideWidth={size}
				side={<Face name={person.name} look={person.look} person={person} size={size} grey={gone} />}
			>
				<Text text={person.name} />
				<Text
					size="small"
					color={FADED}
					text={`${SPECIALTIES[person.specialty].title} · ${rankOf(person.level)}, level ${person.level} · ${localDate(person.hiredAt)} to ${localDate(person.leftAt)}`}
				/>
				<Text
					size="small"
					light={true}
					text={`${plural(person.jobs, "job")} · ${plural(person.rescues, "rescue")} · ${money(person.earned)} earned · Last assignment: ${assignmentTitle(person.lastAssignment).lower()}`}
				/>
				<Text size="small" light={true} color={FADED} text={`"${person.memory}"`} />
				{person.keepsake !== undefined && (
					<Text size="small" color={FADED} text={`On the stone: ${person.keepsake}`} />
				)}
			</Beside>
			{gone && (
				<Button
					kind={person.onPath === true ? "gold" : "outline"}
					text={person.onPath === true ? "Along the path" : "Move the stone to the path"}
					onPress={() => send({ kind: "path", id: person.id })}
				/>
			)}
		</Card>
	);
}

/** What people's own goals left in the hall. */
function Marks() {
	const { marks } = useDesk().view.state;
	if (marks.size() === 0) return <frame Size={UDim2.fromOffset(0, 0)} />;
	return (
		<Card gap={4}>
			<Text text="On the wall by the door" />
			{newestFirst(marks).map((mark, index) => (
				<Text
					key={`Mark${index}`}
					size="small"
					light={true}
					text={`${mark.text.sub(1, 1).upper()}${mark.text.sub(2)}. ${mark.name}, ${localDate(mark.at)}. ${mark.choice}.`}
				/>
			))}
		</Card>
	);
}

/** Not everyone wants the screen to jump when they are hit. */
function Comfort() {
	const { send, view } = useDesk();
	const calm = view.state.calm === true;
	return (
		<Card gap={8}>
			<Text text="Fight effects" />
			<Text
				size="small"
				color={FADED}
				text={
					calm
						? "Flashes, shaking and vibration are off. Fights play the same."
						: "Flashes, shaking and vibration are on."
				}
			/>
			<Button
				kind="outline"
				text={calm ? "Turn them back on" : "Turn them off"}
				onPress={() => send({ kind: "calm", on: !calm })}
			/>
		</Card>
	);
}

export function MemorialTab() {
	const { graves, alumni } = useDesk().view.state;
	const { width, compact } = useSizes();
	const [search, setSearch] = useState("");
	const wanted = search.lower();
	const lost = stonesInOrder(graves);
	const listed = lost.filter((each) => each.name.lower().find(wanted, 1, true)[0] !== undefined);
	return (
		<Scroll>
			<Text size="title" text="History" />
			<FirstFour />
			<Marks />
			<Jewelry />
			<Gifts />
			<PastRaids />
			<Text text="In memory" />
			{lost.size() === 0 && (
				<Card color={DARK}>
					<Text size="small" color={FADED} text="Nobody has been lost. Long may it stay that way." />
				</Card>
			)}
			<Columns key="Stones" width={width} count={compact ? 5 : 7}>
				{lost.map((grave, index) => (
					<Headstone key={`Stone${index}`} grave={grave} />
				))}
			</Columns>
			{lost.size() > 3 && (
				<textbox
					key="Search"
					Size={new UDim2(1, 0, 0, 38)}
					BackgroundColor3={DARK}
					BorderSizePixel={0}
					Font={Enum.Font.GothamMedium}
					PlaceholderText="Find somebody in the register"
					Text={search}
					TextColor3={FADED}
					TextSize={16}
					ClearTextOnFocus={false}
					Change={{ Text: (box) => setSearch(box.Text) }}
				>
					<Round />
				</textbox>
			)}
			{listed.map((grave) => (
				<Entry key={`Grave${grave.id}`} person={grave} gone={true} />
			))}
			<Text text="Alumni" />
			{alumni.size() === 0 && (
				<Text size="small" color={FADED} text="Nobody has retired yet. Anyone who does is remembered here." />
			)}
			{newestFirst(alumni).map((person, index) => (
				<Entry key={`Alumni${index}`} person={person} gone={false} />
			))}
			<Comfort />
			{TEST_ROUND && <TesterTools />}
		</Scroll>
	);
}
