/** What is written down after a raid or a practice: on one side what happened to people, on the other the money. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { useFolded } from "client/ui/family/folded";
import { Beside, Button, Card, Heading, Kicker, Note, Placed, Quote, Rule, Text } from "client/ui/family/kit";
import { Figures } from "client/ui/family/paper";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { localDeadline, useNow } from "client/ui/family/time";
import { REVIVE_SECONDS, treat } from "shared/family/familyRules";
import { firstName, plural, whyNot } from "shared/family/familyText";
import { Keepsake } from "shared/family/familyTypes";
import {
	clockText,
	collectionText,
	fateText,
	giftTitle,
	goodsLines,
	moneyLines,
	practiceText,
	revivalText,
	shotsLine,
	verdictOf,
} from "shared/raid/raidText";
import { LogLine, Participant, RaidOutcome, RaidReport } from "shared/raid/settlement";

const LOG_LINES = 8;

/** A practice has no winner, and changes nothing. */
export type RaidNews = RaidReport | (RaidOutcome & { readonly practice: true });

export function isPractice(news: RaidNews): news is RaidOutcome & { readonly practice: true } {
	return "practice" in news;
}

/** Trying out a friend's plan instead of one's own. */
export function isFriendly({ attackerId, defenderId }: RaidOutcome): boolean {
	return attackerId !== defenderId;
}

interface PersonProps extends Placed {
	readonly person: Participant;
	readonly practice: boolean;
	/** Somebody else's recruit, who shares nothing but a number with one of ours. */
	readonly theirs: boolean;
	/** When the raid ended, which is when the six hours began. */
	readonly at: number;
}

function Person({ person, practice, theirs, at, order }: PersonProps) {
	const { view, send } = useDesk();
	const { compact } = useSizes();
	const now = useNow(false);
	const { fate, id, name } = person;
	const recruit = theirs ? undefined : view.state.recruits.find((each) => each.id === id);
	const hurt = fate === "hurt" && !practice;
	// Everyone sets out healthy, so one operation left means the clinic has already helped.
	const treated = hurt && recruit?.injury === 1;
	const treatable = hurt && !view.busy && whyNot(view.state, view.spendable, (copy) => treat(copy, id)) === undefined;
	const deadline = at + REVIVE_SECONDS;
	const fallen = fate === "fallen";
	const size = compact ? 38 : 56;
	return (
		<Card order={order} shade={fallen || hurt ? "warning" : "quiet"} gap={6}>
			<Beside
				sideWidth={size}
				side={
					<Face
						name={name}
						look={recruit?.look ?? 0}
						person={recruit && picture(recruit)}
						size={size}
						grey={fallen}
					/>
				}
			>
				<Text face="strong" size="small" text={name} />
				<Text size="small" text={fateText(fate, practice, treated)} />
				{person.rescuer && <Text size="small" tone="accent" text="Carried a teammate to safety" />}
			</Beside>
			{fallen && !practice && (
				<Text size="small" text={revivalText(deadline > now ? localDeadline(deadline, now) : undefined)} />
			)}
			{treatable && (
				<Button text={`Treat ${firstName(name)}`} sends={true} onPress={() => send({ kind: "treat", id })} />
			)}
		</Card>
	);
}

function people(list: ReadonlyArray<Participant>, at: number, practice: boolean, theirs: boolean, nobody: string) {
	if (list.size() === 0) return [<Note key="Nobody" text={nobody} />];
	return list.map((person) => (
		<Person key={`Person${person.id}`} person={person} practice={practice} theirs={theirs} at={at} />
	));
}

function Timeline({ log, order }: { readonly log: ReadonlyArray<LogLine> } & Placed) {
	const [shown, more] = useFolded(log, LOG_LINES);
	return (
		<Card order={order}>
			<Kicker text="What happened" />
			{log.size() === 0 && <Note text="A quiet one. Nothing worth writing down." />}
			{shown.map((line, index) => (
				<Beside
					key={`Moment${index}`}
					sideWidth={44}
					side={<Text size="figure" face="figure" tone="accent" text={clockText(line.at)} />}
				>
					<Text size="small" text={line.text} />
				</Beside>
			))}
			{more}
		</Card>
	);
}

