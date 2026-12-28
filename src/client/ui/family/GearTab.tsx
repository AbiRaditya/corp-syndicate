/** Nell's counter and the workwear shop: guns, rounds, and the Boss's own protection. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { AmmoCard, ArmsCard, halfOf, KitCard } from "client/ui/family/GearParts";
import { Button, Card, Columns, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { FADED, GOLD, useSizes } from "client/ui/family/theme";
import { BOSS, hasToken, tokenNeeds } from "shared/family/gear";

function NightWindow({ order }: Placed) {
	const { state } = useDesk().view;
	if (state.metNell === true) {
		return (
			<Card order={order} gap={4}>
				<Text text="The night window is open" color={GOLD} />
				<Text
					size="small"
					light={true}
					text="Nell sells vests, guns and rounds. Nobody ever needs one to win an area."
				/>
			</Card>
		);
	}
	const token = hasToken(state);
	return (
		<Card order={order} gap={4} edge={token ? GOLD : undefined}>
			<Text
				text={token ? "Rosa left a brass token" : "The night window is shut"}
				color={token ? GOLD : undefined}
			/>
			<Text
				size="small"
				light={true}
				text={
					token
						? "Take it to the shutter at the end of your street, between the two loading bays."
						: "Somebody works behind that shutter by the loading bay. You'd need a token to find out who."
				}
			/>
			{tokenNeeds(state).map((need) => (
				<Text key={need} size="small" color={FADED} text={`•  ${need}`} />
			))}
		</Card>
	);
}

export function GearTab() {
	const { goTo } = useDesk();
	const { width, gap, compact } = useSizes();
	const half = halfOf(width, gap);
	return (
		<Scroll>
			<Button key="Back" text="Back to the family" width={compact ? 170 : 220} onPress={() => goTo("family")} />
			<Columns width={width} count={2}>
				<Stack gap={gap}>
					<NightWindow />
					<ArmsCard side="field" width={half} />
					<ArmsCard side="home" width={half} />
					<AmmoCard />
				</Stack>
				<KitCard who={BOSS} />
			</Columns>
		</Scroll>
	);
}
