/** How a raid or a practice went, from this family's side. */

import React from "@rbxts/react";
import { DeskContext, TabId } from "client/ui/family/desk";
import { Figures } from "client/ui/family/Figures";
import { useFolded } from "client/ui/family/folded";
import { Beside, Button, Card, Columns, Dialog, Face, Items, Placed, Stack, Text, picture } from "client/ui/family/kit";
import { FADED, GOLD, LIGHT, RAISED, useSizes, WARNING } from "client/ui/family/theme";
import { localDeadline, useNow } from "client/ui/family/time";
import { REVIVE_SECONDS, treat } from "shared/family/familyRules";
import { firstName, plural, whyNot } from "shared/family/familyText";
import { Keepsake } from "shared/family/familyTypes";
import {
	shotsLine,
	clockText,
	collectionText,
	fateText,
	giftTitle,
	goodsLines,
	moneyLines,
	practiceText,
	revivalText,
	verdictOf,
} from "shared/raid/raidText";
import { LogLine, Participant, RaidOutcome, RaidReport } from "shared/raid/settlement";

const WIDTH = 560;
const LOG_LINES = 8;

/** A practice has no winner, and changes nothing. */
export type RaidNews = RaidReport | (RaidOutcome & { readonly practice: true });

interface RaidReportProps {
	readonly news: RaidNews;
	readonly onClose: (goTo?: TabId) => void;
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
	const desk = React.useContext(DeskContext);
	const now = useNow(false);
	const { fate, id } = person;
	const view = desk?.view;
	const recruit = theirs ? undefined : view?.state.recruits.find((each) => each.id === id);
	const hurt = fate === "hurt" && !practice;
	// Everyone sets out healthy, so one operation left means the clinic has already helped.
	const treated = hurt && recruit?.injury === 1;
	const treatable =
		hurt &&
		view !== undefined &&
		!view.busy &&
		whyNot(view.state, view.spendable, (copy) => treat(copy, id)) === undefined;
	const deadline = at + REVIVE_SECONDS;
	const fallen = fate === "fallen";
	return (
		<Card order={order} gap={6}>
			<Beside
				sideWidth={36}
				side={
					<Face
						name={person.name}
						look={recruit?.look ?? 0}
						person={recruit && picture(recruit)}
						size={36}
						grey={fallen}
					/>
				}
			>
				<Text size="small" text={person.name} />
				<Text
					size="small"
					light={true}
					color={fate === "fine" ? LIGHT : WARNING}
					text={fateText(fate, practice, treated)}
				/>
				{person.rescuer && <Text size="small" color={GOLD} text="Carried a teammate to safety" />}
			</Beside>
			{fallen && (
				<Text size="small" text={revivalText(deadline > now ? localDeadline(deadline, now) : undefined)} />
			)}
			{treatable && (
				<Button
					text={`Treat ${firstName(person.name)} at the clinic`}
					onPress={() => desk?.send({ kind: "treat", id })}
				/>
			)}
		</Card>
	);
}

interface PeopleProps extends Placed {
	readonly title: string;
	readonly people: ReadonlyArray<Participant>;
	readonly practice?: boolean;
	readonly theirs?: boolean;
	readonly at: number;
	/** What to say when there was nobody. */
	readonly nobody: string;
}

function People({ title, people, practice = false, theirs = false, at, nobody, order }: PeopleProps) {
	return (
		<Stack order={order} gap={6}>
			<Text text={title} />
			{people.size() === 0 && <Text size="small" color={FADED} text={nobody} />}
			{people.map((person) => (
				<Person key={`Person${person.id}`} person={person} practice={practice} theirs={theirs} at={at} />
			))}
		</Stack>
	);
}

function Timeline({ log, order }: { readonly log: ReadonlyArray<LogLine> } & Placed) {
	const [shown, more] = useFolded(log, LOG_LINES);
	return (
		<Card order={order}>
			<Text text="What happened" />
			{log.size() === 0 && <Text size="small" color={FADED} text="A quiet one. Nothing worth writing down." />}
			{shown.map((line, index) => (
				<Beside
					key={`Moment${index}`}
					sideWidth={36}
					side={<Text size="small" color={FADED} text={clockText(line.at)} />}
				>
					<Text size="small" light={true} text={line.text} />
				</Beside>
			))}
			{more}
		</Card>
	);
}

function ThankYou({ keepsake, order }: { readonly keepsake: Keepsake } & Placed) {
	return (
		<Card order={order} edge={GOLD}>
			<Text text="A thank-you from the neighborhood" color={GOLD} />
			<Text size="small" light={true} text={`"${keepsake.note}"`} />
			<Text size="small" color={FADED} text={keepsake.sender} />
			<Text size="small" text={giftTitle(keepsake)} />
		</Card>
	);
}

