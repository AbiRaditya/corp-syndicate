/** What needs the Boss now, three things at most, and one look at who is where. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Divider, Icon, Panel, Plaque, plaqueHeight, Rim } from "client/ui/family/enamel";
import { HallPicture } from "client/ui/family/HallPicture";
import { Button, Kicker, Scroll, Stack, Text } from "client/ui/family/kit";
import { useDeskArea } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { GAUGE, IVORY, PETROL, SAID, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { IconName } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { isPath } from "shared/campaign/next";
import { PATH_LIST, PATHS } from "shared/campaign/paths";
import { AREAS, areasHeld, capacity, holdsDistrict } from "shared/family/familyRules";
import { countdown, firstName, reviveSecondsLeft } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";
import { familyTitle } from "shared/family/house";
import { Lead, leadsOf } from "shared/family/leads";
import { projectTitle, workOf } from "shared/family/projects";

/** "$300" and "Free" fit beside a title. A sentence does not. */
const SHORT_REWARD = 8;
const SHORT_ACTION = 10;
/** What a lead is about, by where it leads. */
const SIGNS: Record<Lead["screen"], IconName> = {
	person: "star",
	family: "people",
	hire: "people",
	jobs: "phone",
	district: "map",
	plan: "map",
	raid: "raid",
};

function building(state: FamilyState): string {
	const { construction } = state.works;
	if (construction === undefined) return "The builders are free";
	return `${projectTitle(state, construction.what)}: ${construction.done} of ${workOf(state, construction.what)}`;
}

function useFollow(): (lead: Lead) => void {
	const { goTo, send } = useDesk();
	return ({ request, screen, about }) => (request !== undefined ? send(request) : goTo(screen, about));
}

/** One lead, as plain data. Following it opens a page, or asks the server for the scene. */
function LeadRow({ lead, order }: { readonly lead: Lead; readonly order?: number }) {
	const { compact } = useSizes();
	const follow = useFollow();
	const { title, text, reward, screen } = lead;
	const priced = reward !== undefined && reward.size() <= SHORT_REWARD;
	return (
		<Pick
			order={order}
			title={title}
			note={compact ? undefined : text}
			value={priced ? reward : undefined}
			slim={compact}
			side={<Icon name={SIGNS[screen]} size={compact ? 20 : 34} />}
			sideWidth={compact ? 22 : 40}
			onPress={() => follow(lead)}
		/>
	);
}

/** What comes first, with its clock if it has one, and the button that goes there. */
function ForTheBoss() {
	const { view, goTo, send } = useDesk();
	const { compact, pad, heading, tap } = useSizes();
	const { state } = view;
	const { main, other } = leadsOf(state);
	const follow = useFollow();
	const urgent = main.urgent === true;
	const now = useNow(urgent);
	const fallen = urgent ? state.recruits.find((each) => each.fellAt !== undefined) : undefined;
	const left = fallen !== undefined ? reviveSecondsLeft(fallen, now) : undefined;
	// "Try it" on the largest button says nothing. What it is about does.
	const named = main.action.size() < SHORT_ACTION;
	const edge = pad + (compact ? 0 : 4);
	const top = plaqueHeight(heading) + (compact ? 8 : 20);
	const tall = compact ? tap + 2 : 68;
	return (
		<Panel opens={true}>
			<frame
				key="Title"
				Position={UDim2.fromOffset(0, compact ? 6 : 12)}
				Size={new UDim2(1, 0, 0, plaqueHeight(heading))}
				BackgroundTransparency={1}
			>
				<Plaque text="For the Boss" />
			</frame>
			<frame
				key="List"
				Position={UDim2.fromOffset(edge, top)}
				Size={new UDim2(1, -edge - 8, 1, -top - tall - edge - (compact ? 4 : 10))}
				BackgroundTransparency={1}
			>
				<Scroll keep="home" gap={compact ? 6 : 10}>
					<Stack gap={2}>
						{left !== undefined && <Text text={`Time left: ${countdown(left)}`} face="gauge" tone="bad" />}
						{!named && <Text text={main.title} face="strong" size={compact ? "body" : "heading"} />}
						<Text text={main.text} size="small" tone="faded" />
						{main.reward !== undefined && (
							<Text text={main.reward} face="gauge" size="small" tone="accent" />
						)}
						{main.locked !== undefined && <Text text={main.locked} size="small" tone="bad" face="strong" />}
					</Stack>
					{other !== undefined && <LeadRow lead={other} />}
					{state.house === undefined && state.opened && (
						<Pick
							title="Name the family"
							slim={true}
							side={<Icon name="house" size={compact ? 20 : 34} />}
							sideWidth={compact ? 22 : 40}
							onPress={() => goTo("house")}
						/>
					)}
					{holdsDistrict(state) && (
						<Stack gap={4}>
							<Kicker text="What matters to you now" />
							<Choice
								count={1}
								options={PATH_LIST.map((id) => ({ id, title: PATHS[id].title }))}
								picked={isPath(state.pinned) ? [state.pinned] : []}
								onPick={(goal) => send({ kind: "goal", goal })}
							/>
						</Stack>
					)}
					{state.opened && (
						<Pick
							title="Rescue drill"
							note={compact ? undefined : "A free rehearsal. Nobody gets hurt"}
							slim={true}
							side={<Icon name="bandage" size={compact ? 20 : 34} />}
							sideWidth={compact ? 22 : 40}
							onPress={() => send({ kind: "drill" })}
						/>
					)}
				</Scroll>
			</frame>
			<frame
				key="Go"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, edge, 1, -edge)}
				Size={new UDim2(1, -edge * 2, 0, tall)}
				BackgroundTransparency={1}
			>
				<Button
					kind="main"
					tall={tall}
					text={named ? main.title : main.action}
					disabled={main.locked !== undefined}
					sends={main.request !== undefined}
					onPress={() => follow(main)}
				/>
			</frame>
		</Panel>
	);
}

/** Where the family is at home: the hall, whose it is, and what is being built. */
function Hall() {
	const { view } = useDesk();
	const { compact, body, heading } = useSizes();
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
				<Plaque text={familyTitle(state)} size={heading + (compact ? 0 : 2)} />
			</frame>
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
	const size = compact ? 50 : 92;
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
									Position={new UDim2(0.5, 0, 0, compact ? 7 : 12)}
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
									Size={new UDim2(1, 0, 0, plaqueHeight(compact ? 12 : 17))}
									BackgroundTransparency={1}
									ZIndex={8}
								>
									<Plaque
										text={more > 0 ? `${title} +${more}` : title}
										size={compact ? 12 : 17}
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
	const foot = compact ? 86 : 158;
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
				<ForTheBoss />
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
