/** Who can be raided and what is at stake. Until the whole district is won, how far that still is. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Columns, Placed, Scroll, Text } from "client/ui/family/kit";
import { Outfitter } from "client/ui/family/Outfitter";
import { DARK, FADED, GOLD, useSizes, WARNING } from "client/ui/family/theme";
import { localDeadline, useNow } from "client/ui/family/time";
import { money } from "client/world";
import { RivalCard, strengthOf } from "shared/defense/sheet";
import { AREAS, holdsDistrict, titleCase } from "shared/family/familyRules";
import { guardText, lootText, NPC_LABEL, raidGoal, strengthText } from "shared/raid/raidText";

/** Asking again sooner than this is ignored, so the button waits just as long. */
const LOOK_SECONDS = 2.2;

function Locked() {
	const { view, goTo } = useDesk();
	const { width } = useSizes();
	const { state } = view;
	const { progress, step } = raidGoal(state);
	return (
		<Scroll>
			<Text size="title" text={progress} />
			<Text
				size="small"
				light={true}
				text="Hold all five areas to raid other families. Until then nobody can raid you either."
			/>
			<Columns width={width} count={AREAS.size()}>
				{AREAS.map((area) => {
					const held = state.areas[area] === true;
					return (
						<Card key={area} color={held ? undefined : DARK} edge={held ? GOLD : undefined}>
							<Text size="small" text={titleCase(area)} color={held ? undefined : FADED} />
							<Text size="small" light={true} color={FADED} text={held ? "Yours" : "Not yet"} />
						</Card>
					);
				})}
			</Columns>
			<Text text={step} />
			<Button kind="primary" text="Go to the district" onPress={() => goTo("district")} />
		</Scroll>
	);
}

function revengeText(deadline: number | undefined, now: number): string {
	return deadline !== undefined && deadline > now
		? `Revenge: you can hit back until ${localDeadline(deadline, now)}`
		: "Revenge: you can hit back";
}

function Target({ card, onChoose, order }: { readonly card: RivalCard; readonly onChoose: () => void } & Placed) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const now = useNow(false);
	const { npc, blocked } = card;
	const home = npc ? "" : `${card.offline ? "Away" : "Home"} · `;
	const price = npc ? "Free" : `${money(card.soloFee)} if you go alone`;
	return (
		<Card order={order} edge={card.revenge ? GOLD : undefined}>
			<Beside
				after={true}
				sideWidth={compact ? 120 : 170}
				side={
					<Button
						kind="primary"
						text={blocked !== undefined ? "Not now" : "Choose"}
						disabled={blocked !== undefined}
						onPress={onChoose}
					/>
				}
			>
				<Text text={card.name} />
				{npc && <Text size="small" color={GOLD} text={NPC_LABEL} />}
				{card.revenge && (
					<Text size="small" color={GOLD} text={revengeText(state.raid.revengeOn[tostring(card.id)], now)} />
				)}
				<Text
					size="small"
					light={true}
					text={`${home}${guardText(card)} · ${strengthText(card.strength, strengthOf(state))}`}
				/>
				<Text size="small" text={lootText(card.haul)} />
				{blocked !== undefined ? (
					<Text size="small" color={WARNING} text={blocked} />
				) : (
					<Text size="small" light={true} color={FADED} text={price} />
				)}
			</Beside>
		</Card>
	);
}

function Targets({ onChoose }: { readonly onChoose: (id: number) => void }) {
	const { board, scout } = useDesk();
	const { compact } = useSizes();
	const [looking, setLooking] = useState(true);
	useEffect(() => {
		if (!looking) return;
		scout();
		const thread = task.delay(LOOK_SECONDS, () => setLooking(false));
		return () => task.cancel(thread);
	}, [looking]);
	return (
		<Scroll>
			<Beside
				after={true}
				sideWidth={compact ? 150 : 200}
				side={
					<Button
						text={looking ? "Looking around..." : "Look again"}
						disabled={looking}
						onPress={() => setLooking(true)}
					/>
				}
			>
				<Text text="Pick a block to raid" />
				<Text
					size="small"
					light={true}
					color={FADED}
					text="Looking is free. Nothing is paid until you confirm."
				/>
			</Beside>
			{board === undefined && <Text color={FADED} text="Looking around..." />}
			{(board?.cards ?? []).map((card) => (
				<Target key={`Card${card.id}`} card={card} onChoose={() => onChoose(card.id)} />
			))}
		</Scroll>
	);
}

function Vanished({ onBack }: { readonly onBack: () => void }) {
	return (
		<Scroll>
			<Text text="They're not on the list any more" />
			<Text size="small" light={true} text="Nothing was paid. Pick someone else, or look again in a while." />
			<Button text="Back to the list" onPress={onBack} />
		</Scroll>
	);
}

export function RaidTab() {
	const { view, board } = useDesk();
	const [chosen, setChosen] = useState<number>();
	const back = () => setChosen(undefined);
	if (!holdsDistrict(view.state)) return <Locked />;
	if (chosen === undefined) return <Targets onChoose={setChosen} />;
	const card = board?.cards.find((each) => each.id === chosen);
	return card !== undefined ? <Outfitter card={card} onBack={back} /> : <Vanished onBack={back} />;
}
