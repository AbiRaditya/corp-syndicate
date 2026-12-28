/** What one person wears, owns and could buy, and who carries the family's one gun. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Placed, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD, LIGHT, RAISED, useSizes, WARNING } from "client/ui/family/theme";
import { money } from "client/world";
import { GunId, GUNS } from "shared/combat/weapons";
import { assignedTo } from "shared/family/familyRules";
import { firstName, plural } from "shared/family/familyText";
import {
	ACCESSORIES,
	AccessoryId,
	AMMO,
	Arms,
	atRisk,
	BOSS,
	GARMENTS,
	GarmentId,
	GEAR,
	GearId,
	GUN_LIST,
	kitOf,
	nameOf,
	notForSale,
	POLICIES,
	roundPrice,
	Side,
	totalRisk,
} from "shared/family/gear";
import { Recruit } from "shared/family/familyTypes";

const COUNTER: ReadonlyArray<GearId> = [...GARMENTS, ...ACCESSORIES, ...GUN_LIST];

function Item({ who, item, order }: { readonly who: number; readonly item: GearId } & Placed) {
	const { view, send, ask } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const kit = kitOf(state, who)!;
	const { title, text, cost, kind } = GEAR[item];
	const owned = kit.owned.includes(item);
	const on = kit.garment === item || kit.accessory === item;
	const closed = owned ? undefined : notForSale(state, item);
	const short = !owned && spendable.cash < cost;
	const name = who === BOSS ? "you" : nameOf(state, who);
	const theirs = who === BOSS ? "yours" : `${name}'s`;
	let button: React.Element | false = false;
	if (owned && kind !== "gun") {
		button = (
			<Button
				kind={on ? "gold" : "plain"}
				text={on ? "Take it off" : "Put it on"}
				onPress={() => send({ kind: "wear gear", who, item: item as GarmentId | AccessoryId })}
			/>
		);
	} else if (!owned && closed === undefined) {
		button = (
			<Button
				kind="primary"
				text={money(cost)}
				disabled={short}
				onPress={() =>
					ask({
						title: `${title} for ${name}?`,
						lines: [
							text,
							`It costs ${money(cost)} and is ${theirs} for good. Nobody else can use it.`,
							...(kind === "gun" ? ["It comes unloaded. Rounds are bought separately."] : []),
							...(who === BOSS
								? []
								: [`If ${name} is ever lost for good or retires, it goes with them.`]),
						],
						yes: `Buy for ${money(cost)}`,
						no: "Not now",
						request: { kind: "buy gear", who, item },
					})
				}
			/>
		);
	}
	return (
		<Card order={order} color={RAISED} gap={3}>
			<Beside after={true} sideWidth={compact ? 92 : 130} side={button !== false ? button : <Text text="" />}>
				<Text
					size="small"
					color={on ? GOLD : LIGHT}
					text={`${title}${on ? " · on" : owned ? (kind === "gun" ? " · owned" : " · in the locker") : ""}`}
				/>
				<Text size="small" light={true} color={FADED} text={closed ?? text} />
			</Beside>
		</Card>
	);
}

/** Someone's locker, and everything they could still get. */
export function KitCard({ who, order }: { readonly who: number } & Placed) {
	const { view } = useDesk();
	if (kitOf(view.state, who) === undefined) return <frame LayoutOrder={order} Size={UDim2.fromOffset(0, 0)} />;
	return (
		<Stack order={order} gap={6}>
			<Card gap={4}>
				<Text text={who === BOSS ? "Your own gear" : "Gear"} />
				<Text
					size="small"
					color={FADED}
					text="One garment and one accessory at a time. Armor is whole again for every operation."
				/>
			</Card>
			{COUNTER.map((item) => (
				<Item key={item} who={who} item={item} />
			))}
		</Stack>
	);
}

/** Everything family cash has put into someone, and what losing them would cost. */
export function RiskCard({ recruit, order }: { readonly recruit: Recruit } & Placed) {
	const items = atRisk(recruit);
	if (items.size() === 0) return <frame LayoutOrder={order} Size={UDim2.fromOffset(0, 0)} />;
	const name = firstName(recruit.name);
	return (
		<Card order={order} gap={3}>
			<Text text={`${money(totalRisk(recruit))} at risk with ${name}`} />
			{items.map((each, index) => (
				<Text key={`Risk${index}`} size="small" light={true} text={`${each.text}  ${money(each.cost)}`} />
			))}
			<Text size="small" color={FADED} text="Lost only if they are gone for good. An injury costs none of it." />
		</Card>
	);
}

