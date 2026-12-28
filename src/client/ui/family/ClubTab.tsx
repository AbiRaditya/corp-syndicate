/** Friends: the alliance, the weekend Motor Show, rivals and what visitors said. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD, LIGHT, useSizes } from "client/ui/family/theme";
import { Tile } from "client/ui/family/Tile";
import { localDate } from "client/ui/family/time";
import { plural } from "shared/family/familyText";
import { ALLIANCE_NAMES, MOST_MEMBERS, PHOTO_JOBS } from "shared/family/community/alliance";
import { COMPLIMENTS, NEIGHBORS, recordLine } from "shared/family/community/ties";
import { ShowView } from "shared/family/community/view";
import { weekStarts } from "shared/family/community/weeks";
import { styleItem } from "shared/family/style";

function Alliance({ order }: Placed) {
	const { view, ask } = useDesk();
	const { width } = useSizes();
	const alliance = view.community?.alliance;
	if (alliance === undefined) {
		return (
			<Card order={order} gap={6}>
				<Text text="The Five Families" />
				<Text
					size="small"
					light={true}
					text="Up to five families who do jobs together. Nobody in it can raid another. It costs nothing, and you can leave whenever you like."
				/>
				<Text
					size="small"
					color={FADED}
					text="Pick a name to found one, or wait for another Boss to invite you:"
				/>
				<Columns width={width / 2 - 24} count={2} gap={6}>
					{ALLIANCE_NAMES.map((name, index) => (
						<Button
							key={name}
							kind="outline"
							text={name}
							onPress={() =>
								ask({
									title: `Found ${name}?`,
									lines: ["You can invite up to four other Bosses from their cars on the Strip."],
									yes: "Found it",
									no: "Not now",
									request: { kind: "found alliance", name: index },
								})
							}
						/>
					))}
				</Columns>
			</Card>
		);
	}
	const { name, members, clears, photo } = alliance;
	return (
		<Card order={order} gap={6} edge={GOLD}>
			<Text size="title" text={name} />
			<Text size="small" color={FADED} text={`${members.size()} of ${MOST_MEMBERS} seats taken`} />
			{members.map((each) => (
				<Text
					key={`Member${each.id}`}
					size="small"
					text={each.leads ? `${each.name}, who leads it` : each.name}
				/>
			))}
			<Text
				size="small"
				color={photo ? GOLD : LIGHT}
				text={
					photo
						? "This week's photo is on the wall"
						: `Jobs together this week: ${math.min(clears, PHOTO_JOBS)} of ${PHOTO_JOBS}. Three make a photo for everyone who joined in`
				}
			/>
			<Button
				kind="outline"
				text="Leave the alliance"
				onPress={() =>
					ask({
						title: `Leave ${name}?`,
						lines: ["Your photos stay on the wall. You can't raid each other for one more day."],
						yes: "Leave",
						no: "Stay",
						request: { kind: "leave alliance" },
					})
				}
			/>
		</Card>
	);
}

function carText(paint: string | undefined, pose: string | undefined): string {
	const color = styleItem(paint)?.title ?? "Primer grey";
	const stance = styleItem(pose)?.title;
	return stance !== undefined ? `${color}, ${stance.lower()}` : color;
}

function phaseText({ phase, entered, entries, ballotsLeft }: ShowView): string {
	if (phase === "entries") return entered ? "Your car is in. Voting is on Sunday" : "Entries are open all Saturday";
	if (phase === "votes")
		return `${plural(entries, "car")} in the show. You have ${plural(ballotsLeft, "ballot")} left`;
	return "Bring your car on Saturday, vote on Sunday. All times are UTC";
}

function MotorShow({ order }: Placed) {
	const { view, send } = useDesk();
	const { width } = useSizes();
	const show = view.community?.show;
	if (show === undefined) return undefined;
	const { phase, entered, ballot, ballotsLeft, winner, finalists } = show;
	return (
		<Card order={order} gap={6}>
			<Text text="Weekend Motor Show" />
			<Text size="small" light={true} text={phaseText(show)} />
			{winner !== undefined && <Text size="small" color={GOLD} text={`On the turntable this week: ${winner}`} />}
			{winner === undefined && finalists.size() > 0 && (
				<Text
					size="small"
					color={FADED}
					text={`Too close to call last week. Finalists: ${finalists.join(", ")}`}
				/>
			)}
			{phase === "entries" && !entered && (
				<Button kind="gold" text="Enter your car, as it is now" onPress={() => send({ kind: "enter show" })} />
			)}
			{phase === "votes" && ballot === undefined && ballotsLeft > 0 && (
				<Button kind="gold" text="Show me three cars" onPress={() => send({ kind: "ballot" })} />
			)}
			{ballot !== undefined && (
				<Text size="small" color={FADED} text="Which one is the best? Nobody sees whose they are" />
			)}
			{ballot !== undefined && (
				<Columns width={width / 2 - 24} count={3} gap={6}>
					{ballot.map((car, index) => {
						const color = styleItem(car.paint)?.color;
						return (
							<Tile
								key={`Car${car.id}`}
								title={`Car ${index + 1}`}
								note={carText(car.paint, car.pose)}
								color={color && Color3.fromRGB(color[0], color[1], color[2])}
								onPress={() => send({ kind: "vote", choice: car.id })}
							/>
						);
					})}
				</Columns>
			)}
			{view.state.social.plaques.map(({ week, won }) => (
				<Text
					key={`Plaque${week}`}
					size="small"
					color={won ? GOLD : FADED}
					text={`${won ? "Best in show" : "Dashboard plaque"}, week of ${localDate(weekStarts(week))}`}
				/>
			))}
		</Card>
	);
}

function Rivals({ order }: Placed) {
	const { rivalries, partners, neighborAt } = useDesk().view.state.social;
	const lines = new Array<string>();
	for (const [, rivalry] of pairs(rivalries)) lines.push(`${rivalry.name}: ${recordLine(rivalry).lower()}`);
	return (
		<Card order={order} gap={4}>
			<Text text="Rivals and partners" />
			{lines.size() === 0 && (
				<Text size="small" color={FADED} text="No rivals yet. Ask another Boss from their car on the Strip" />
			)}
			{lines.map((line, index) => (
				<Text key={`Rival${index}`} size="small" light={true} text={line} />
			))}
			<Text
				size="small"
				color={neighborAt !== undefined ? GOLD : FADED}
				text={
					neighborAt !== undefined
						? `Good Neighbor since ${localDate(neighborAt)}`
						: `Joint jobs with ${partners.size()} of ${NEIGHBORS} different Bosses for the Good Neighbor plate`
				}
			/>
		</Card>
	);
}

function GuestBook({ order }: Placed) {
	const { compliments } = useDesk().view.state.social;
	return (
		<Card order={order} gap={4}>
			<Text text="Guest book" />
			{compliments.size() === 0 && <Text size="small" color={FADED} text="Nobody has left a card yet" />}
			{compliments
				.map((_, index) => compliments[compliments.size() - 1 - index])
				.filter((_, index) => index < 8)
				.map(({ which, from, at }, index) => (
					<Text
						key={`Card${index}`}
						size="small"
						light={true}
						text={`“${COMPLIMENTS[which]}” ${from}, ${localDate(at)}`}
					/>
				))}
		</Card>
	);
}

export function ClubTab() {
	const { goTo } = useDesk();
	const { width, gap, compact } = useSizes();
	return (
		<Scroll>
			<Button key="Back" text="Back to the family" width={compact ? 170 : 220} onPress={() => goTo("family")} />
			<Columns width={width} count={2}>
				<Stack gap={gap}>
					<Alliance />
					<Rivals />
				</Stack>
				<Stack gap={gap}>
					<MotorShow />
					<GuestBook />
				</Stack>
			</Columns>
		</Scroll>
	);
}
