/** The Strip: what everybody else sees of this family, and where to change it. Nothing private is shown here. */

import React from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { CardFacts, Showcase } from "client/ui/family/FamilyCardScreen";
import { Button, Kicker, Note } from "client/ui/family/kit";
import { Page, View } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { familyCard } from "shared/family/card";
import { FamilyState } from "shared/family/familyTypes";
import { familyTitle } from "shared/family/house";
import { firstLookProblem } from "shared/family/style";
import { SHOP_OPEN } from "shared/shop/offers";

const isShopOpen: boolean = SHOP_OPEN;

/** The rooms on the Strip. Friends and collections stay out of sight until their round. */
export function stripViews(state: FamilyState): ReadonlyArray<View> {
	return [
		{ id: "strip", title: "Family card" },
		{ id: "style", title: "Car and suit", mark: firstLookProblem(state) === undefined },
		{ id: "house", title: "Name", mark: state.house === undefined && state.opened },
		...(state.everything === true ? [{ id: "club", title: "Friends" }] : []),
		...(isShopOpen && state.style.chosen ? [{ id: "offers", title: "Collections" }] : []),
	];
}

export function StripTab() {
	const { view, start, goTo } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const card = familyCard(0, state.name, state);
	const free = firstLookProblem(state) === undefined;
	return (
		<Page
			kicker="The Strip / Family card"
			title={familyTitle(state)}
			views={stripViews(state)}
			view="strip"
			onView={(id) => start(id as TabId)}
			note={compact ? undefined : "To go there, walk to the gate at the end of your street."}
			right={
				<Button
					kind="main"
					text={free ? "Pick a free suit" : "Change your look"}
					width="text"
					onPress={() => goTo("style")}
				/>
			}
		>
			<Split shares={compact ? [0.4, 0.6] : [0.44, 0.56]}>
				<Showcase card={card} />
				<Side on="panel" gap={compact ? 5 : 9} keep="my card">
					<Kicker text="What others see" />
					<CardFacts card={card} />
					<Pick
						title="Your own cash"
						note="Earned on every paid job. It only buys looks, and raids can't take it."
						value={money(state.wallet)}
						slim={true}
						onPress={() => goTo("style")}
					/>
					<Note text="Your money, guards, plan and who is hurt are never on the card." />
				</Side>
			</Split>
		</Page>
	);
}
