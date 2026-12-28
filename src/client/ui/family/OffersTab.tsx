/** The Robux shelf. Only looks, each with a preview of what is in it before Roblox's own window opens. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Scroll, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD, useSizes } from "client/ui/family/theme";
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
		<Card gap={5} edge={mine ? GOLD : undefined}>
			<Text text={title} />
			<Text size="small" color={FADED} text={mine ? "In your collection" : `Robux · ${lasts}`} />
			{open &&
				contents.map((line, index) => (
					<Text key={`Line${index}`} size="small" light={true} text={`•  ${line}`} />
				))}
			{!open && <Button text="See what's in it" onPress={() => setOpen(true)} />}
			{open && !mine && (
				<Button
					kind="gold"
					text={price !== undefined ? `Buy for ${price} Robux` : "Not for sale yet"}
					disabled={price === undefined}
					onPress={() => send({ kind: "buy", offer: id })}
				/>
			)}
			{id === "party" && state.purse.parties > 0 && (
				<Button
					kind="gold"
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
	const { goTo } = useDesk();
	const { width, gap, compact } = useSizes();
	const half = math.ceil(OFFERS.size() / 2);
	return (
		<Scroll>
			<Button key="Back" text="Back to the garage" width={compact ? 170 : 220} onPress={() => goTo("style")} />
			<Text size="small" color={FADED} text="Only looks. Nothing here makes anyone stronger, richer or safer." />
			<Columns width={width} count={2}>
				<Stack gap={gap}>
					{OFFERS.filter((_, index) => index < half).map((offer) => (
						<OfferCard key={offer.id} offer={offer} />
					))}
				</Stack>
				<Stack gap={gap}>
					{OFFERS.filter((_, index) => index >= half).map((offer) => (
						<OfferCard key={offer.id} offer={offer} />
					))}
				</Stack>
			</Columns>
		</Scroll>
	);
}
