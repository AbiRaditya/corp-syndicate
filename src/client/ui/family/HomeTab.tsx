/** What needs the Boss now, three things at most, and one look at who is where. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Divider, Icon, Panel, Plaque, plaqueHeight, Rim } from "client/ui/family/enamel";
import { HallPicture } from "client/ui/family/HallPicture";
import { Button, Heading, Stack } from "client/ui/family/kit";
import { Switch } from "client/ui/family/NavBar";
import { useDeskArea } from "client/ui/family/Page";
import { Face, picture } from "client/ui/family/portrait";
import { ALERT, BRASS, ENAMEL, GAUGE, IVORY, PETROL, SAID, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { IconName } from "client/ui/pictures";
import { capitals, signWidth } from "client/ui/letters";
import { playTune } from "client/ui/tunes";
import { AREAS, areasHeld, capacity, REVIVE_SECONDS } from "shared/family/familyRules";
import { countdown, firstName } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";
import { familyTitle } from "shared/family/house";
import { projectTitle, workOf } from "shared/family/projects";
import { Errand, ErrandPage, errandsOf, MOST_ERRANDS } from "shared/ui/errands";

/** What an errand is about, by where it leads. */
const SIGNS: Record<ErrandPage, IconName> = {
	person: "star",
	clinic: "bandage",
	house: "house",
	hire: "people",
	district: "fixer",
};

function building(state: FamilyState): string {
	const { construction } = state.works;
	if (construction === undefined) return "The builders are free";
	return `${projectTitle(state, construction.what)}: ${construction.done} of ${workOf(state, construction.what)}`;
}

/** One errand: its sign, a few words, and the way there. */
function ErrandRow({ errand, tall, wide }: { readonly errand: Errand; readonly tall: number; readonly wide: number }) {
	const { goTo } = useDesk();
	const { compact, body, heading } = useSizes();
	const { title, page, about, since } = errand;
	const now = useNow(since !== undefined);
	const sign = compact ? 24 : 40;
	const edge = compact ? 11 : 18;
	const words = since !== undefined ? `${title} ${countdown(since + REVIVE_SECONDS - now)}` : title;
	// All of it, always. Long ones are a little smaller.
	const room = wide - edge * 3.6 - sign - (compact ? 20 : 30);
	const letters = math.min(
		compact ? body - 1 : heading - 1,
		math.floor((room / signWidth(capitals(words), 100)) * 100),
	);
	return (
		<textbutton
			Size={new UDim2(1, 0, 0, tall)}
			BackgroundColor3={ENAMEL}
			BackgroundTransparency={0.55}
			BorderSizePixel={0}
			AutoButtonColor={false}
			Text=""
			Event={{
				Activated: () => {
					playTune("click");
					goTo(page, about);
				},
			}}
		>
			<Rim radius={compact ? 13 : 18} color={since !== undefined ? ALERT : IVORY} thick={2} />
			<Icon
				name={since !== undefined ? "bandage" : about === "people" ? "shield" : SIGNS[page]}
				size={sign}
				anchor={new Vector2(0, 0.5)}
				position={new UDim2(0, edge, 0.5, 0)}
			/>
			<frame
				key="Words"
				AnchorPoint={new Vector2(0, 0.5)}
				Position={new UDim2(0, edge * 1.8 + sign, 0.5, 0)}
				Size={new UDim2(1, -edge * 1.8 - sign, 0, math.floor(letters * 1.2))}
				BackgroundTransparency={1}
			>
				<Heading text={words} size={letters} />
			</frame>
			<Icon
				name="arrow"
				size={compact ? 16 : 24}
				color={BRASS}
				anchor={new Vector2(1, 0.5)}
				position={new UDim2(1, -edge, 0.5, 0)}
			/>
		</textbutton>
	);
}

