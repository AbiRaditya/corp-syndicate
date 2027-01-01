/** Choosing who rides along on a raid, with the price changing as people get in and out. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { ArmsCard, riskText } from "client/ui/family/GearParts";
import { Beside, Button, Card, Heading, Kicker, Note, Placed, Text, Warning } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Figures } from "client/ui/family/facts";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { RivalCard } from "shared/defense/sheet";
import { SPECIALTIES } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { firstName, going, HIGH_RISK_LABEL } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { coverText } from "shared/family/moves";
import { CrewSize } from "shared/raid/raidEconomy";
import { billFor, guardText, lootText, riskText as dangerText, shortText } from "shared/raid/raidText";
import { reviveWarning } from "shared/family/safety";
import { limitWarning } from "shared/family/people/history";

/** Still here this long after confirming means the server said no, so look at how things stand now. */
const ANSWER_SECONDS = 4;
const SEATS = 2;

interface SeatProps extends Placed {
	readonly recruit: Recruit;
	readonly price: number;
	readonly aboard: boolean;
	readonly full: boolean;
	readonly onPress: () => void;
}

function Seat({ recruit, price, aboard, full, onPress, order }: SeatProps) {
	const { compact } = useSizes();
	const size = compact ? 42 : 62;
	const warning = limitWarning(recruit);
	return (
		<Card order={order} shade={aboard ? "picked" : "quiet"}>
			<Beside
				after={true}
				sideWidth={compact ? 84 : 120}
				side={<Button text={aboard ? "Remove" : "Bring"} disabled={!aboard && full} onPress={onPress} />}
			>
				<Beside
					sideWidth={size}
					side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={size} />}
				>
					<Heading text={firstName(recruit.name)} />
					<Note
						text={`${SPECIALTIES[recruit.specialty].title} · ${rankOf(recruit.level)} · ${!aboard && full ? "both seats are taken" : price > 0 ? `adds ${money(price)}` : "adds nothing"}`}
					/>
					{aboard && warning !== undefined && <Note text={`${warning}.`} tone="bad" />}
				</Beside>
			</Beside>
		</Card>
	);
}

export function Outfitter({ card, onBack }: { readonly card: RivalCard; readonly onBack: () => void }) {
	const { view, raid, scout, goTo, start } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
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

	const { npc, blocked, seal } = card;
	const { cash } = view.spendable;
	const field = going(state);
	// Someone who has since been moved or hurt gets out by themselves.
	const crew = picked.mapFiltered((id) => field.find((each) => each.id === id));
	const ids = crew.map((each) => each.id);
	const size = crew.size() as CrewSize;
	const bill = billFor(card, size, cash);
	const short = bill.short > 0;
	const changed = seal !== agreed;
	const { total } = bill.quote;
	return (
		<Page
			kicker={`${card.name} / ${guardText(card)}`}
			title={short ? `Short by ${money(bill.short)}` : compact ? "Raid crew" : "Prepare a raid"}
			tag={compact ? undefined : { text: `Crew ${size + 1} of ${SEATS + 1}` }}
			onBack={onBack}
			why={blocked ?? (short ? shortText(bill, size, cash) : undefined)}
			caution={npc ? undefined : reviveWarning(state, total)}
			note={compact || npc ? undefined : "The outfitter keeps the fee, win or lose."}
			left={<Button text="Smaller target" width="text" disabled={sent} onPress={onBack} />}
			right={[
				short && <Button key="Job" text="Out tonight" width="text" onPress={() => start("night")} />,
				changed ? (
					<Button
						key="Agree"
						kind="main"
						text="Yes, on these terms"
						width="text"
						onPress={() => setAgreed(seal)}
					/>
				) : (
					<Button
						key="Confirm"
						kind="main"
						width="text"
						text={sent ? "Getting ready" : npc ? "Raid for free" : `Confirm raid · ${money(total)}`}
						disabled={sent || short || blocked !== undefined}
						onPress={() => {
							setSent(true);
							raid({ target: card.id, crew: ids, seal });
						}}
					/>
				),
			]}
		>
			<Split shares={compact ? [0.52, 0.48] : [0.55, 0.45]}>
				<Side keep={`raid crew ${card.id}`} gap={compact ? 6 : 10}>
					{changed && (
						<Warning
							title="The terms changed"
							text="Something is different over there: the loot, the guards or the way in. The prices here are up to date. Do you still want to go?"
						/>
					)}
					<Kicker text="You, and up to two of your field crew" />
					{field.map((each) => {
						const seat = ids.indexOf(each.id);
						const aboard = seat !== -1;
						return (
							<Seat
								key={`Seat${each.id}`}
								recruit={each}
								aboard={aboard}
								full={size >= SEATS}
								price={bill.seats[aboard ? seat : math.min(size, 1)]}
								onPress={() =>
									setPicked(aboard ? ids.filter((id) => id !== each.id) : [...ids, each.id])
								}
							/>
						);
					})}
					{field.size() === 0 && <Note text="Nobody healthy is in the field. You can still go alone." />}
					{field.size() < SEATS && (
						<Button text="Change the field crew" onPress={() => goTo("district", "people")} />
					)}
					{!npc && size > 0 ? (
						<Warning
							title={HIGH_RISK_LABEL}
							text={dangerText(
								npc,
								crew.map((each) => each.name),
							)}
						/>
					) : (
						<Text
							size="small"
							text={dangerText(
								npc,
								crew.map((each) => each.name),
							)}
						/>
					)}
					{!npc &&
						crew.mapFiltered((each) => {
							const risk = riskText(state, each.id);
							return risk !== undefined ? <Note key={`Risk${each.id}`} text={risk} /> : undefined;
						})}
					<ArmsCard side="field" />
				</Side>
				<Side on="panel" gap={compact ? 5 : 8}>
					<Kicker text="Outfitter / One raid" />
					<Heading text="Preparation costs" size={compact ? "heading" : "title"} />
					<Figures lines={bill.lines} />
					{!npc && (
						<Text
							size="small"
							text={`One trip for the smallest pile brings home ${money(card.smallest)}. The preparation costs ${money(total)}.`}
						/>
					)}
					<Text size="small" text={`${lootText(card.haul)}. The best gain means bringing all of it home.`} />
					{card.armed !== undefined && (
						<Text size="small" tone="bad" text={`One of their guards carries a ${card.armed}.`} />
					)}
					<Text size="small" text={coverText(state)} />
				</Side>
			</Split>
		</Page>
	);
}
