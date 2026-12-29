/** The last look before leaving: who comes, who stays home, and what the job is worth with this crew. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import { RETRY, SURPRISE } from "client/ui/family/JobsTab";
import { Beside, Button, Card, Heading, Kicker, Note, Placed, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { SPECIALTIES, statsOf } from "shared/family/crewTraits";
import { assignedTo, incomeFor, isHealthy, LIMITS, rateOf, REVIVE_COST } from "shared/family/familyRules";
import { expectedIncome, firstName, going, HIGH_RISK_LABEL, listNames, plural } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { bondLine, pairIdea } from "shared/family/home/bonds";
import { coverText, previewMove } from "shared/family/moves";
import { WALLET_PER_MINUTE } from "shared/family/operations";
import { HABIT_INFO, historyOf, LIMIT_INFO, limitWarning } from "shared/family/people/history";
import { workAhead } from "shared/family/projects";
import { JobId, JOBS } from "shared/jobs/catalog";
import { jobLocks } from "shared/jobs/unlocks";

interface SeatProps extends Placed {
	readonly recruit: Recruit;
	readonly coming: boolean;
	readonly note: string;
	readonly bad?: boolean;
}

function Seat({ recruit, coming, note, bad, order }: SeatProps) {
	const { send } = useDesk();
	const { compact } = useSizes();
	const size = compact ? 42 : 64;
	return (
		<Card order={order} shade={coming ? "panel" : "quiet"}>
			<Beside
				after={true}
				sideWidth={compact ? 84 : 122}
				side={
					<Button
						text={coming ? "Remove" : "Bring"}
						sends={true}
						onPress={() => send({ kind: "assign", id: recruit.id, to: coming ? "reserve" : "field" })}
					/>
				}
			>
				<Beside
					sideWidth={size}
					side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={size} />}
				>
					<Heading text={`${firstName(recruit.name)} · ${SPECIALTIES[recruit.specialty].title}`} />
					<Note text={note} tone={bad === true ? "bad" : "faded"} />
				</Beside>
			</Beside>
		</Card>
	);
}

/** What to know about somebody who comes along: what they do, their habit, and what an old injury costs. */
function goingNote(recruit: Recruit): string {
	const { active, limit } = historyOf(recruit);
	const parts = [SPECIALTIES[recruit.specialty].text];
	if (active !== undefined) parts.push(HABIT_INFO[active].title);
	if (limit?.kind === "wrist")
		parts.push("%s, %.2f s pickup".format(LIMIT_INFO.wrist.title, statsOf(recruit).pickupSeconds));
	else if (limit !== undefined) parts.push(LIMIT_INFO[limit.kind].title);
	return parts.join(" · ");
}

/** Two people who do better side by side. Only an idea: the Boss sends whoever they like. */
function PairIdea({ order }: Placed) {
	const { view, send } = useDesk();
	const { state } = view;
	const idea = pairIdea(state);
	if (idea === undefined) return undefined;
	const leaving = idea.mapFiltered((each) =>
		each.assignment !== "field" ? previewMove(state, each, "field").givesUp : undefined,
	);
	return (
		<Card order={order} gap={5}>
			<Text face="strong" text={`${listNames(idea.map((each) => each.name))} know each other's moves`} />
			<Note text={bondLine(state, idea[0], idea[1]) ?? ""} />
			{leaving.map((line) => (
				<Text key={line} size="small" tone="bad" text={line} />
			))}
			<Button
				text="Bring the pair"
				sends={true}
				onPress={() => send({ kind: "bring", ids: idea.map((each) => each.id) })}
			/>
		</Card>
	);
}

