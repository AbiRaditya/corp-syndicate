/** The garage: the car's paint, the Boss's suit, and who stands beside the car. Paid for with personal cash. */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD, jacketColor, useSizes, WARNING } from "client/ui/family/theme";
import { Tile } from "client/ui/family/Tile";
import { money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { FOUNDERS } from "shared/family/familyRules";
import { SHOP_OPEN } from "shared/shop/offers";
import { firstName, plural } from "shared/family/familyText";
import {
	buyProblem,
	firstLookProblem,
	itemsOf,
	owns,
	STYLE_KINDS,
	STYLE_PRICES,
	StyleItem,
	StyleKind,
} from "shared/family/style";

const isShopOpen: boolean = SHOP_OPEN;
const TITLES: Record<StyleKind, string> = { paint: "Car paint", suit: "Suit", pose: "Pose beside the car" };

function colorOf({ color }: StyleItem): Color3 | undefined {
	return color !== undefined ? Color3.fromRGB(color[0], color[1], color[2]) : undefined;
}

function useColumns(): number {
	return useSizes().compact ? 3 : 4;
}

interface FriendsProps extends Placed {
	readonly picked: number | undefined;
	readonly onPick: (id: number) => void;
	/** Offered as well when somebody is there. */
	readonly onNobody?: () => void;
}

function Friends({ picked, onPick, onNobody, order }: FriendsProps) {
	const { recruits } = useDesk().view.state;
	const { width } = useSizes();
	const count = useColumns();
	return (
		<Stack order={order} gap={6}>
			<Text text="Beside the car" />
			<Text
				size="small"
				light={true}
				color={FADED}
				text="Everyone on the Strip sees a copy of them. They keep doing whatever they do for the family."
			/>
			<Columns width={width} count={count}>
				{recruits
					.filter((each) => each.fellAt === undefined)
					.map((each) => (
						<Tile
							key={`Friend${each.id}`}
							title={firstName(each.name)}
							note={SPECIALTIES[each.specialty].title}
							color={jacketColor(each.look)}
							picked={picked === each.id}
							onPress={() => onPick(each.id)}
						/>
					))}
				{onNobody !== undefined && picked !== undefined && (
					<Tile key="Nobody" title="Nobody" note="Just the car" onPress={onNobody} />
				)}
			</Columns>
		</Stack>
	);
}

/** One of each for free, before there is anything to buy. */
function FirstLook({ order }: Placed) {
	const { view, send } = useDesk();
	const { width, gap } = useSizes();
	const count = useColumns();
	const [picks, setPicks] = useState<Partial<Record<StyleKind, string>>>({});
	const [friend, setFriend] = useState<number>();
	const { paint, suit, pose } = picks;
	const ready = paint !== undefined && suit !== undefined && pose !== undefined && friend !== undefined;
	const gone = friend !== undefined && view.state.recruits.every((each) => each.id !== friend);
	return (
		<Stack order={order} gap={gap}>
			<Text size="title" text="Your name is getting around" />
			<Text light={true} text="Pick a suit, a paint and a pose. These are free." />
			{STYLE_KINDS.map((kind) => (
				<Stack key={kind} gap={6}>
					<Text text={TITLES[kind]} />
					<Columns width={width} count={count}>
						{itemsOf(kind).map((item) => (
							<Tile
								key={item.id}
								title={item.title}
								note={picks[kind] === item.id ? "Your pick" : "Free"}
								color={colorOf(item)}
								picked={picks[kind] === item.id}
								onPress={() => setPicks({ ...picks, [kind]: item.id })}
							/>
						))}
					</Columns>
				</Stack>
			))}
			<Friends picked={friend} onPick={setFriend} />
			{!ready && <Text size="small" color={WARNING} text="Pick one of each, and who stands beside the car" />}
			<Button
				kind="primary"
				text="Show the Strip"
				disabled={!ready || gone}
				onPress={() => {
					if (paint !== undefined && suit !== undefined && pose !== undefined && friend !== undefined) {
						send({ kind: "first look", picks: { paint, suit, pose }, friend });
					}
				}}
			/>
		</Stack>
	);
}

function Shelf({ kind, order }: { readonly kind: StyleKind } & Placed) {
	const { view, send, ask } = useDesk();
	const { width } = useSizes();
	const count = useColumns();
	const { state } = view;
	const price = money(STYLE_PRICES[kind]);
	const press = (item: StyleItem) => {
		if (owns(state, item.id)) {
			send({ kind: "wear", item: item.id });
			return;
		}
		ask({
			title: `Buy ${item.title}?`,
			lines: [`It costs ${price} of your personal cash. You have ${money(state.wallet)}.`],
			yes: `Buy for ${price}`,
			no: "Not now",
			request: { kind: "buy style", item: item.id },
		});
	};
	return (
		<Stack order={order} gap={6}>
			<Text text={TITLES[kind]} />
			<Columns width={width} count={count}>
				{itemsOf(kind, state).map((item) => {
					const own = owns(state, item.id);
					const on = state.style[kind] === item.id;
					return (
						<Tile
							key={item.id}
							title={item.title}
							note={on ? "On now" : own ? "Yours. Tap to use" : `${price} personal cash`}
							color={colorOf(item)}
							picked={on}
							disabled={!own && buyProblem(state, item.id) !== undefined}
							onPress={() => press(item)}
						/>
					);
				})}
			</Columns>
		</Stack>
	);
}

function Shop({ order }: Placed) {
	const { view, send, goTo } = useDesk();
	const { gap } = useSizes();
	const { state } = view;
	return (
		<Stack order={order} gap={gap}>
			<Card>
				<Text size="title" color={GOLD} text={`Personal cash: ${money(state.wallet)}`} />
				<Text
					size="small"
					light={true}
					text="You earn it on every paid job, and it only buys looks. Raids can't take it, and it can't pay for the family."
				/>
			</Card>
			{state.founders.size() < FOUNDERS && state.freeHires > 0 && (
				<Card gap={6}>
					<Text
						size="small"
						text={`Hire ${plural(state.freeHires, "more founder")} for free, and the four of you get a portrait in History.`}
					/>
					<Button text="See who wants in" onPress={() => goTo("hire")} />
				</Card>
			)}
			<Friends
				picked={state.style.friend}
				onPick={(id) => send({ kind: "feature", id })}
				onNobody={() => send({ kind: "feature" })}
			/>
			{STYLE_KINDS.map((kind) => (
				<Shelf key={kind} kind={kind} />
			))}
		</Stack>
	);
}

export function StyleTab() {
	const { view, goTo } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	return (
		<Scroll>
			<Button key="Back" text="Back to the family" width={compact ? 170 : 220} onPress={() => goTo("family")} />
			{!state.opened && <Text key="Locked" text={firstLookProblem(state) ?? ""} />}
			{state.opened && !state.style.chosen && <FirstLook key="FirstLook" />}
			{state.style.chosen && <Shop key="Shop" />}
			{state.style.chosen && isShopOpen && (
				<Button key="Offers" text="Collections for Robux" onPress={() => goTo("offers")} />
			)}
		</Scroll>
	);
}
