/** Choosing who rides along on a raid, with the price changing as people get in and out. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { ArmsCard, RiskCard } from "client/ui/family/GearParts";
import { Figures } from "client/ui/family/Figures";
import { Beside, Button, Card, Columns, Face, Placed, Scroll, Stack, Text, picture } from "client/ui/family/kit";
import { DARK, FADED, GOLD, RAISED, useSizes, WARNING } from "client/ui/family/theme";
import { money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { RivalCard } from "shared/defense/sheet";
import { rankOf } from "shared/family/familyRules";
import { firstName, going } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { CrewSize } from "shared/raid/raidEconomy";
import { billFor, NPC_LABEL, riskText, shortText } from "shared/raid/raidText";

/** Still here this long after confirming means the server said no, so look at how things stand now. */
const ANSWER_SECONDS = 4;

interface SeatProps extends Placed {
	readonly recruit: Recruit | undefined;
	readonly price: number;
	readonly onLeave: (id: number) => void;
}

function Seat({ recruit, price, onLeave, order }: SeatProps) {
	const cost = price > 0 ? `Adds ${money(price)}` : "Adds nothing";
	if (recruit === undefined) {
		return (
			<Card order={order} color={DARK}>
				<Text size="small" color={FADED} text="Empty seat" />
				<Text size="small" light={true} color={FADED} text={cost} />
			</Card>
		);
	}
	const name = firstName(recruit.name);
	return (
		<Card order={order} color={RAISED} gap={6}>
			<Beside
				sideWidth={32}
				side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={32} />}
			>
				<Text size="small" text={name} />
				<Text size="small" light={true} text={cost} />
			</Beside>
			<Button kind="outline" text="Leave at home" onPress={() => onLeave(recruit.id)} />
		</Card>
	);
}

function Waiting({ recruit, onBring, order }: { readonly recruit: Recruit; readonly onBring: () => void } & Placed) {
	const { compact } = useSizes();
	const name = firstName(recruit.name);
	return (
		<Beside
			order={order}
			after={true}
			sideWidth={compact ? 124 : 160}
			side={<Button text={`Bring ${name}`} onPress={onBring} />}
		>
			<Beside
				sideWidth={36}
				side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={36} />}
			>
				<Text size="small" text={name} />
				<Text
					size="small"
					light={true}
					color={FADED}
					text={`${SPECIALTIES[recruit.specialty].title} · ${rankOf(recruit.level)}`}
				/>
			</Beside>
		</Beside>
	);
}

interface CrewProps extends Placed {
	readonly width: number;
	readonly crew: ReadonlyArray<Recruit>;
	readonly seats: readonly [number, number];
	readonly onChange: (ids: ReadonlyArray<number>) => void;
}

function Crew({ width, crew, seats, onChange, order }: CrewProps) {
	const { view, goTo } = useDesk();
	const { gap, pad } = useSizes();
	const field = going(view.state);
	const ids = crew.map((each) => each.id);
	const waiting = field.filter((each) => !ids.includes(each.id));
	return (
		<Stack order={order} gap={gap}>
			<Card gap={6}>
				<Text text="You, and up to two more" />
				<Columns width={width - pad * 2} count={2}>
					{seats.map((price, index) => (
						<Seat
							key={`Seat${index}`}
							recruit={crew[index]}
							price={price}
							onLeave={(id) => onChange(ids.filter((each) => each !== id))}
						/>
					))}
				</Columns>
			</Card>
			<Card gap={6}>
				<Text text="Your field crew" />
				{waiting.map((each) => (
					<Waiting key={`Waiting${each.id}`} recruit={each} onBring={() => onChange([...ids, each.id])} />
				))}
				{field.size() > 0 && waiting.size() === 0 && (
					<Text size="small" color={FADED} text="Everyone is coming along" />
				)}
				{field.size() === 0 && (
					<Text size="small" color={FADED} text="Nobody healthy is in the field. You can still go alone." />
				)}
				{field.size() < seats.size() && (
					<Button text="Change who's in the field" onPress={() => goTo("family")} />
				)}
			</Card>
		</Stack>
	);
}