export function CrewTab() {
	const { view, send, ask, goTo, place, waiting } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const job = place.about as JobId;
	const { title, minutes, pay, exit, highRisk = false } = JOBS[job];
	const [version] = useKept(`version ${job}`, SURPRISE);
	const crew = going(state);
	// Leaving somebody at home is one request each, so going alone asks again after every answer.
	const [solo, setSolo] = useState(false);
	useEffect(() => {
		if (!solo || waiting) return;
		const [first] = crew;
		if (first === undefined) setSolo(false);
		else send({ kind: "assign", id: first.id, to: "reserve" });
	}, [solo, waiting, crew.size()]);
	const home = state.recruits.filter((each) => isHealthy(each) && each.assignment !== "field");
	const income = expectedIncome(state, minutes);
	const managers = [...assignedTo(state, "pool hall"), ...assignedTo(state, "garage")];
	const works = workAhead(state, true, assignedTo(state, "garage").size() > 0);
	const [lock] = jobLocks(state, job);
	const cleared = state.cleared[job] === true;
	const request = {
		kind: "job",
		job,
		version: !cleared || version === SURPRISE ? undefined : version,
	} as const;
	const start = () => {
		if (!highRisk) {
			send(request);
			return;
		}
		ask({
			title: `Start ${title}?`,
			label: HIGH_RISK_LABEL,
			lines: [
				crew.size() > 0 ? `Going with you: ${listNames(crew.map((each) => each.name))}` : "You're going alone.",
				`If you leave someone behind, you have ${HIGH_RISK_LABEL.split(" · ")[1].split(" to ")[0]} of real time to bring them back for ${money(REVIVE_COST)}. Being offline doesn't pause it.`,
			],
			yes: `Start ${title}`,
			no: "Not now",
			request,
		});
	};
	return (
		<Page
			kicker={`${title} / ${plural(minutes, "minute")}`}
			title="Choose your crew"
			tag={
				compact
					? undefined
					: { text: highRisk ? HIGH_RISK_LABEL : "No deaths", tone: highRisk ? "bad" : "good" }
			}
			why={lock}
			left={
				crew.size() > 0 && (
					<Button text="Go solo" width="text" disabled={solo} sends={true} onPress={() => setSolo(true)} />
				)
			}
			right={[
				<Button key="Posts" text="All posts" width="text" onPress={() => goTo("district", "people")} />,
				<Button
					key="Start"
					kind="main"
					sends={true}
					width="text"
					text={version === RETRY ? "Try it again" : compact ? "Start the job" : `Start ${title}`}
					disabled={lock !== undefined}
					onPress={start}
				/>,
			]}
		>
			<Split shares={compact ? [0.55, 0.45] : [0.58, 0.42]}>
				<Side keep="crew" gap={compact ? 6 : 10}>
					<Kicker text={`Field crew / You and ${crew.size()} of ${LIMITS.field}`} />
					{crew.map((each) => (
						<Seat key={`Going${each.id}`} recruit={each} coming={true} note={goingNote(each)} />
					))}
					{crew.size() === 0 && <Note text="Nobody comes along. Every job can be done alone." />}
					<Text
						size="small"
						tone={assignedTo(state, "guard").size() < LIMITS.guard ? "bad" : "text"}
						text={coverText(state)}
					/>
					<Kicker text="At home" />
					{home.size() === 0 && <Note text="Nobody else is fit to go." />}
					{home.map((each) => {
						const { givesUp, replaces } = previewMove(state, each, "field");
						const cost = givesUp ?? "In reserve, nothing is given up";
						return (
							<Seat
								key={`Home${each.id}`}
								recruit={each}
								coming={false}
								note={replaces !== undefined ? `${cost}. ${replaces}` : cost}
								bad={givesUp !== undefined}
							/>
						);
					})}
					<PairIdea />
				</Side>
				<Side on="paper" gap={compact ? 5 : 8}>
					<Kicker text={exit} />
					<Heading text="Departure check" size={compact ? "heading" : "title"} />
					<Row
						label={highRisk ? "Payout for each case" : "Job payout"}
						value={`${money(pay.cash)} + ${crateCount(pay.crates)}`}
					/>
					{managers.map((each) => (
						<Row
							key={`Manager${each.id}`}
							label={`${firstName(each.name)} at the ${each.assignment}`}
							value={`+${money(incomeFor(rateOf(each), minutes))}`}
						/>
					))}
					{managers.size() === 0 && <Row label="Managers" value="Nobody earning" tone="bad" />}
					<Row label="Family total" value={money(pay.cash + income)} tone="good" sum={true} />
					<Row label="Your own cash" value={`+${money(minutes * WALLET_PER_MINUTE)}`} />
					{works.map((work) => (
						<Row
							key={work.queue}
							label={work.title}
							value={
								work.finishes
									? "Finished on a win"
									: `${work.project.done + work.adds} of ${work.need} on a win`
							}
							tone="good"
						/>
					))}
					<Kicker text={highRisk ? "Lethal risk" : "Injury risk"} />
					<Text
						size="small"
						tone={highRisk ? "bad" : "text"}
						text={
							highRisk
								? "Anyone left behind can die. Carry them to the car before you leave."
								: "Somebody who goes down misses two operations, or one if they are carried out."
						}
					/>
					{!highRisk &&
						crew.mapFiltered((each) => {
							const warning = limitWarning(each);
							if (warning === undefined) return undefined;
							return <Text key={`Limit${each.id}`} size="small" tone="bad" text={`${warning}.`} />;
						})}
				</Side>
			</Split>
		</Page>
	);
}
