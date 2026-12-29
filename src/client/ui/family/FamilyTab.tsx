/** The wall of portraits, and who is picked on it. */

import { capitals } from "client/ui/letters";
import React from "@rbxts/react";
import { TabId, useDesk, useKept } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { Button, Columns, Heading, Kicker, Line, Note, Outline, Placed, Quote, Round, Tag } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Framed, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { BRASS, EDGE, FADED, FIGURES, HEADING, INK, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { money } from "client/world";
import { perkChoice, SPECIALTIES, TRAITS } from "shared/family/crewTraits";
import { capacity, LAST_SEATS, priceTag, rankOf, REVIVE_COST, SEATS } from "shared/family/familyRules";
import { conditionOf, countdown, openSeats, plural, reviveSecondsLeft } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { hasDecision } from "shared/family/home/talk";
import { rankAt, RANKS } from "shared/family/people/practice";
import { storyOf } from "shared/family/people/stories";

function seatName(seat: number): string {
	return seat < 9 ? `Seat 0${seat + 1}` : `Seat ${seat + 1}`;
}

/** Short enough on a phone that two rows fit and the third peeks out. */
function seatHeight(compact: boolean, narrow: boolean): number {
	return compact ? (narrow ? 112 : 126) : 196;
}

function EmptySeat({ seat, onPress, order }: { readonly seat: number; readonly onPress: () => void } & Placed) {
	const { compact, narrow, heading, figure } = useSizes();
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, seatHeight(compact, narrow))}
			BackgroundColor3={INK}
			BackgroundTransparency={0.3}
			BorderSizePixel={0}
			Text=""
			Event={{ Activated: onPress }}
		>
			<Round />
			<Outline color={EDGE} />
			<textlabel
				key="Seat"
				AnchorPoint={new Vector2(0.5, 1)}
				Position={UDim2.fromScale(0.5, 0.46)}
				Size={new UDim2(1, 0, 0, figure)}
				BackgroundTransparency={1}
				FontFace={FIGURES}
				Text={capitals(seatName(seat))}
				TextColor3={FADED}
				TextSize={figure}
			/>
			<textlabel
				key="Recruit"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={UDim2.fromScale(0.5, 0.5)}
				Size={new UDim2(1, 0, 0, heading)}
				BackgroundTransparency={1}
				FontFace={HEADING}
				Text="RECRUIT"
				TextColor3={BRASS}
				TextSize={heading}
			/>
		</textbutton>
	);
}

export function isReady(recruit: Recruit): boolean {
	return recruit.fellAt === undefined && (recruit.points > 0 || perkChoice(recruit) !== undefined);
}

function readyText(recruit: Recruit): string {
	const parts = new Array<string>();
	if (recruit.points > 0) parts.push(plural(recruit.points, "point"));
	if (perkChoice(recruit) !== undefined) parts.push("a perk");
	return parts.size() > 0 ? parts.join(" and ") : "None waiting";
}

function Detail({ recruit, seat, now }: { readonly recruit: Recruit; readonly seat: number; readonly now: number }) {
	const { compact } = useSizes();
	const left = reviveSecondsLeft(recruit, now);
	const well = left === undefined && recruit.injury === 0;
	const ready = isReady(recruit);
	return (
		<Side on="panel" gap={compact ? 5 : 9}>
			<Line key="Seat" center={true}>
				<Tag
					text={left !== undefined ? "Fallen" : well ? "Ready" : `Misses ${recruit.injury}`}
					tone={well ? "good" : "bad"}
				/>
				{!compact && <Tag text={seatName(seat)} tone="faded" />}
			</Line>
			<Kicker text={`${SPECIALTIES[recruit.specialty].title} / ${rankOf(recruit.level)}`} />
			<Heading text={recruit.name} size="title" />
			{!compact && <Quote text={storyOf(recruit.story).voice} size="small" />}
			{left !== undefined && <Row label="Time to bring them back" value={countdown(left)} tone="bad" />}
			<Row label="Assignment" value={conditionOf(recruit)} />
			<Row label="Trait" value={TRAITS[recruit.trait].title} />
			<Row label="Melee" value={RANKS[rankAt(recruit.melee)].title} />
			<Row label="Promotion" value={readyText(recruit)} tone={ready ? "accent" : "faded"} />
		</Side>
	);
}

export function FamilyTab() {
	const { view, goTo, start } = useDesk();
	const { compact, narrow } = useSizes();
	const { state } = view;
	const { recruits } = state;
	const now = useNow(recruits.some((each) => each.fellAt !== undefined));
	const [picked, pick] = useKept("seat on the wall", recruits[0]?.id ?? 0);
	const chosen = recruits.find((each) => each.id === picked) ?? recruits[0];
	const empty = new Array<number>();
	for (let seat = 0; seat < openSeats(state); seat++) empty.push(recruits.size() + seat);
	const following = state.seatsBought < LAST_SEATS ? SEATS[state.seatsBought + 1] : undefined;
	const expand = following && `Next: ${following.slots} seats for ${priceTag(following.cost)}`;
	const lineOf = (each: Recruit) => {
		const left = reviveSecondsLeft(each, now);
		if (left !== undefined) return countdown(left);
		return hasDecision(state, each) ? "Wants a word" : conditionOf(each);
	};
	return (
		<Page
			kicker={`Pool hall / ${recruits.size()} of ${capacity(state)} seats`}
			title="Family wall"
			views={familyViews(state)}
			view="family"
			onView={(id) => start(id as TabId)}
			left={
				!compact &&
				expand !== undefined && (
					<Button text="Add seats" width="text" onPress={() => goTo("district", "pool hall")} />
				)
			}
			note={compact ? undefined : expand}
			right={
				chosen !== undefined && [
					<Button key="Record" text="Record" width="text" onPress={() => goTo("person", chosen.id)} />,
					chosen.fellAt !== undefined ? (
						<Button
							key="Main"
							kind="main"
							text={`Revive · ${money(REVIVE_COST)}`}
							width="text"
							onPress={() => goTo("person", chosen.id)}
						/>
					) : isReady(chosen) ? (
						<Button
							key="Main"
							kind="main"
							text="Promote"
							width="text"
							onPress={() => goTo("person", `${chosen.id} promote`)}
						/>
					) : (
						<Button
							key="Main"
							kind="main"
							text="Change post"
							width="text"
							onPress={() => goTo("person", `${chosen.id} post`)}
						/>
					),
				]
			}
		>
			<Split shares={compact ? [0.58, 0.42] : [0.64, 0.36]}>
				<Side keep="family wall">
					<Columns count={3}>
						{recruits.map((each) => {
							const hurt = each.fellAt !== undefined || each.injury > 0;
							return (
								<Framed
									key={`Recruit${each.id}`}
									name={each.name}
									look={each.look}
									person={picture(each)}
									level={each.level}
									line={lineOf(each)}
									alarm={hurt}
									good={!hurt && hasDecision(state, each)}
									grey={each.fellAt !== undefined}
									picked={each === chosen}
									badge={isReady(each) ? "Ready" : undefined}
									height={seatHeight(compact, narrow)}
									onPress={() => (each === chosen ? goTo("person", each.id) : pick(each.id))}
								/>
							);
						})}
						{empty.map((seat) => (
							<EmptySeat key={`Seat${seat}`} seat={seat} onPress={() => start("hire")} />
						))}
					</Columns>
				</Side>
				{chosen !== undefined ? (
					<Detail recruit={chosen} seat={recruits.indexOf(chosen)} now={now} />
				) : (
					<Side on="panel">
						<Note text="Nobody is here yet" />
					</Side>
				)}
			</Split>
		</Page>
	);
}
