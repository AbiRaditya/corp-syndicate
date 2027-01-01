/** The garage on the Strip: the car's paint, the Boss's suit, and who stands beside the car. Paid for with personal cash. */

import React, { useState } from "@rbxts/react";
import { TabId, useDesk, useKept } from "client/ui/family/desk";
import { Button, Card, Heading, Kicker, Note, Rule, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/facts";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { stripViews } from "client/ui/family/StripTab";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { firstName } from "shared/family/familyText";
import { FamilyState } from "shared/family/familyTypes";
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

type Shelf = StyleKind | "friend";
const TITLES: Record<Shelf, string> = {
	paint: "Car paint",
	suit: "Your suit",
	pose: "The pose",
	friend: "Beside the car",
};
const SHELVES: ReadonlyArray<Shelf> = [...STYLE_KINDS, "friend"];
const NOBODY = 0;

function Patch({ item }: { readonly item: StyleItem }) {
	const { compact } = useSizes();
	const size = compact ? 30 : 42;
	const color = item.color !== undefined ? Color3.fromRGB(...item.color) : Color3.fromRGB(90, 82, 74);
	return (
		<frame Size={UDim2.fromOffset(size, size)} BackgroundColor3={color} BorderSizePixel={0}>
			<uicorner CornerRadius={new UDim(0, 4)} />
			<uigradient Rotation={60} Color={new ColorSequence(new Color3(1, 1, 1), Color3.fromRGB(150, 150, 150))} />
		</frame>
	);
}

function wornTitle(state: FamilyState, shelf: Shelf): string {
	if (shelf === "friend") {
		const friend = state.recruits.find((each) => each.id === state.style.friend);
		return friend !== undefined ? firstName(friend.name) : "Nobody";
	}
	return itemsOf(shelf, state).find((each) => each.id === state.style[shelf])?.title ?? "Nothing yet";
}

export function StyleTab() {
	const { view, send, start } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const first = state.opened && !state.style.chosen;
	const [shelf, setShelf] = useKept<Shelf>("shelf", "paint");
	const [picks, setPicks] = useState<Partial<Record<StyleKind, string>>>({});
	const [looked, look] = useState("");
	const [friend, setFriend] = useState<number>();
	const people = state.recruits.filter((each) => each.fellAt === undefined);
	const items = shelf !== "friend" ? (first ? itemsOf(shelf) : itemsOf(shelf, state)) : [];
	const worn = shelf !== "friend" ? (first ? picks[shelf] : state.style[shelf]) : undefined;
	const item = items.find((each) => each.id === looked) ?? items.find((each) => each.id === worn) ?? items[0];
	const views = { views: stripViews(state), view: "style", onView: (id: string) => start(id as TabId) };

	if (!state.opened) {
		return (
			<Page {...views} kicker="The Strip / Car and suit" title="Car and suit" why={firstLookProblem(state)}>
				<Side>
					<Card shade="panel">
						<Heading text="Nobody knows your name yet" />
						<Note text="Finish your first Payroll Run. A suit, a paint and a pose are waiting for you, for free." />
					</Card>
				</Side>
			</Page>
		);
	}

	const { paint, suit, pose } = picks;
	const missing = SHELVES.filter((each) => (each === "friend" ? friend === undefined : picks[each] === undefined));
	const list = (
		<Side key={`List${shelf}`} keep={`shelf ${shelf}`} gap={compact ? 6 : 9}>
			{SHELVES.map((each) => (
				<Pick
					key={each}
					title={TITLES[each]}
					note={
						first
							? each === "friend"
								? friend !== undefined
									? "Picked"
									: "Pick somebody"
								: picks[each] !== undefined
									? itemsOf(each).find((one) => one.id === picks[each])?.title
									: "Free. Pick one"
							: wornTitle(state, each)
					}
					picked={each === shelf}
					slim={true}
					onPress={() => {
						setShelf(each);
						look("");
					}}
				/>
			))}
		</Side>
	);
	const shown =
		shelf === "friend" ? (
			<Side key="Friends" keep="friends" gap={compact ? 6 : 9}>
				{!first && (
					<Pick
						title="Nobody"
						note="Just the car"
						picked={state.style.friend === undefined}
						slim={true}
						onPress={() => send({ kind: "feature" })}
					/>
				)}
				{people.map((each) => (
					<Pick
						key={`Friend${each.id}`}
						title={each.name}
						note={SPECIALTIES[each.specialty].title}
						picked={(first ? friend : (state.style.friend ?? NOBODY)) === each.id}
						slim={true}
						sideWidth={compact ? 38 : 50}
						side={
							<Face name={each.name} look={each.look} person={picture(each)} size={compact ? 38 : 50} />
						}
						onPress={() => (first ? setFriend(each.id) : send({ kind: "feature", id: each.id }))}
					/>
				))}
				<Note text="Everyone on the Strip sees a copy of them. Their post at home doesn't change." />
			</Side>
		) : (
			<Side key={`Items${shelf}`} keep={`items ${shelf}`} gap={compact ? 6 : 9}>
				{items.map((each) => {
					const own = owns(state, each.id);
					const on = each.id === worn;
					return (
						<Pick
							key={each.id}
							title={each.title}
							value={
								first
									? on
										? "Your pick"
										: "Free"
									: on
										? "On"
										: own
											? "Yours"
											: money(STYLE_PRICES[shelf])
							}
							valueTone={on || own ? "good" : "accent"}
							picked={first ? on : each === item}
							slim={true}
							sideWidth={compact ? 30 : 42}
							side={<Patch item={each} />}
							onPress={() => (first ? setPicks({ ...picks, [shelf]: each.id }) : look(each.id))}
						/>
					);
				})}
			</Side>
		);

	if (first) {
		return (
			<Page
				{...views}
				kicker="The Strip / One of each is free"
				title={compact ? "First look" : "Your name is getting around"}
				why={
					missing.size() > 0
						? `Still to pick: ${missing.map((each) => TITLES[each].lower()).join(", ")}`
						: undefined
				}
				right={
					<Button
						kind="main"
						sends={true}
						width="text"
						text="Show the Strip"
						disabled={missing.size() > 0 || people.every((each) => each.id !== friend)}
						onPress={() => {
							if (
								paint !== undefined &&
								suit !== undefined &&
								pose !== undefined &&
								friend !== undefined
							) {
								send({ kind: "first look", picks: { paint, suit, pose }, friend });
							}
						}}
					/>
				}
			>
				<Split shares={[0.42, 0.58]}>
					{list}
					{shown}
				</Split>
			</Page>
		);
	}

	const kind = shelf !== "friend" ? shelf : undefined;
	const own = item !== undefined && owns(state, item.id);
	const on = item !== undefined && item.id === worn;
	const why = kind !== undefined && item !== undefined && !own ? buyProblem(state, item.id) : undefined;
	const price = kind !== undefined ? STYLE_PRICES[kind] : 0;
	return (
		<Page
			{...views}
			kicker={`The Strip / ${money(state.wallet)} of your own cash`}
			title="Car and suit"
			why={why}
			right={
				kind !== undefined &&
				item !== undefined && (
					<Button
						kind="main"
						sends={true}
						width="text"
						text={on ? "On now" : own ? "Use this" : `Buy · ${money(price)}`}
						disabled={on || why !== undefined}
						onPress={() =>
							send(own ? { kind: "wear", item: item.id } : { kind: "buy style", item: item.id })
						}
					/>
				)
			}
		>
			<Split shares={compact ? [0.3, 0.38, 0.32] : [0.3, 0.36, 0.34]}>
				{list}
				{shown}
				<Side on="panel" gap={7}>
					<Kicker text={kind !== undefined ? TITLES[kind] : TITLES.friend} />
					<Heading text={item !== undefined ? item.title : wornTitle(state, "friend")} size="title" />
					{kind !== undefined && (
						<Row label="Price" value={own ? "Yours" : money(price)} tone={own ? "good" : "text"} />
					)}
					{kind !== undefined && !own && (
						<Row
							label="Your cash left"
							value={
								state.wallet >= price
									? money(state.wallet - price)
									: `${money(price - state.wallet)} short`
							}
							tone={state.wallet >= price ? "text" : "bad"}
						/>
					)}
					<Rule />
					<Text size="small" text="Looks only. Paid with your own cash, never with the family's." />
				</Side>
			</Split>
		</Page>
	);
}