/** The raid was agreed on other terms than the ones on the card now. */
function Changed({ onAgree, order }: { readonly onAgree: () => void } & Placed) {
	return (
		<Card order={order} edge={WARNING} gap={6}>
			<Text color={WARNING} text="The terms changed" />
			<Text
				size="small"
				light={true}
				text="Something is different over there: the loot, the guards or the way in. The prices here are up to date. Do you still want to go?"
			/>
			<Button kind="gold" text="Yes, on these terms" onPress={onAgree} />
		</Card>
	);
}

export function Outfitter({ card, onBack }: { readonly card: RivalCard; readonly onBack: () => void }) {
	const { view, raid, scout, goTo } = useDesk();
	const { width, compact, gap } = useSizes();
	const [picked, setPicked] = useState<ReadonlyArray<number>>([]);
	const [agreed, setAgreed] = useState(card.seal);
	const [sent, setSent] = useState(false);
	useEffect(() => {
		if (!sent) return;
		const thread = task.delay(ANSWER_SECONDS, () => {
			scout();
			setSent(false);
		});
		return () => task.cancel(thread);
	}, [sent]);

	const { npc, blocked } = card;
	const { cash } = view.spendable;
	const field = going(view.state);
	// Someone who has since been moved or hurt gets out by themselves.
	const crew = picked.mapFiltered((id) => field.find((each) => each.id === id));
	const size = crew.size() as CrewSize;
	const bill = billFor(card, size, cash);
	const short = bill.short > 0;
	const price = npc ? "for free" : `for ${money(bill.quote.total)}`;
	const half = math.floor((width - gap) / 2);
	const confirm = () => {
		setSent(true);
		raid({ target: card.id, crew: crew.map((each) => each.id), seal: card.seal });
	};
	return (
		<Scroll>
			<Beside
				sideWidth={compact ? 150 : 200}
				side={<Button text="Back to the list" disabled={sent} onPress={onBack} />}
			>
				<Text size="title" text={`Raid on ${card.name}`} />
				{npc && <Text size="small" color={GOLD} text={NPC_LABEL} />}
			</Beside>
			<Columns width={width} count={2}>
				<Stack gap={gap}>
					<Crew width={half} crew={crew} seats={bill.seats} onChange={setPicked} />
					<ArmsCard side="field" width={half} />
				</Stack>
				<Stack gap={gap}>
					<Card gap={6}>
						<Text text="The outfitter's price" />
						<Figures lines={bill.lines} />
						<Text
							size="small"
							light={true}
							color={FADED}
							text={`The best gain means bringing everything home, goods included.${npc ? "" : " The outfitter keeps the fee, win or lose."}`}
						/>
					</Card>
					{short && (
						<Card edge={WARNING} gap={6}>
							<Text size="small" color={WARNING} text={shortText(bill, size, cash)} />
							<Button text="See the jobs" onPress={() => goTo("jobs")} />
						</Card>
					)}
					<Text
						size="small"
						color={!npc && size > 0 ? WARNING : FADED}
						text={riskText(
							npc,
							crew.map((each) => each.name),
						)}
					/>
					{!npc && crew.map((each) => <RiskCard key={`Risk${each.id}`} recruit={each} />)}
					{card.armed !== undefined && (
						<Text size="small" color={WARNING} text={`One of their guards carries a ${card.armed}`} />
					)}
					{blocked !== undefined && <Text size="small" color={WARNING} text={blocked} />}
					{card.seal !== agreed ? (
						<Changed onAgree={() => setAgreed(card.seal)} />
					) : (
						<Button
							kind="primary"
							text={sent ? "Getting ready..." : `Raid ${price}`}
							disabled={sent || short || blocked !== undefined}
							onPress={confirm}
						/>
					)}
				</Stack>
			</Columns>
		</Scroll>
	);
}
