/** Who can be raided and what is at stake. Until the whole district is won, how far that still is. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import { newestFirst } from "client/ui/family/HistorySections";
import { Button, Card, Heading, Kicker, Line, Note, Rule, Tag, Text } from "client/ui/family/kit";
import { Outfitter } from "client/ui/family/Outfitter";
import { Page, View } from "client/ui/family/Page";
import { Row } from "client/ui/family/facts";
import { Pick } from "client/ui/family/Pick";
import { RaidPages } from "client/ui/family/RaidPages";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { localDate, localDeadline, useNow } from "client/ui/family/time";
import { money } from "client/world";
import { RivalCard, strengthOf } from "shared/defense/sheet";
import { AREAS, areasHeld, holdsDistrict, titleCase } from "shared/family/familyRules";
import { plural } from "shared/family/familyText";
import { haulText, NPC_LABEL, raidGoal, raidLine, strengthText } from "shared/raid/raidText";

/** Asking again sooner than this is ignored, so the button waits just as long. */
const LOOK_SECONDS = 2.2;

type RaidView = "scout" | "reports";

function Locked() {
	const { view, start } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const { step } = raidGoal(state);
	return (
		<Page
			kicker={`Rival families / ${areasHeld(state)} of ${AREAS.size()} controlled`}
			title="Raids are closed"
			why={`Hold all ${AREAS.size()} areas first`}
			right={<Button kind="main" text="Go to the district" width="text" onPress={() => start("district")} />}
		>
			<Split shares={[0.46, 0.54]}>
				<Side gap={compact ? 6 : 9}>
					{AREAS.map((area) => {
						const held = state.areas[area] === true;
						return (
							<Pick
								key={area}
								title={titleCase(area)}
								value={held ? "Yours" : "Not yet"}
								valueTone={held ? "good" : "faded"}
								slim={true}
								onPress={() => start("district")}
							/>
						);
					})}
				</Side>
				<Side on="panel" gap={8}>
					<Kicker text="Both ways, or not at all" />
					<Heading text="Hold the whole district" size="title" />
					<Text text="Raids open once all five areas are yours. Until then nobody can raid you either." />
					<Rule />
					<Kicker text="Next" />
					<Text size="small" face="strong" text={step} />
				</Side>
			</Split>
		</Page>
	);
}

function RivalDetail({ card }: { readonly card: RivalCard }) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const now = useNow(false);
	const { npc, haul, guards, armed, soloFee, strength, garageOpen, plan, revenge, offline, id } = card;
	const deadline = state.raid.revengeOn[tostring(id)];
	return (
		<Side key={`Rival${id}`} on="panel" gap={compact ? 5 : 9}>
			<Line center={true}>
				{[
					<Tag
						key="Kind"
						text={npc ? "NPC block" : offline ? "Away" : "At home"}
						tone={npc ? "good" : "accent"}
					/>,
					revenge && <Tag key="Revenge" text="Revenge" tone="bad" />,
				]}
			</Line>
			<Heading text={card.name} size="title" />
			<Row label="Most you could take" value={haulText(haul)} tone="accent" />
			{!npc && <Row label="Smallest pile there" value={money(card.smallest)} />}
			<Row label="Going alone costs" value={npc ? "Free" : money(soloFee)} />
			<Row label="Guards" value={guards === 0 ? "None" : tostring(guards)} />
			<Row label="Armed guard" value={armed ?? "None seen"} tone={armed !== undefined ? "bad" : "text"} />
			<Row
				label="Barriers and fence"
				value={`${plan.barriers.size()}${plan.gate !== "open" ? ", fenced yard" : ", open yard"}`}
			/>
			<Row label="Garage shortcut" value={garageOpen ? "Open" : "Closed"} />
			<Text size="small" text={`${strengthText(strength, strengthOf(state))}.`} />
			{npc && <Text size="small" tone="good" text={NPC_LABEL} />}
			{revenge && (
				<Text
					size="small"
					tone="accent"
					text={
						deadline !== undefined && deadline > now
							? `You can hit back until ${localDeadline(deadline, now)}.`
							: "You can hit back."
					}
				/>
			)}
			<Note text="Patrols and alarms stay hidden." />
		</Side>
	);
}

interface TabProps {
	readonly page: {
		readonly views: ReadonlyArray<View>;
		readonly view: string;
		readonly onView: (id: string) => void;
	};
}

