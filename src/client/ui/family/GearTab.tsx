/** Nell's counter and the workwear shop: who it is for, what it costs, and rounds as a separate decision. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk, useKept } from "client/ui/family/desk";
import { ArmsCard, gearAction, GearPicks, GearQuote, riskText } from "client/ui/family/GearParts";
import { Button, Card, Heading, Kicker, Note, Text } from "client/ui/family/kit";
import { Page, View } from "client/ui/family/Page";
import { Row } from "client/ui/family/facts";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { Caliber, roundName } from "shared/combat/weapons";
import { plural } from "shared/family/familyText";
import {
	ACCESSORIES,
	AccessoryId,
	AMMO,
	BOSS,
	BOUGHT_MELEE,
	CALIBERS,
	GARMENTS,
	GarmentId,
	GearId,
	GUN_LIST,
	hasToken,
	kitOf,
	nameOf,
	roundsNotForSale,
	GEAR,
} from "shared/family/gear";
import { reviveWarning } from "shared/family/safety";

type Counter = "shelf" | "rounds" | "armed";
const VIEWS: ReadonlyArray<View & { readonly id: Counter }> = [
	{ id: "shelf", title: "Shelf" },
	{ id: "rounds", title: "Rounds" },
	{ id: "armed", title: "Armed" },
];
const SHELF: ReadonlyArray<GearId> = [...GUN_LIST, ...BOUGHT_MELEE, ...GARMENTS, ...ACCESSORIES];

export function GearTab() {
	const { view, send, goTo } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const [counter, setCounter] = useKept<Counter>("counter", "shelf");
	const [item, pick] = useKept<GearId>("on the counter", "padded");
	const [gun, pickGun] = useKept<Caliber>("rounds for", "pistol");
	const [wanted, setWho] = useKept("wearer", BOSS);
	const who = kitOf(state, wanted) !== undefined ? wanted : BOSS;
	const met = state.metNell === true;
	const page = {
		kicker: met ? "Nell / Family cash only" : "Workwear shop / Family cash only",
		title: compact ? "Counter" : met ? "The Night Window" : "The counter",
		views: VIEWS,
		view: counter,
		onView: (id: string) => setCounter(id as Counter),
	};
	if (counter === "armed") {
		return (
			<Page {...page}>
				<Split shares={[0.5, 0.5]}>
					<Side>
						<ArmsCard side="field" />
					</Side>
					<Side>
						<ArmsCard side="home" />
					</Side>
				</Split>
			</Page>
		);
	}
	if (counter === "rounds") {
		const { title, cost, rounds } = AMMO[gun];
		const closed = roundsNotForSale(state, gun);
		const left = spendable.cash - cost;
		const why = closed ?? (left < 0 ? `You need ${money(-left)} more` : undefined);
		const unit = roundName(gun);
		return (
			<Page
				{...page}
				why={why}
				caution={reviveWarning(state, cost)}
				right={
					<Button
						kind="main"
						sends={true}
						width="text"
						text={`Buy ${plural(rounds, unit)} · ${money(cost)}`}
						disabled={why !== undefined}
						onPress={() => send({ kind: "buy rounds", gun })}
					/>
				}
			>
				<Split shares={[0.5, 0.5]}>
					<Side>
						{CALIBERS.map((each) => (
							<Pick
								key={each}
								title={AMMO[each].title}
								note={
									roundsNotForSale(state, each) ??
									`${state.ammo[each]} in stock · ${money(AMMO[each].cost / AMMO[each].rounds)} a shot`
								}
								noteTone={roundsNotForSale(state, each) !== undefined ? "bad" : "faded"}
								value={money(AMMO[each].cost)}
								valueTone={roundsNotForSale(state, each) !== undefined ? "faded" : "accent"}
								picked={each === gun}
								onPress={() => pickGun(each)}
							/>
						))}
						<Note text="Rounds go into one shared stock. Nobody is armed until you say so." />
					</Side>
					<Side on="panel" gap={7}>
						<Kicker text="A separate decision" />
						<Heading text={title} size="title" />
						<Row label="In stock" value={plural(state.ammo[gun], unit)} />
						<Row label="After you buy" value={plural(state.ammo[gun] + rounds, unit)} tone="good" />
						<Row
							label="Family cash left"
							value={left >= 0 ? money(left) : `${money(-left)} short`}
							tone={left >= 0 ? "text" : "bad"}
						/>
						<Text
							size="small"
							text="Skip it and the cash stays where it is. Fired rounds are never replaced by themselves."
						/>
					</Side>
				</Split>
			</Page>
		);
	}
	const { text, why } = gearAction(state, spendable.cash, who, item);
	const owned = kitOf(state, who)!.owned.includes(item);
	const people = [BOSS, ...state.recruits.filter((each) => each.fellAt === undefined).map((each) => each.id)];
	return (
		<Page
			{...page}
			why={why}
			caution={owned ? undefined : reviveWarning(state, GEAR[item].cost)}
			right={[
				!met && (
					<Button
						key="Nell"
						text={hasToken(state) ? "Rosa's token" : "Who is Nell?"}
						kind={hasToken(state) ? "picked" : "plain"}
						width="text"
						onPress={() => goTo("district", "introduction")}
					/>
				),
				<Button
					key="Buy"
					kind="main"
					sends={true}
					width="text"
					text={text}
					disabled={why !== undefined}
					onPress={() =>
						send(
							owned
								? { kind: "wear gear", who, item: item as GarmentId | AccessoryId }
								: { kind: "buy gear", who, item },
						)
					}
				/>,
			]}
		>
			<Split shares={compact ? [0.5, 0.5] : [0.26, 0.38, 0.36]}>
				{!compact && (
					<Side keep="wearer">
						<Kicker text="Who is it for?" />
						{people.map((each) => (
							<Pick
								key={`Wearer${each}`}
								title={each === BOSS ? "Yourself" : nameOf(state, each)}
								picked={each === who}
								slim={true}
								onPress={() => setWho(each)}
							/>
						))}
						<Note text={riskText(state, who) ?? "What you buy for somebody is theirs for good."} />
					</Side>
				)}
				<Side keep="shelf">
					{compact && (
						<Card gap={5}>
							<Kicker text="Who is it for?" />
							<Choice
								count={3}
								options={people.map((each) => ({
									id: tostring(each),
									title: each === BOSS ? "You" : nameOf(state, each),
								}))}
								picked={[tostring(who)]}
								onPick={(id) => setWho(tonumber(id) ?? BOSS)}
							/>
						</Card>
					)}
					<GearPicks who={who} items={SHELF} picked={item} onPick={pick} />
				</Side>
				<GearQuote who={who} item={item} />
			</Split>
		</Page>
	);
}
