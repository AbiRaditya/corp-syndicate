/** Everybody who was lost, and the alumni. It is kept quiet: no counts, no color, nothing to buy. */

import React, { useState } from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { newestFirst } from "client/ui/family/HistorySections";
import { Beside, Button, Card, Columns, Heading, Kicker, Note, Placed, Quote, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { Rim } from "client/ui/family/enamel";
import { ASH, BODY, DIM, GAUGE, HEADING, IVORY, NIGHT, useSizes } from "client/ui/family/theme";
import { localDate, useNow } from "client/ui/family/time";
import { money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { assignmentTitle, countdown, plural, reviveSecondsLeft } from "shared/family/familyText";
import { Memorial } from "shared/family/familyTypes";
import { stonesInOrder } from "shared/family/home/farewell";

const ENGRAVED = Color3.fromRGB(226, 226, 220);

function Headstone({ grave, order }: { readonly grave: Memorial } & Placed) {
	const { figure, body, compact } = useSizes();
	return (
		<frame LayoutOrder={order} Size={new UDim2(1, 0, 0, compact ? 88 : 124)} BackgroundTransparency={1}>
			<frame key="Top" Size={UDim2.fromScale(1, 1)} BackgroundColor3={ASH} BorderSizePixel={0}>
				<uicorner CornerRadius={new UDim(0, compact ? 30 : 44)} />
			</frame>
			<frame
				key="Foot"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={UDim2.fromScale(1, 0.5)}
				BackgroundColor3={ASH}
				BorderSizePixel={0}
			/>
			<textlabel
				key="Name"
				Position={new UDim2(0, 8, 0.2, 0)}
				Size={new UDim2(1, -16, 0.44, 0)}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text={grave.name}
				TextColor3={ENGRAVED}
				TextSize={body + 1}
				TextWrapped={true}
				ZIndex={2}
			/>
			<textlabel
				key="Date"
				Position={new UDim2(0, 4, 0.68, 0)}
				Size={new UDim2(1, -8, 0, figure + 2)}
				BackgroundTransparency={1}
				FontFace={GAUGE}
				Text={localDate(grave.leftAt)}
				TextColor3={ENGRAVED}
				TextSize={figure}
				ZIndex={2}
			/>
		</frame>
	);
}

function Entry({ person, gone, order }: { readonly person: Memorial; readonly gone: boolean } & Placed) {
	const { send } = useDesk();
	const { compact } = useSizes();
	const size = compact ? 48 : 76;
	const { name, look, specialty, level, hiredAt, leftAt, jobs, rescues, earned, lastAssignment, memory } = person;
	return (
		<Card order={order} gap={6}>
			<Beside sideWidth={size} side={<Face name={name} look={look} person={person} size={size} grey={gone} />}>
				<Heading text={name} />
				<Note text={`${SPECIALTIES[specialty].title} · ${rankOf(level)}, level ${level}`} />
				<Note text={`${localDate(hiredAt)} to ${localDate(leftAt)}`} />
			</Beside>
			<Text
				size="small"
				text={`${plural(jobs, "job")}, ${plural(rescues, "rescue")}, ${money(earned)} earned. Last post: ${assignmentTitle(lastAssignment).lower()}.`}
			/>
			<Quote size="small" text={memory} />
			{person.keepsake !== undefined && <Note text={`On the stone: ${person.keepsake}`} />}
			{gone && (
				<Button
					text={person.onPath === true ? "Along the path" : "Move the stone to the path"}
					kind={person.onPath === true ? "picked" : "plain"}
					onPress={() => send({ kind: "path", id: person.id })}
				/>
			)}
		</Card>
	);
}

export function MemorialTab() {
	const { view, start, goTo } = useDesk();
	const { state } = view;
	const { compact, tap, small } = useSizes();
	const [search, setSearch] = useState("");
	const fallen = state.recruits.filter((each) => each.fellAt !== undefined);
	const now = useNow(fallen.size() > 0);
	const wanted = search.lower();
	const lost = stonesInOrder(state.graves);
	const listed = lost.filter((each) => each.name.lower().find(wanted, 1, true)[0] !== undefined);
	return (
		<Page
			kicker="Behind the pool hall"
			title="Memorial"
			views={familyViews(state)}
			view="memorial"
			onView={(id) => start(id as TabId)}
		>
			<Split shares={[0.5, 0.5]}>
				<Side keep="stones">
					{fallen.map((each) => (
						<Pick
							key={`Fallen${each.id}`}
							title={each.name}
							note={`${countdown(reviveSecondsLeft(each, now) ?? 0)} left to bring them back`}
							noteTone="bad"
							sideWidth={compact ? 44 : 64}
							side={
								<Face
									name={each.name}
									look={each.look}
									person={picture(each)}
									size={compact ? 44 : 64}
									grey={true}
								/>
							}
							onPress={() => goTo("person", each.id)}
						/>
					))}
					{lost.size() === 0 && (
						<Card shade="panel">
							<Heading text="Nobody has been lost" />
							<Note text="Long may it stay that way." />
						</Card>
					)}
					<Columns key="Stones" count={3}>
						{lost.map((grave, index) => (
							<Headstone key={`Stone${index}`} grave={grave} />
						))}
					</Columns>
				</Side>
				<Side keep="register">
					{lost.size() > 3 && (
						<textbox
							key="Search"
							Size={new UDim2(1, 0, 0, tap)}
							BackgroundColor3={NIGHT}
							BorderSizePixel={0}
							FontFace={BODY}
							PlaceholderText="Find somebody in the register"
							PlaceholderColor3={DIM}
							Text={search}
							TextColor3={IVORY}
							TextSize={small}
							ClearTextOnFocus={false}
							Change={{ Text: (box) => setSearch(box.Text) }}
						>
							<Rim color={IVORY} thick={1.5} />
						</textbox>
					)}
					{listed.map((grave) => (
						<Entry key={`Grave${grave.id}`} person={grave} gone={true} />
					))}
					<Kicker text="Alumni" />
					{state.alumni.size() === 0 && (
						<Note text="Nobody has retired yet. Anyone who does is remembered here." />
					)}
					{newestFirst(state.alumni).map((person, index) => (
						<Entry key={`Alumni${index}`} person={person} gone={false} />
					))}
				</Side>
			</Split>
		</Page>
	);
}