/** Three short lines at most, and under them the door. */
function ForTheBoss({ tall: room, wide }: { readonly tall: number; readonly wide: number }) {
	const { view, start } = useDesk();
	const { compact, pad, heading, tap } = useSizes();
	const errands = errandsOf(view.state);
	const edge = pad - (compact ? 2 : 0);
	const top = plaqueHeight(heading) + (compact ? 8 : 22);
	const tall = compact ? tap + 8 : 80;
	const gap = compact ? 5 : 12;
	const row = math.min(compact ? 50 : 76, math.floor((room - top - tall - edge) / MOST_ERRANDS) - gap);
	return (
		<Panel opens={true}>
			<frame
				key="Title"
				Position={UDim2.fromOffset(0, compact ? 6 : 14)}
				Size={new UDim2(1, 0, 0, plaqueHeight(heading))}
				BackgroundTransparency={1}
			>
				<Plaque text="For the Boss" />
			</frame>
			<frame
				key="List"
				Position={UDim2.fromOffset(edge, top)}
				Size={new UDim2(1, -edge * 2, 0, errands.size() * (row + gap))}
				BackgroundTransparency={1}
			>
				<Stack gap={gap}>
					{errands.map((each) => (
						<ErrandRow key={each.title} errand={each} tall={row} wide={wide - edge * 2} />
					))}
				</Stack>
			</frame>
			<frame
				key="Go"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, edge, 1, -edge)}
				Size={new UDim2(1, -edge * 2, 0, tall)}
				BackgroundTransparency={1}
			>
				<Button kind="main" tall={tall} text="Out tonight" onPress={() => start("night")} />
			</frame>
		</Panel>
	);
}

/** Where the family is at home: the hall, whose it is, and what is being built. */
function Hall() {
	const { view, goTo } = useDesk();
	const { compact, body, heading, tap } = useSizes();
	const { state, saved } = view;
	const tall = compact ? 32 : 48;
	const edge = compact ? 10 : 24;
	const text = compact ? body - 2 : body + 1;
	return (
		<frame Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
			<HallPicture key="Picture" />
			<frame
				key="Name"
				Position={UDim2.fromOffset(edge, compact ? 8 : 20)}
				Size={new UDim2(0.62, 0, 0, plaqueHeight(heading + 2))}
				BackgroundTransparency={1}
				ZIndex={5}
			>
				<Plaque text={familyTitle(state)} size={heading + (compact ? 0 : 2)} fin={compact ? 12 : undefined} />
			</frame>
			{compact && (
				<frame
					key="Settings"
					AnchorPoint={new Vector2(1, 0)}
					Position={new UDim2(1, -6, 0, 6)}
					Size={UDim2.fromOffset(tap, tap)}
					BackgroundTransparency={1}
					ZIndex={6}
				>
					<Switch name="gear" lit={false} ringed={true} onPress={() => goTo("settings")} />
				</frame>
			)}
			<frame
				key="Goal"
				AnchorPoint={new Vector2(0.5, 1)}
				Position={new UDim2(0.5, 0, 1, compact ? -8 : -18)}
				Size={new UDim2(1, -edge * 2, 0, tall)}
				BackgroundColor3={PETROL}
				BorderSizePixel={0}
				ZIndex={5}
			>
				<Rim color={IVORY} />
				<textlabel
					key="Building"
					Position={UDim2.fromOffset(tall / 2, 0)}
					Size={new UDim2(1, -tall / 2 - (compact ? 150 : 250), 1, 0)}
					BackgroundTransparency={1}
					FontFace={SAID}
					Text={saved ? building(state) : "This place can't save your progress"}
					TextColor3={IVORY}
					TextSize={text}
					TextXAlignment={Enum.TextXAlignment.Left}
					TextTruncate={Enum.TextTruncate.AtEnd}
				/>
				<frame
					key="Counts"
					AnchorPoint={new Vector2(1, 0)}
					Position={new UDim2(1, -tall / 2, 0, 0)}
					Size={new UDim2(0, compact ? 128 : 210, 1, 0)}
					BackgroundTransparency={1}
				>
					{(
						[
							["map", `${areasHeld(state)}/${AREAS.size()}`, 0],
							["people", `${state.recruits.size()}/${capacity(state)}`, 0.5],
						] as const
					).map(([icon, count, at]) => (
						<textlabel
							key={icon}
							Position={UDim2.fromScale(at, 0)}
							Size={UDim2.fromScale(0.5, 1)}
							BackgroundTransparency={1}
							FontFace={GAUGE}
							Text={count}
							TextColor3={IVORY}
							TextSize={text + 2}
							TextXAlignment={Enum.TextXAlignment.Left}
						>
							<uipadding PaddingLeft={new UDim(0, text + 16)} />
							<Icon
								name={icon}
								size={text + 4}
								anchor={new Vector2(1, 0.5)}
								position={new UDim2(0, -7, 0.5, 0)}
							/>
						</textlabel>
					))}
				</frame>
			</frame>
		</frame>
	);
}

