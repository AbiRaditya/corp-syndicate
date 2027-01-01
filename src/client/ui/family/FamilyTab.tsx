/** The whole family at a glance: everybody in a round window of the same size, under what they are doing now. */

import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { Divider, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { familyViews } from "client/ui/family/familyViews";
import { Page, useDeskArea } from "client/ui/family/Page";
import { FreeSeat, picture, Seat, seatHeight } from "client/ui/family/portrait";
import { BRASS, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { perkChoice } from "shared/family/crewTraits";
import { LAST_SEATS, priceTag, SEATS } from "shared/family/familyRules";
import { countdown, firstName, openSeats, plural, reviveSecondsLeft } from "shared/family/familyText";
import { Assignment, Recruit } from "shared/family/familyTypes";
import { hasDecision } from "shared/family/home/talk";

/** What stands over a group, in this order. */
const PLATES: ReadonlyArray<readonly [Assignment, string]> = [
	["field", "With you"],
	["guard", "On guard"],
	["pool hall", "Pool hall"],
	["garage", "Garage"],
	["training", "Training"],
	["lead", "On a project"],
	["reserve", "Resting"],
];
const FALLEN = "Bring them back";

export function isReady(recruit: Recruit): boolean {
	return recruit.fellAt === undefined && (recruit.points > 0 || perkChoice(recruit) !== undefined);
}

interface Group {
	readonly title: string;
	readonly people: ReadonlyArray<Recruit>;
	/** Nobody there yet, and room for somebody. */
	readonly free?: { readonly text: string; readonly line?: string; readonly go: () => void };
}

/** Groups side by side, and a new row when they do not fit. None is ever cut in two if it can be helped. */
function rowsOf(groups: ReadonlyArray<Group>, across: number): ReadonlyArray<ReadonlyArray<Group>> {
	const rows = new Array<Array<Group>>();
	let used = math.huge;
	for (const group of groups) {
		const size = group.people.size() + (group.free !== undefined ? 1 : 0);
		if (used + size > across) {
			rows.push([]);
			used = 0;
		}
		rows[rows.size() - 1].push(group);
		used += size;
	}
	return rows;
}

export function FamilyTab() {
	const { view, goTo, start } = useDesk();
	const { compact, tap, pad, heading } = useSizes();
	const area = useDeskArea();
	const { state } = view;
	const { recruits } = state;
	const now = useNow(recruits.some((each) => each.fellAt !== undefined));
	const at = (post: Assignment) => recruits.filter((each) => each.fellAt === undefined && each.assignment === post);
	const fallen = recruits.filter((each) => each.fellAt !== undefined);
	const room = openSeats(state);
	const following = state.seatsBought < LAST_SEATS ? SEATS[state.seatsBought + 1] : undefined;
	const groups = new Array<Group>();
	if (fallen.size() > 0) groups.push({ title: FALLEN, people: fallen });
	for (const [post, title] of PLATES) {
		const people = at(post);
		const choose = { text: "Choose", line: "who comes along", go: () => start("night") };
		if (post === "field" && people.size() === 0) groups.push({ title, people, free: choose });
		else if (people.size() > 0) groups.push({ title, people });
	}
	if (room > 0)
		groups.push({
			title: "Free",
			people: [],
			free: { text: room === 1 ? "Free seat" : `${room} free seats`, go: () => start("hire") },
		});
	else if (following !== undefined)
		groups.push({
			title: "Full",
			people: [],
			free: {
				text: `Room for ${following.slots}`,
				line: priceTag(following.cost),
				go: () => goTo("district", "pool hall"),
			},
		});
	const count = groups.reduce((sum, each) => sum + each.people.size() + (each.free !== undefined ? 1 : 0), 0);
	// Two rows when that is enough, so everybody is in sight without sweeping.
	const wide = area.wide - pad * 2 - 12;
	const across = math.clamp(math.ceil(count / 2), 4, compact ? 6 : 8);
	const rows = rowsOf(groups, across);
	const plate = compact ? heading - 4 : heading;
	const body = area.tall - tap - pad * 2 - (compact ? 6 : 34);
	const least = compact ? 54 : 84;
	// The name stands close over the faces, and what is wrong with somebody right beside their own name.
	const chrome = math.floor(plaqueHeight(plate) * 0.86);
	const size = math.clamp(
		math.floor(body / math.max(2, rows.size())) - chrome - seatHeight(0, compact),
		least,
		compact ? 104 : 168,
	);
	const cell = math.floor(wide / across);
	return (
		<Page
			noBack={true}
			views={familyViews(state).filter((each) => each.id !== "family")}
			onView={(id) => start(id as TabId)}
		>
			<scrollingframe
				key="Everybody"
				Size={UDim2.fromScale(1, 1)}
				BackgroundTransparency={1}
				BorderSizePixel={0}
				ScrollBarThickness={3}
				ScrollBarImageColor3={BRASS}
				ScrollingDirection={Enum.ScrollingDirection.Y}
				AutomaticCanvasSize={Enum.AutomaticSize.Y}
				CanvasSize={UDim2.fromOffset(0, 0)}
			>
				<uilistlayout SortOrder={Enum.SortOrder.LayoutOrder} Padding={new UDim(0, compact ? 0 : 4)} />
				{rows.map((row, index) => {
					const used = row.reduce(
						(sum, each) => sum + each.people.size() + (each.free !== undefined ? 1 : 0),
						0,
					);
					const roomy = math.min(wide / used, cell * 1.5);
					return (
						<frame
							key={`Row${index}`}
							LayoutOrder={index}
							Size={new UDim2(1, 0, 0, chrome + seatHeight(size, compact))}
							BackgroundTransparency={1}
						>
							<uilistlayout
								FillDirection={Enum.FillDirection.Horizontal}
								HorizontalAlignment={Enum.HorizontalAlignment.Center}
								VerticalAlignment={Enum.VerticalAlignment.Center}
								SortOrder={Enum.SortOrder.LayoutOrder}
							/>
							{row.map(({ title, people, free }, place) => {
								const seats = people.size() + (free !== undefined ? 1 : 0);
								return (
									<React.Fragment key={title}>
										{place > 0 && <Divider key="Line" order={place * 2 - 1} tall={0.72} />}
										<frame
											key="Group"
											LayoutOrder={place * 2}
											Size={new UDim2(0, math.floor(roomy * seats) - 1, 1, 0)}
											BackgroundTransparency={1}
										>
											<Plaque
												text={title}
												size={plate}
												fin={seats === 1 ? (compact ? 10 : 20) : undefined}
											/>
											<frame
												key="People"
												Position={UDim2.fromOffset(0, chrome)}
												Size={new UDim2(1, 0, 1, -chrome)}
												BackgroundTransparency={1}
											>
												<uilistlayout
													FillDirection={Enum.FillDirection.Horizontal}
													SortOrder={Enum.SortOrder.LayoutOrder}
												/>
												{people.map((each, order) => {
													const left = reviveSecondsLeft(each, now);
													const asks = hasDecision(state, each);
													const told =
														left !== undefined
															? countdown(left)
															: each.injury > 0
																? plural(each.injury, "job")
																: asks
																	? "a word?"
																	: undefined;
													return (
														<Seat
															key={`Seat${each.id}`}
															order={order}
															width={new UDim(1 / seats, 0)}
															name={
																told !== undefined
																	? `${firstName(each.name)} · ${told}`
																	: firstName(each.name)
															}
															bad={left !== undefined || each.injury > 0}
															look={each.look}
															person={picture(each)}
															grey={left !== undefined}
															picked={each.assignment === "field" && left === undefined}
															mark={isReady(each)}
															size={size}
															onPress={() => goTo("person", each.id)}
														/>
													);
												})}
												{free !== undefined && (
													<FreeSeat
														key="Free"
														order={99}
														width={new UDim(1 / seats, 0)}
														size={size}
														text={free.text}
														onPress={free.go}
													/>
												)}
											</frame>
										</frame>
									</React.Fragment>
								);
							})}
						</frame>
					);
				})}
			</scrollingframe>
		</Page>
	);
}
