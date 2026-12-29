/** The Robux shelf. Only looks, each with a preview of what is in it before Roblox's own window opens. */

import React, { useEffect, useState } from "@rbxts/react";
import { TabId, useDesk } from "client/ui/family/desk";
import { Button, Card, Heading, Note, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Side, Split } from "client/ui/family/Split";
import { stripViews } from "client/ui/family/StripTab";
import { CollectionId, hasPass, Offer, OFFERS } from "shared/shop/offers";

const MarketplaceService = game.GetService("MarketplaceService");

/** The price for this player, from Roblox. Nothing is offered while it is unknown. */
function usePrice({ id, roblox }: Offer): number | undefined {
	const [price, setPrice] = useState<number>();
	useEffect(() => {
		if (roblox === 0) return;
		let here = true;
		task.spawn(() => {
			const kind = id === "party" ? Enum.InfoType.Product : Enum.InfoType.GamePass;
			const [ok, info] = pcall(() => MarketplaceService.GetProductInfoAsync(roblox, kind));
			if (ok && here) setPrice((info as { readonly PriceInRobux?: number }).PriceInRobux);
		});
		return () => {
			here = false;
		};
	}, [roblox]);
	return price;
}

function OfferCard({ offer }: { readonly offer: Offer }) {
	const { view, send } = useDesk();
	const [open, setOpen] = useState(false);
	const price = usePrice(offer);
	const { state } = view;
	const { id, title, contents, lasts } = offer;
	const mine = id !== "party" && hasPass(state, id as CollectionId);
	return (
		<Card gap={5} shade={mine ? "picked" : "quiet"}>
			<Heading text={title} />
			<Note text={mine ? "In your collection" : `Robux · ${lasts}`} />
			{open && contents.map((line, index) => <Text key={`Line${index}`} size="small" text={`•  ${line}`} />)}
			{!open && <Button text="See what's in it" onPress={() => setOpen(true)} />}
			{open && !mine && (
				<Button
					kind="main"
					text={price !== undefined ? `Buy for ${price} Robux` : "Not for sale yet"}
					disabled={price === undefined}
					onPress={() => send({ kind: "buy", offer: id })}
				/>
			)}
			{id === "party" && state.purse.parties > 0 && (
				<Button
					kind="main"
					text={`Start a party (${state.purse.parties} left)`}
					onPress={() => send({ kind: "party" })}
				/>
			)}
			{id === "deco" && mine && (
				<Button
					text={state.purse.deco === true ? "Back to the old pool hall" : "Put it up"}
					onPress={() =>
						send({ kind: "theme", deco: state.purse.deco !== true, backdrop: state.purse.backdrop })
					}
				/>
			)}
			{id === "tailor" && mine && (
				<Button
					text="Dress everyone for the Strip"
					onPress={() => send({ kind: "tailor", ids: state.recruits.map((each) => each.id), color: "coal" })}
				/>
			)}
		</Card>
	);
}

export function OffersTab() {
	const { view, start } = useDesk();
	const half = math.ceil(OFFERS.size() / 2);
	return (
		<Page
			kicker="The Strip / For Robux"
			title="Collections"
			views={stripViews(view.state)}
			view="offers"
			onView={(id) => start(id as TabId)}
			note="Only looks. Nothing here makes anyone stronger, richer or safer."
		>
			<Split shares={[0.5, 0.5]}>
				<Side>
					{OFFERS.filter((_, index) => index < half).map((offer) => (
						<OfferCard key={offer.id} offer={offer} />
					))}
				</Side>
				<Side>
					{OFFERS.filter((_, index) => index >= half).map((offer) => (
						<OfferCard key={offer.id} offer={offer} />
					))}
				</Side>
			</Split>
		</Page>
	);
}