const GROUPS: ReadonlyArray<readonly [title: string, posts: ReadonlyArray<Assignment>]> = [
	["With you", ["field"]],
	["On guard", ["guard"]],
	["At work", ["pool hall", "garage", "training", "lead"]],
	["Resting", ["reserve"]],
];
/** More faces than this are a number. */
const FACES = 3;

/** Who is where. Any group opens the whole family. */
function WhoIsWhere() {
	const { view, start } = useDesk();
	const { compact } = useSizes();
	const { recruits } = view.state;
	const size = compact ? 54 : 104;
	const groups = GROUPS.map(([title, posts]): readonly [string, ReadonlyArray<Recruit>] => [
		title,
		recruits.filter((each) => each.fellAt === undefined && posts.includes(each.assignment)),
	]).filter(([, people]) => people.size() > 0);
	return (
		<Panel>
			<frame key="Groups" Size={UDim2.fromScale(1, 1)} BackgroundTransparency={1}>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					HorizontalAlignment={Enum.HorizontalAlignment.Center}
					VerticalAlignment={Enum.VerticalAlignment.Center}
					SortOrder={Enum.SortOrder.LayoutOrder}
				/>
				{groups.map(([title, people], index) => {
					const shown = people.filter((_, at) => at < FACES);
					const more = people.size() - shown.size();
					const overlap = math.floor(size * (shown.size() > 2 ? 0.74 : 0.98));
					const wide = overlap * (shown.size() - 1) + size;
					return (
						<React.Fragment key={title}>
							{index > 0 && <Divider key="Line" order={index * 2 - 1} tall={0.66} />}
							<textbutton
								key="Group"
								LayoutOrder={index * 2}
								Size={new UDim2(1 / groups.size(), -2, 1, 0)}
								BackgroundTransparency={1}
								AutoButtonColor={false}
								Text=""
								Event={{
									Activated: () => {
										playTune("click");
										start("family");
									},
								}}
							>
								<frame
									key="Faces"
									AnchorPoint={new Vector2(0.5, 0)}
									Position={new UDim2(0.5, 0, 0, compact ? 6 : 10)}
									Size={UDim2.fromOffset(wide, size)}
									BackgroundTransparency={1}
								>
									{shown.map((each, at) => (
										<frame
											key={`Face${each.id}`}
											Position={UDim2.fromOffset(at * overlap, 0)}
											Size={UDim2.fromOffset(size, size)}
											BackgroundTransparency={1}
											ZIndex={at + 1}
										>
											<Face
												name={firstName(each.name)}
												look={each.look}
												person={picture(each)}
												size={size}
											/>
										</frame>
									))}
								</frame>
								<frame
									key="Plate"
									AnchorPoint={new Vector2(0, 1)}
									Position={new UDim2(0, 0, 1, compact ? -3 : -10)}
									Size={new UDim2(1, 0, 0, plaqueHeight(compact ? 14 : 20))}
									BackgroundTransparency={1}
									ZIndex={8}
								>
									<Plaque
										text={more > 0 ? `${title} +${more}` : title}
										size={compact ? 14 : 20}
										sun={!compact}
									/>
								</frame>
							</textbutton>
						</React.Fragment>
					);
				})}
			</frame>
		</Panel>
	);
}

export function HomeTab() {
	const { compact, gap } = useSizes();
	const area = useDeskArea();
	const foot = compact ? 88 : 166;
	const between = compact ? 6 : gap;
	const side = compact ? 0.42 : 0.36;
	return (
		<frame Position={area.position} Size={area.size} BackgroundTransparency={1}>
			<frame key="Hall" Size={new UDim2(1 - side, -between, 1, -foot - between)} BackgroundTransparency={1}>
				<Hall />
			</frame>
			<frame
				key="Boss"
				Position={UDim2.fromScale(1 - side, 0)}
				Size={new UDim2(side, 0, 1, -foot - between)}
				BackgroundTransparency={1}
			>
				<ForTheBoss tall={area.tall - foot - between} wide={area.wide * side} />
			</frame>
			<frame
				key="Who"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, foot)}
				BackgroundTransparency={1}
			>
				<WhoIsWhere />
			</frame>
		</frame>
	);
}
