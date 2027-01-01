/** The family wall. Whoever comes out with the Boss hangs large in the middle of it, and everybody else by where they are. */

import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { Button, Placed, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Hung, picture } from "client/ui/family/portrait";
import { CREAM, HAND, RED, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { perkChoice } from "shared/family/crewTraits";
import { LAST_SEATS, priceTag, SEATS } from "shared/family/familyRules";
import { countdown, firstName, openSeats, reviveSecondsLeft } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";
import { hasDecision } from "shared/family/home/talk";

/** What the small plate under a few photographs says. */
const PLATES: ReadonlyArray<readonly [Assignment, string]> = [
	["guard", "On guard"],
	["pool hall", "Runs the pool hall"],
	["garage", "Runs the garage"],
	["training", "In training"],
	["lead", "On a project"],
	["reserve", "Resting"],
];

export function isReady(recruit: Recruit): boolean {
	return recruit.fellAt === undefined && (recruit.points > 0 || perkChoice(recruit) !== undefined);
}

/** Something the Boss wrote on a corner of the photograph. Tap it to do it. */
function Scrawl({
	text,
	large,
	onPress,
}: {
	readonly text: string;
	readonly large: boolean;
	readonly onPress: () => void;
}) {
	const { compact, tap } = useSizes();
	const size = large ? (compact ? 17 : 24) : compact ? 14 : 17;
	// About as wide as the words, and always large enough for a thumb.
	const wide = math.max(tap, math.floor(text.size() * size * 0.48) + 16);
	return (
		<textbutton
			AnchorPoint={new Vector2(1, 0)}
			Position={new UDim2(1, large ? 6 : 4, 0, large ? 14 : 6)}
			Size={UDim2.fromOffset(wide, tap)}
			BackgroundTransparency={1}
			Text=""
			ZIndex={6}
			Event={{ Activated: onPress }}
		>
			<textlabel
				AnchorPoint={new Vector2(1, 0)}
				Position={UDim2.fromScale(1, 0)}
				Size={UDim2.fromOffset(0, math.floor(size * 1.4))}
				AutomaticSize={Enum.AutomaticSize.X}
				Rotation={-2}
				BackgroundColor3={CREAM}
				BorderSizePixel={0}
				FontFace={HAND}
				Text={text}
				TextColor3={RED}
				TextSize={size}
			>
				<uishadow
					Color={new Color3(0, 0, 0)}
					Transparency={0.6}
					BlurRadius={new UDim(0, 5)}
					Offset={UDim2.fromOffset(0, 2)}
				/>
				<uipadding PaddingLeft={new UDim(0, 8)} PaddingRight={new UDim(0, 8)} />
			</textlabel>
		</textbutton>
	);
}

interface OnWallProps extends Placed {
	readonly recruit: Recruit;
	readonly now: number;
	readonly size?: Vector2;
}

/** One photograph. Tap it for their file, or the note on it for what it says. */
function OnWall({ recruit, now, size, order }: OnWallProps) {
	const { view, goTo, send } = useDesk();
	const { id, look, name, injury } = recruit;
	const left = reviveSecondsLeft(recruit, now);
	const fallen = left !== undefined;
	const large = size === undefined;
	return (
		<Hung
			order={order}
			name={firstName(name)}
			look={look}
			person={picture(recruit)}
			grey={fallen}
			size={size}
			tall={large}
			line={
				fallen
					? countdown(left)
					: injury > 0
						? large
							? `Hurt, misses ${injury}`
							: `Misses ${injury}`
						: undefined
			}
			onPress={() => goTo("person", id)}
		>
			{isReady(recruit) ? (
				<Scrawl
					text={large ? "ready to move up" : "move up"}
					large={large}
					onPress={() => goTo("person", `${id} promote`)}
				/>
			) : (
				hasDecision(view.state, recruit) && (
					<Scrawl text="wants a word" large={large} onPress={() => send({ kind: "talk", id })} />
				)
			)}
		</Hung>
	);
}

/** A nail without a picture, and the clean patch of wall under it. */
function Nail({
	size,
	text,
	onPress,
	order,
}: { readonly size?: Vector2; readonly text: string; readonly onPress: () => void } & Placed) {
	const { compact } = useSizes();
	return (
		<textbutton
			LayoutOrder={order}
			Size={size !== undefined ? UDim2.fromOffset(size.X, size.Y) : UDim2.fromScale(1, 1)}
			BackgroundColor3={CREAM}
			BackgroundTransparency={0.92}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: onPress }}
		>
			<frame
				key="Nail"
				AnchorPoint={new Vector2(0.5, 0.5)}
				Position={UDim2.fromScale(0.5, 0.06)}
				Size={UDim2.fromOffset(compact ? 5 : 7, compact ? 5 : 7)}
				BackgroundColor3={Color3.fromRGB(214, 176, 120)}
				BorderSizePixel={0}
			>
				<uicorner CornerRadius={new UDim(0.5, 0)} />
			</frame>
			<frame
				key="Words"
				Position={UDim2.fromScale(0.08, 0.16)}
				Size={UDim2.fromScale(0.84, 0.8)}
				BackgroundTransparency={1}
			>
				<Text text={text} size="small" />
			</frame>
		</textbutton>
	);
}