function Scout({ page }: TabProps) {
	const { board, scout, view, goTo } = useDesk();
	const { compact } = useSizes();
	const [looking, setLooking] = useState(true);
	const [picked, pick] = useKept("rival", 0);
	const [preparing, setPreparing] = useState(false);
	useEffect(() => {
		if (!looking) return;
		scout();
		const thread = task.delay(LOOK_SECONDS, () => setLooking(false));
		return () => task.cancel(thread);
	}, [looking]);
	const cards = board?.cards ?? [];
	const card = cards.find((each) => each.id === picked) ?? cards[0];
	if (preparing && card !== undefined) return <Outfitter card={card} onBack={() => setPreparing(false)} />;
	return (
		<Page
			{...page}
			kicker={`Rival families / ${areasHeld(view.state)} of ${AREAS.size()} controlled`}
			title={compact ? "Scout" : "Scout a district"}
			why={card?.blocked}
			note={compact ? undefined : "Looking is free. Nothing is paid until you confirm."}
			left={
				<Button
					text={looking ? "Looking" : "Look again"}
					disabled={looking}
					width="text"
					onPress={() => setLooking(true)}
				/>
			}
			right={[
				!compact && <Button key="Defend" text="Defenses" width="text" onPress={() => goTo("defense")} />,
				card !== undefined && (
					<Button
						key="Choose"
						kind="main"
						text={compact ? "Choose" : `Choose ${card.name}`}
						width="text"
						disabled={card.blocked !== undefined}
						onPress={() => {
							pick(card.id);
							setPreparing(true);
						}}
					/>
				),
			]}
		>
			{card === undefined ? (
				<Side>
					<Card shade="panel">
						<Heading text={looking ? "Asking around" : "Nobody worth a visit"} />
						<Note
							text={looking ? "Your people are looking at the other blocks." : "Look again in a while."}
						/>
					</Card>
				</Side>
			) : (
				<Split shares={compact ? [0.46, 0.54] : [0.5, 0.5]}>
					<Side keep="rivals">
						{cards.map((each) => (
							<Pick
								key={`Card${each.id}`}
								title={each.name}
								note={
									each.blocked ??
									`${each.npc ? "NPC block" : each.offline ? "Away" : "At home"} · ${plural(each.guards, "guard")}${each.revenge ? " · revenge" : ""}`
								}
								noteTone={each.blocked !== undefined ? "bad" : "faded"}
								value={haulText(each.haul)}
								valueTone={each.blocked !== undefined ? "faded" : "accent"}
								picked={each === card}
								slim={compact}
								onPress={() => pick(each.id)}
							/>
						))}
					</Side>
					<RivalDetail card={card} />
				</Split>
			)}
		</Page>
	);
}

/** Looking back at the latest raids, both ways. */
function Reports({ page }: TabProps) {
	const { view, goTo } = useDesk();
	const { compact } = useSizes();
	const reports = newestFirst(view.state.reports);
	const [picked, pick] = useKept("old report", "");
	const report = reports.find((each) => each.id === picked) ?? reports[0];
	return (
		<Page
			{...page}
			kicker="Raids / Looking back"
			title="Reports"
			right={<Button text="Defenses" width="text" onPress={() => goTo("defense")} />}
		>
			{report === undefined ? (
				<Side>
					<Card shade="panel">
						<Heading text="No raids yet" />
						<Note text="Everything that happens in either direction is written down here." />
					</Card>
				</Side>
			) : (
				<Split shares={compact ? [0.38, 0.62] : [0.36, 0.64]}>
					<Side keep="old reports" gap={7}>
						{reports.map((each) => (
							<Pick
								key={each.id}
								title={each.role === "attacker" ? each.defenderName : each.attackerName}
								note={compact ? localDate(each.at) : raidLine(each)}
								value={each.won ? "Won" : "Lost"}
								valueTone={each.won ? "good" : "bad"}
								picked={each === report}
								slim={true}
								onPress={() => pick(each.id)}
							/>
						))}
					</Side>
					<RaidPages key={report.id} news={report} />
				</Split>
			)}
		</Page>
	);
}

export function RaidTab() {
	const { view } = useDesk();
	const [shown, show] = useKept<RaidView>("raid view", "scout");
	if (!holdsDistrict(view.state)) return <Locked />;
	const page = {
		views: [
			{ id: "scout", title: "Scout" },
			{ id: "reports", title: "Reports", mark: view.state.unread > 0 },
		],
		view: shown,
		onView: (id: string) => show(id as RaidView),
	};
	return shown === "reports" ? <Reports page={page} /> : <Scout page={page} />;
}