/** Both scores. The collection is the defenders' own business, so attackers are not told about it. */
function Strengths({ report, order }: { readonly report: RaidReport } & Placed) {
	const { attackStrength, districtStrength } = report;
	const defending = report.role === "defender";
	return (
		<Card order={order}>
			<Text text="How you compared" />
			<Text
				size="small"
				text={
					defending
						? `Their crew ${attackStrength} · Your family ${districtStrength}`
						: `Your crew ${attackStrength} · Their family ${districtStrength}`
				}
			/>
			{defending && <Text size="small" light={true} text={collectionText(report)} />}
		</Card>
	);
}

function Money({ report, order }: { readonly report: RaidReport } & Placed) {
	const goods = goodsLines(report);
	const defending = report.role === "defender";
	return (
		<Card order={order} gap={6}>
			<Text text="Cash" />
			<Figures lines={moneyLines(report)} />
			<Text text={defending ? "Other goods lost" : "Other goods taken"} />
			{goods.size() === 0 && <Text size="small" color={FADED} text="Nothing" />}
			<Figures lines={goods} />
			{goods.size() > 0 && (
				<Text size="small" light={true} color={FADED} text="Values are estimates, and not part of the cash." />
			)}
			{shotsLine(report) !== undefined && <Text size="small" light={true} text={shotsLine(report)!} />}
			{report.recovered > 0 && (
				<Text
					size="small"
					text={`${defending ? "You" : "They"} put ${plural(report.recovered, "stolen thing")} back`}
				/>
			)}
		</Card>
	);
}

function raidParts(report: RaidReport, width: number, now: number): Items {
	const { role, won, keepsake, revengeUntil, at } = report;
	const { title, reason } = verdictOf(report);
	const defending = role === "defender";
	return [
		<Text key="Title" size="title" color={won ? GOLD : WARNING} text={title} />,
		<Text key="Reason" text={reason} />,
		revengeUntil !== undefined && revengeUntil > now && (
			<Text
				key="Revenge"
				size="small"
				color={GOLD}
				text={`You can take revenge until ${localDeadline(revengeUntil, now)}`}
			/>
		),
		defending && report.revenge && (
			<Text key="Settled" size="small" color={FADED} text="This was their revenge, so it ends here." />
		),
		<Columns key="Results" width={width} count={2}>
			<Money report={report} />
			<People
				title="Your people"
				people={defending ? report.guards : report.attackers}
				at={at}
				nobody={defending ? "Nobody was on guard." : "You went alone."}
			/>
		</Columns>,
		defending && keepsake !== undefined && <ThankYou key="ThankYou" keepsake={keepsake} />,
		<Strengths key="Strengths" report={report} />,
		<Timeline key="Timeline" log={report.log} />,
	];
}

/** Trying out a friend's plan instead of one's own. */
function isFriendly({ attackerId, defenderId }: RaidOutcome): boolean {
	return attackerId !== defenderId;
}

function practiceParts(outcome: RaidOutcome, width: number): Items {
	const friendly = isFriendly(outcome);
	return [
		<Text key="Title" size="title" text="Practice is over" />,
		<Text key="Reason" text={practiceText(outcome, friendly ? outcome.defenderName : undefined)} />,
		<Card key="Copies" color={RAISED}>
			<Text size="small" text="Nothing changed. Everything you saw was a copy, and nobody was really hurt." />
		</Card>,
		<Columns key="People" width={width} count={2}>
			<People
				title="Attacking"
				people={outcome.attackers}
				practice={true}
				at={outcome.at}
				nobody="You went alone."
			/>
			<People
				title="On guard"
				people={outcome.guards}
				practice={true}
				theirs={friendly}
				at={outcome.at}
				nobody="Nobody was on guard."
			/>
		</Columns>,
		<Timeline key="Timeline" log={outcome.log} />,
	];
}

export function RaidReportScreen({ news, onClose }: RaidReportProps) {
	const { compact, pad, screen } = useSizes();
	const now = useNow(false);
	const inner = math.min(compact ? WIDTH : WIDTH * 1.2, screen.X - 24) - pad * 2 - 10;
	const report = "practice" in news ? undefined : news;
	const editable = report === undefined ? !isFriendly(news) : report.role === "defender";
	const revenge = report?.revengeUntil !== undefined && report.revengeUntil > now;
	const buttons = 1 + (editable ? 1 : 0) + (revenge ? 1 : 0);
	return (
		<Dialog
			width={WIDTH}
			edge={report === undefined ? RAISED : report.won ? GOLD : WARNING}
			footer={
				<Columns width={inner} count={buttons}>
					{editable && <Button key="Edit" text="Edit the defense" onPress={() => onClose("district")} />}
					{revenge && <Button key="Revenge" text="Take revenge" onPress={() => onClose("raid")} />}
					<Button key="Done" kind="primary" text="Done" onPress={() => onClose()} />
				</Columns>
			}
		>
			{report !== undefined ? raidParts(report, inner, now) : practiceParts(news, inner)}
		</Dialog>
	);
}