interface GroupProps extends Placed {
	readonly title: string;
	readonly bad?: boolean;
	readonly size: Vector2;
	/** How many fit side by side before the next row begins. */
	readonly across: number;
	readonly children: ReadonlyArray<React.Element>;
}

/** A few photographs side by side, and the plate under them. */
function Group({ title, bad = false, size, across, children, order }: GroupProps) {
	const { compact, small, heading } = useSizes();
	const gap = compact ? 8 : 14;
	const plate = compact ? small + 1 : heading - 5;
	const count = children.size();
	const wide = math.min(count, across);
	const rows = math.ceil(count / across);
	const width = wide * size.X + (wide - 1) * gap;
	const height = rows * size.Y + (rows - 1) * gap;
	return (
		<frame LayoutOrder={order} Size={UDim2.fromOffset(width, height + plate + 12)} BackgroundTransparency={1}>
			{children.map((each, index) => (
				<frame
					key={`Place${index}`}
					Position={UDim2.fromOffset(
						(index % across) * (size.X + gap),
						math.floor(index / across) * (size.Y + gap),
					)}
					Size={UDim2.fromOffset(size.X, size.Y)}
					BackgroundTransparency={1}
				>
					{each}
				</frame>
			))}
			<frame
				key="Plate"
				Position={UDim2.fromOffset(0, height + 6)}
				Size={new UDim2(1, 60, 0, plate + 4)}
				BackgroundTransparency={1}
			>
				<Text text={title} face="heading" size={plate} tone={bad ? "bad" : "accent"} cut={true} />
			</frame>
		</frame>
	);
}

/** One thing to do from here: whoever is waiting for the Boss first, then new people, then work. */
function nextMove(state: FamilyState): {
	readonly text: string;
	readonly tab: TabId;
	readonly about?: string | number;
} {
	const { recruits } = state;
	const fallen = recruits.find((each) => each.fellAt !== undefined);
	if (fallen !== undefined) return { text: `Bring ${firstName(fallen.name)} back`, tab: "person", about: fallen.id };
	const ready = recruits.find((each) => isReady(each));
	if (ready !== undefined)
		return { text: `Promote ${firstName(ready.name)}`, tab: "person", about: `${ready.id} promote` };
	if (openSeats(state) > 0 && state.candidates.size() > 0) return { text: "Meet new people", tab: "hire" };
	return { text: "Choose a job", tab: "jobs" };
}

/** Out with the Boss. */
const WITH_YOU = [0, 1];