function ThankYou({ keepsake, order }: { readonly keepsake: Keepsake } & Placed) {
	return (
		<Card order={order} shade="picked" gap={6}>
			<Quote text={keepsake.note} />
			<Kicker text={keepsake.sender} />
			<Text size="small" text={giftTitle(keepsake)} />
		</Card>
	);
}

function Told({ report }: { readonly report: RaidReport }) {
	const now = useNow(false);
	const { reason } = verdictOf(report);
	const { role, keepsake, revengeUntil, at, log } = report;
	const defending = role === "defender";
	return (
		<Side keep={`told ${report.id}`}>
			<Text face="strong" text={reason} />
			{revengeUntil !== undefined && revengeUntil > now && (
				<Text
					size="small"
					tone="accent"
					text={`You can take revenge until ${localDeadline(revengeUntil, now)}.`}
				/>
			)}
			{defending && report.revenge && <Note text="This was their revenge, so it ends here." />}
			{people(
				defending ? report.guards : report.attackers,
				at,
				false,
				false,
				defending ? "Nobody was on guard." : "You went alone.",
			)}
			{defending && keepsake !== undefined && <ThankYou keepsake={keepsake} />}
			<Timeline log={log} />
		</Side>
	);
}

function Money({ report }: { readonly report: RaidReport }) {
	const { compact } = useSizes();
	const goods = goodsLines(report);
	const defending = report.role === "defender";
	const { attackStrength, districtStrength, recovered } = report;
	const shots = shotsLine(report);
	return (
		<Side on="paper" gap={compact ? 5 : 8}>
			<Kicker text={defending ? "Neighbors' collection and losses" : "The outfitter and the haul"} />
			<Heading text="Family cash" size={compact ? "heading" : "title"} />
			<Figures lines={moneyLines(report)} />
			<Kicker text={defending ? "Other goods lost" : "Other goods taken"} />
			{goods.size() === 0 ? <Note text="Nothing" /> : <Figures lines={goods} />}
			{goods.size() > 0 && <Note text="Values are estimates, and not part of the cash." />}
			{shots !== undefined && <Text size="small" text={shots} />}
			{recovered > 0 && (
				<Text
					size="small"
					tone={defending ? "good" : "text"}
					text={`${defending ? "You" : "They"} put ${plural(recovered, "stolen thing")} back.`}
				/>
			)}
			<Rule />
			<Kicker text="How you compared" />
			<Text
				size="small"
				text={
					defending
						? `Their crew ${attackStrength}, your family ${districtStrength}`
						: `Your crew ${attackStrength}, their family ${districtStrength}`
				}
			/>
			{defending && <Note text={collectionText(report)} />}
		</Side>
	);
}

function Practice({ outcome }: { readonly outcome: RaidOutcome }) {
	const friendly = isFriendly(outcome);
	return (
		<Split shares={[0.5, 0.5]}>
			<Side>
				<Text face="strong" text={practiceText(outcome, friendly ? outcome.defenderName : undefined)} />
				<Kicker text="Attacking" />
				{people(outcome.attackers, outcome.at, true, false, "You went alone.")}
				<Kicker text="On guard" />
				{people(outcome.guards, outcome.at, true, friendly, "Nobody was on guard.")}
			</Side>
			<Side on="paper" gap={8}>
				<Kicker text="Copies only" />
				<Heading text="Nothing changed" size="title" />
				<Text text="Everything you saw was a copy, and nobody was really hurt." />
				<Rule />
				{outcome.log.map((line, index) => (
					<Text key={`Moment${index}`} size="small" text={`${clockText(line.at)}  ${line.text}`} />
				))}
			</Side>
		</Split>
	);
}

export function RaidPages({ news }: { readonly news: RaidNews }) {
	if (isPractice(news)) return <Practice outcome={news} />;
	return (
		<Split shares={[0.5, 0.5]}>
			<Told report={news} />
			<Money report={news} />
		</Split>
	);
}