/** The shared stock, by the box. */
export function AmmoCard({ order }: Placed) {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	return (
		<Card order={order} gap={6}>
			<Text text="Ammunition" />
			{GUN_LIST.map((gun) => {
				const closed = notForSale(state, gun);
				const { title, cost } = AMMO[gun];
				const unit = gun === "pistol" ? "round" : "shell";
				return (
					<Beside
						key={gun}
						after={true}
						sideWidth={compact ? 92 : 130}
						side={
							<Button
								text={money(cost)}
								disabled={closed !== undefined || spendable.cash < cost}
								onPress={() => send({ kind: "buy rounds", gun })}
							/>
						}
					>
						<Text size="small" text={`${plural(state.ammo[gun], `${gun} ${unit}`)} in stock`} />
						<Text
							size="small"
							light={true}
							color={FADED}
							text={closed ?? `${title} for ${money(cost)}. Every shot costs ${money(roundPrice(gun))}.`}
						/>
					</Beside>
				);
			})}
		</Card>
	);
}

const SIDES: Record<Side, { readonly title: string; readonly text: string }> = {
	field: {
		title: "Armed in the field",
		text: "On jobs that allow it, takeovers and raids. Rounds that aren't fired come back.",
	},
	home: {
		title: "Armed at home",
		text: "Rounds are set aside for this and stay out of the stock until you change it.",
	},
};

/** One person, one gun, and a hard limit on what they may spend. */
export function ArmsCard({ side, width, order }: { readonly side: Side; readonly width: number } & Placed) {
	const { view, send } = useDesk();
	const { pad } = useSizes();
	const { state } = view;
	const arms = side === "field" ? state.fieldArms : state.homeArms;
	const inner = width - pad * 2;
	const people = [BOSS, ...assignedTo(state, side === "field" ? "field" : "guard").map((each) => each.id)];
	const pairsOf = new Array<{ who: number; gun: GunId }>();
	for (const who of people) {
		for (const gun of GUN_LIST) if (kitOf(state, who)?.owned.includes(gun)) pairsOf.push({ who, gun });
	}
	const { title, text } = SIDES[side];
	const change = (to: Arms | undefined) => send({ kind: "arm", side, arms: to });
	const idOf = (who: number, gun: GunId) => `${who} ${gun}`;
	const limit = arms !== undefined ? GUNS[arms.gun].carried : 0;
	const steps = new Array<number>();
	if (arms !== undefined) {
		const step = GUNS[arms.gun].magazine;
		for (let rounds = 0; rounds <= limit; rounds += step) steps.push(rounds);
	}
	const spare = arms !== undefined ? state.ammo[arms.gun] + (side === "home" ? arms.rounds : 0) : 0;
	return (
		<Card order={order} gap={6}>
			<Text text={title} />
			<Text size="small" light={true} color={FADED} text={text} />
			{pairsOf.size() === 0 ? (
				<Text
					size="small"
					color={FADED}
					text="Nobody here owns a gun. Everyone fights hand to hand, and that is enough."
				/>
			) : (
				<Stack gap={6}>
					<Choice
						width={inner}
						count={2}
						options={[
							{ id: "nobody", title: "Nobody" },
							...pairsOf.map(({ who, gun }) => ({
								id: idOf(who, gun),
								title: `${nameOf(state, who)} · ${gun}`,
							})),
						]}
						picked={[arms !== undefined ? idOf(arms.who, arms.gun) : "nobody"]}
						onPick={(id) => {
							const choice = pairsOf.find(({ who, gun }) => idOf(who, gun) === id);
							if (choice === undefined) change(undefined);
							else
								change({
									...choice,
									rounds: GUNS[choice.gun].magazine,
									policy: arms?.policy ?? "melee",
								});
						}}
					/>
					{arms !== undefined && (
						<Stack gap={6}>
							<Text size="small" text={`May fire at most · ${spare} available`} />
							<Choice
								width={inner}
								count={3}
								options={steps.map((rounds) => ({
									id: tostring(rounds),
									title:
										rounds === 0
											? "None"
											: plural(rounds, arms.gun === "pistol" ? "round" : "shell"),
								}))}
								picked={[tostring(arms.rounds)]}
								onPick={(id) => change({ ...arms, rounds: tonumber(id) ?? 0 })}
							/>
							{arms.who !== BOSS && (
								<Choice
									width={inner}
									count={3}
									options={(["melee", "return", "will"] as const).map((id) => ({
										id,
										title: POLICIES[id].title,
									}))}
									picked={[arms.policy]}
									onPick={(policy) => change({ ...arms, policy })}
								/>
							)}
							{arms.who !== BOSS && (
								<Text size="small" light={true} color={FADED} text={`${POLICIES[arms.policy].text}.`} />
							)}
							{arms.who === BOSS && side === "home" && (
								<Text
									size="small"
									light={true}
									color={FADED}
									text="Only if you come to defend. If you stay away, the gun does too."
								/>
							)}
							{(arms.rounds === 0 || spare === 0) && (
								<Text size="small" color={WARNING} text="No rounds, so the gun stays holstered" />
							)}
						</Stack>
					)}
				</Stack>
			)}
		</Card>
	);
}

/** Two columns wide enough for anything here. */
export function halfOf(width: number, gap: number): number {
	return math.floor((width - gap) / 2);
}
