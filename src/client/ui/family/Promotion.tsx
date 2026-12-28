/** Picking one of two perks, in the ledger and after a report. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Columns, Placed, Text } from "client/ui/family/kit";
import { FADED, GOLD, RAISED, useSizes } from "client/ui/family/theme";
import { perkChoice } from "shared/family/crewTraits";
import { Recruit } from "shared/family/familyTypes";

export function Promotion({ recruit, width, order }: { readonly recruit: Recruit; readonly width: number } & Placed) {
	const { send } = useDesk();
	const { pad } = useSizes();
	const choice = perkChoice(recruit);
	if (choice === undefined) return <frame LayoutOrder={order} Size={UDim2.fromOffset(0, 0)} />;
	return (
		<Card order={order} edge={GOLD} gap={6}>
			<Text text={`${recruit.name} earned a promotion`} color={GOLD} />
			<Text size="small" color={FADED} text="Pick one. It can't be changed later." />
			<Columns width={width - pad * 2} count={2}>
				{choice.map((perk) => (
					<Card key={perk.id} color={RAISED}>
						<Text text={perk.title} />
						<Text size="small" light={true} text={perk.text} />
						<Button
							kind="gold"
							text={`Pick ${perk.title.lower()}`}
							onPress={() => send({ kind: "perk", id: recruit.id, perk: perk.id })}
						/>
					</Card>
				))}
			</Columns>
		</Card>
	);
}
