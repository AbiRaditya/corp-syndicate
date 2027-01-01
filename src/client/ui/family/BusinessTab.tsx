/** The manager's ledger: who runs what, what it earns, and what another investment would bring. */

import React from "@rbxts/react";
import { TabId, useDesk, useKept } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { Beside, Button, Heading, Kicker, Line, Note, Rule, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { NowAndThen, Row } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { assignedTo, invest, INVESTMENTS, isHealthy, rateOf } from "shared/family/familyRules";
import { firstName, investedCash, jobsToRepay, plural, whyNot } from "shared/family/familyText";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { previewMove } from "shared/family/moves";
import { reviveWarning } from "shared/family/safety";

type Shop = "pool hall" | "garage";
const SHOPS: ReadonlyArray<{ readonly id: Shop; readonly title: string }> = [
	{ id: "pool hall", title: "Pool hall" },
	{ id: "garage", title: "Garage" },
];

/** Somebody has to be behind the till first. Whoever earns the most comes first. */
function applicantsFor(state: FamilyState, shop: Shop): Array<Recruit> {
	return state.recruits
		.filter((each) => isHealthy(each) && each.assignment !== shop)
		.sort((a, b) => rateOf(a) > rateOf(b));
}

function Investments({ manager, choice }: { readonly manager: Recruit; readonly choice: React.Element | false }) {
	const { compact } = useSizes();
	const size = compact ? 48 : 76;
	return (
		<Side keep="ledger">
			{choice}
			<Beside
				sideWidth={size}
				side={<Face name={manager.name} look={manager.look} person={picture(manager)} size={size} />}
			>
				<Kicker
					text={`Level ${manager.level} / ${SPECIALTIES[manager.specialty].title} / ${manager.scores.charisma} charisma`}
				/>
				<Heading text={manager.name} size={compact ? "heading" : "title"} />
			</Beside>
			{INVESTMENTS.map(({ title, cost, adds }, tier) => {
				const owned = tier < manager.invested;
				const following = tier === manager.invested;
				return (
					<Pick
						key={title}
						title={title}
						note={`${money(adds)} more every 2 minutes${owned || following ? "" : " · one step at a time"}`}
						value={owned ? "Owned" : money(cost)}
						valueTone={owned ? "good" : following ? "accent" : "faded"}
						picked={following}
						slim={compact}
						onPress={() => {}}
					/>
				);
			})}
			<Note text="Only paid contracts that succeed earn anything. Waiting earns nothing." />
		</Side>
	);
}

function Quote({ manager }: { readonly manager: Recruit }) {
	const { view } = useDesk();
	const tier = INVESTMENTS[manager.invested];
	const rate = rateOf(manager);
	const name = firstName(manager.name);
	const { cash } = view.spendable;
	return (
		<Side on="paper" gap={7}>
			<Kicker text={tier !== undefined ? "Investment preview" : "All set"} />
			<Heading text={tier !== undefined ? tier.title : "Nothing left to improve"} size="title" />
			{tier !== undefined ? (
				<NowAndThen now={["Now / 2 min", money(rate)]} after={["After / 2 min", money(rate + tier.adds)]} />
			) : (
				<Row label="Earns every 2 minutes" value={money(rate)} tone="good" />
			)}
			{tier !== undefined && (
				<Row label="Pays for itself after" value={plural(jobsToRepay(manager.invested), "two-minute job")} />
			)}
			{tier !== undefined && (
				<Row
					label="Family cash left"
					value={cash >= tier.cost ? money(cash - tier.cost) : `${money(tier.cost - cash)} short`}
					tone={cash >= tier.cost ? "text" : "bad"}
				/>
			)}
			<Row label="Invested so far" value={money(investedCash(manager))} />
			<Row label="Earned for the family" value={money(manager.earned)} />
			<Text size="small" tone="bad" text={`If ${name} is lost for good, the investments go too.`} />
		</Side>
	);
}

export function BusinessTab() {
	const { view, send, start, goTo } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const [shop, setShop] = useKept<Shop>("business", "pool hall");
	const [choosing, setChoosing] = useKept("changing manager", false);
	const [picked, pick] = useKept("next manager", 0);
	const [manager] = assignedTo(state, shop);
	const closed = shop === "garage" && state.built.garage !== true;
	const hiring = !closed && (manager === undefined || choosing);
	const people = applicantsFor(state, shop);
	const runner = people.find((each) => each.id === picked) ?? people[0];
	const move = runner !== undefined ? previewMove(state, runner, shop) : undefined;
	const tier = manager !== undefined ? INVESTMENTS[manager.invested] : undefined;
	const why =
		manager !== undefined && !hiring && tier !== undefined
			? whyNot(state, spendable, (copy, pay) => invest(copy, manager.id, pay))
			: undefined;
	const shops = SHOPS.map(({ id, title }) => (
		<Button
			key={title}
			text={title}
			kind={shop === id ? "picked" : "plain"}
			width="text"
			onPress={() => {
				setShop(id);
				setChoosing(false);
			}}
		/>
	));
	// In the page itself: down between the other pages there is no room for them.
	const change = manager !== undefined && (
		<Button
			key="Change"
			text={choosing ? "Keep them" : compact ? "Change" : "Change manager"}
			width="text"
			onPress={() => setChoosing(!choosing)}
		/>
	);
	const choice = !compact && <Line key="Shops">{[...shops, change]}</Line>;
	return (
		<Page
			kicker={`Businesses / ${shop}`}
			title={compact ? "Ledger" : "Manager ledger"}
			views={familyViews(state)}
			view="business"
			onView={(id) => start(id as TabId)}
			why={why}
			caution={
				manager !== undefined && !hiring && tier !== undefined ? reviveWarning(state, tier.cost) : undefined
			}
			right={[
				compact && (
					<Button
						key="Other"
						text={shop === "garage" ? "Pool hall" : "Garage"}
						width="text"
						onPress={() => {
							setShop(shop === "garage" ? "pool hall" : "garage");
							setChoosing(false);
						}}
					/>
				),
				compact && change,
				hiring && runner !== undefined && (
					<Button
						key="Assign"
						kind="main"
						sends={true}
						width="text"
						text={`Put ${firstName(runner.name)} in charge`}
						disabled={move?.blocked !== undefined}
						onPress={() => {
							send({ kind: "assign", id: runner.id, to: shop });
							setChoosing(false);
						}}
					/>
				),
				manager !== undefined && !hiring && tier !== undefined && (
					<Button
						key="Invest"
						kind="main"
						sends={true}
						width="text"
						text={`Invest ${money(tier.cost)}`}
						disabled={why !== undefined}
						onPress={() => send({ kind: "invest", id: manager.id })}
					/>
				),
				closed && (
					<Button
						key="Build"
						kind="main"
						text="See the project"
						width="text"
						onPress={() => goTo("district", "garage")}
					/>
				),
			]}
		>
			{closed ? (
				<Side key="Closed" on="paper">
					{choice}
					<Kicker text="Garage / Closed" />
					<Heading text="The shutter is still down" size="title" />
					<Text text="Finish the garage door in the district, and a second manager can earn on every job." />
				</Side>
			) : hiring ? (
				<Split key="Hiring" shares={[0.52, 0.48]}>
					<Side keep="managers">
						{choice}
						{people.map((each) => (
							<Pick
								key={`Person${each.id}`}
								title={each.name}
								note={previewMove(state, each, shop).givesUp ?? "In reserve now"}
								value={money(rateOf(each))}
								picked={each === runner}
								slim={true}
								onPress={() => pick(each.id)}
							/>
						))}
						{people.size() === 0 && <Note text="Nobody healthy is free. Recovering people can't work." />}
					</Side>
					<Side on="paper">
						<Kicker text={`${shop} / Every 2 minutes of paid work`} />
						<Heading text={runner !== undefined ? runner.name : "Nobody yet"} size="title" />
						<NowAndThen
							now={["Now", money(manager !== undefined ? rateOf(manager) : 0)]}
							after={["After", money(runner !== undefined ? rateOf(runner) : 0)]}
							worse={manager !== undefined && runner !== undefined && rateOf(runner) < rateOf(manager)}
						/>
						{move !== undefined && <Text size="small" text={`${move.gains}.`} />}
						{move?.givesUp !== undefined && <Text size="small" tone="bad" text={`${move.givesUp}.`} />}
						{move?.replaces !== undefined && <Text size="small" text={`${move.replaces}.`} />}
						<Rule />
						<Note text="Charisma and every level bring in more. A manager also moves up a level every third paid job." />
					</Side>
				</Split>
			) : (
				<Split key="Ledger" shares={[0.54, 0.46]}>
					<Investments manager={manager} choice={choice} />
					<Quote manager={manager} />
				</Split>
			)}
		</Page>
	);
}