export function FamilyTab() {
	const { view, goTo, start } = useDesk();
	const { compact, narrow, screen, gap, margin } = useSizes();
	const { state } = view;
	const { recruits } = state;
	const now = useNow(recruits.some((each) => each.fellAt !== undefined));
	const at = (post: Assignment) => recruits.filter((each) => each.fellAt === undefined && each.assignment === post);
	const crew = at("field");
	const fallen = recruits.filter((each) => each.fellAt !== undefined);
	const large = compact ? (narrow ? 0.21 : 0.225) : 0.255;
	const size = compact
		? new Vector2(narrow ? 74 : 84, narrow ? 92 : 102)
		: new Vector2(144, screen.Y > 740 ? 196 : 184);
	const aside = gap * (compact ? 2.4 : 3);
	const across = math.max(
		1,
		math.floor(((screen.X - margin * 2) * (1 - large * 2) - aside) / (size.X + (compact ? 8 : 14))),
	);
	const free = openSeats(state);
	const nails = new Array<number>();
	for (let nail = 1; nail <= free; nail++) nails.push(nail);
	const following = state.seatsBought < LAST_SEATS ? SEATS[state.seatsBought + 1] : undefined;
	const { text, tab, about } = nextMove(state);
	return (
		<Page
			noBack={true}
			views={familyViews(state)}
			view="family"
			onView={(id) => start(id as TabId)}
			right={<Button kind="main" text={text} width="text" onPress={() => goTo(tab, about)} />}
		>
			{WITH_YOU.map((seat) => {
				const recruit = crew[seat] as Recruit | undefined;
				return (
					<frame
						key={`With${seat}`}
						Position={new UDim2(large * seat, gap * seat, 0, 0)}
						Size={new UDim2(large, 0, 1, compact ? -22 : -34)}
						BackgroundTransparency={1}
					>
						{recruit !== undefined ? (
							<OnWall recruit={recruit} now={now} />
						) : (
							<Nail
								text="Nobody hangs here yet. Choose who comes out with you."
								onPress={() => goTo("district", "people")}
							/>
						)}
					</frame>
				);
			})}
			<frame
				key="Plate"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(large * 2, 0, 0, compact ? 17 : 25)}
				BackgroundTransparency={1}
			>
				<Text text="Out with you" face="heading" size={compact ? 16 : 22} tone="accent" cut={true} />
			</frame>
			<scrollingframe
				key="Others"
				Position={new UDim2(large * 2, aside, 0, -6)}
				Size={new UDim2(1 - large * 2, -aside, 1, 12)}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				ScrollBarThickness={3}
				ScrollBarImageColor3={CREAM}
				ScrollingDirection={Enum.ScrollingDirection.Y}
				AutomaticCanvasSize={Enum.AutomaticSize.Y}
				CanvasSize={UDim2.fromOffset(0, 0)}
			>
				<uipadding PaddingTop={new UDim(0, 6)} PaddingLeft={new UDim(0, 6)} />
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					Wraps={true}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, compact ? 16 : 28)}
				/>
				{fallen.size() > 0 && (
					<Group
						key="Fallen"
						order={0}
						title="Waiting to be brought back"
						bad={true}
						size={size}
						across={across}
					>
						{fallen.map((each) => (
							<OnWall key={`Recruit${each.id}`} recruit={each} now={now} size={size} />
						))}
					</Group>
				)}
				{PLATES.map(([post, title], index) => {
					const people = at(post);
					if (people.size() === 0) return undefined;
					return (
						<Group key={post} order={index + 1} title={title} size={size} across={across}>
							{people.map((each) => (
								<OnWall key={`Recruit${each.id}`} recruit={each} now={now} size={size} />
							))}
						</Group>
					);
				})}
				{free > 0 ? (
					<Group key="Free" order={20} title={`Room for ${free} more`} size={size} across={across}>
						{nails.map((nail) => (
							<Nail
								key={`Nail${nail}`}
								size={size}
								text={nail === 1 ? "Hang somebody new here" : ""}
								onPress={() => start("hire")}
							/>
						))}
					</Group>
				) : (
					following !== undefined && (
						<Group key="Free" order={20} title="The wall is full" size={size} across={across}>
							{[
								<Nail
									key="Nail"
									size={size}
									text={`Room for ${following.slots}: ${priceTag(following.cost)}`}
									onPress={() => goTo("district", "pool hall")}
								/>,
							]}
						</Group>
					)
				)}
			</scrollingframe>
		</Page>
	);
}
