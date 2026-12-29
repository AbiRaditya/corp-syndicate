/** The pool hall phone: who is calling, who would go, and who would be left at home. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Columns, Face, Placed, Scroll, Stack, Text, picture } from "client/ui/family/kit";
import { FADED, GOLD, LIGHT, useSizes, WARNING } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { REVIVE_COST } from "shared/family/familyRules";
import {
	expectedIncome,
	firstName,
	going,
	guarding,
	HIGH_RISK_LABEL,
	listNames,
	plural,
	assignmentTitle,
} from "shared/family/familyText";
import { bondLine, pairIdea } from "shared/family/home/bonds";
import { Recruit } from "shared/family/familyTypes";
import { JobId, JOBS, JobVersion } from "shared/jobs/catalog";
import { choices } from "shared/jobs/rotation";
import { board, clues, jobLocks } from "shared/jobs/unlocks";

function Member({ recruit, order }: { readonly recruit: Recruit } & Placed) {
	const { title, text } = SPECIALTIES[recruit.specialty];
	return (
		<Beside
			order={order}
			sideWidth={36}
			side={<Face name={recruit.name} look={recruit.look} person={picture(recruit)} size={36} />}
		>
			<Text size="small" text={`${firstName(recruit.name)} · ${title}`} />
			<Text size="small" light={true} color={FADED} text={text} />
		</Beside>
	);
}

function Lineup({ order }: Placed) {
	const { gap } = useSizes();
	const { state } = useDesk().view;
	const crew = going(state);
	const guards = guarding(state);
	return (
		<Stack order={order} gap={gap}>
			<Card gap={8}>
				<Text text="Going with you" />
				{crew.map((each) => (
					<Member key={`Going${each.id}`} recruit={each} />
				))}
				{crew.size() === 0 && <Text size="small" color={FADED} text="Nobody. Every job can be done alone." />}
			</Card>
			<Card gap={8}>
				<Text text="Left on guard" />
				{guards.map((each) => (
					<Member key={`Guard${each.id}`} recruit={each} />
				))}
				{guards.size() === 0 && (
					<Text size="small" color={WARNING} text="Nobody. Your district has no guards." />
				)}
			</Card>
		</Stack>
	);
}

/** After the first run: any version again, or let the caller decide. */
function ReturnCalls({ job, order }: { readonly job: JobId } & Placed) {
	const { view, send, ask } = useDesk();
	const { retry } = view.state.calls[job] ?? {};
	const versions = choices(view.state, job);
	const pick = ({ id, title, pitch }: JobVersion) =>
		ask({
			title,
			lines: [`“${pitch}”`],
			yes: "Take the job",
			no: "Not now",
			request: { kind: "job", job, version: id },
		});
	return (
		<Stack order={order} gap={6}>
			{retry !== undefined && (
				<Button text="Try the same setup again" onPress={() => send({ kind: "job", job, version: "retry" })} />
			)}
			<Button
				kind="primary"
				text={versions.size() > 1 ? "Surprise me" : `Start ${JOBS[job].title}`}
				onPress={() => send({ kind: "job", job })}
			/>
			{versions.size() > 1 &&
				versions.map((each) => (
					<Button key={each.id} kind="outline" text={each.title} onPress={() => pick(each)} />
				))}
		</Stack>
	);
}

function Contract({ job, order }: { readonly job: JobId } & Placed) {
	const { view, send, ask } = useDesk();
	const { state } = view;
	const { title, caller, minutes, pay, exit, helps, highRisk = false, coop = false, versions } = JOBS[job];
	const locks = jobLocks(state, job);
	const locked = locks.size() > 0;
	const income = expectedIncome(state, minutes);
	const crew = going(state);
	const payout = `${money(pay.cash)} and ${crateCount(pay.crates)}`;
	const cleared = state.cleared[job] === true;
	const startRisky = () =>
		ask({
			title: `Start ${title}?`,
			label: HIGH_RISK_LABEL,
			lines: [
				crew.size() > 0 ? `Going with you: ${listNames(crew.map((each) => each.name))}` : "You're going alone.",
				`If you leave someone behind, you have ${HIGH_RISK_LABEL.split(" · ")[1].split(" to ")[0]} of real time to bring them back for ${money(REVIVE_COST)}. Being offline doesn't pause it.`,
			],
			yes: `Start ${title}`,
			no: "Not now",
			request: { kind: "job", job },
		});
	return (
		<Card order={order} gap={5} edge={highRisk ? WARNING : undefined}>
			<Text size="title" text={title} color={locked ? FADED : LIGHT} />
			<Text size="small" color={FADED} text={`On the phone: ${caller}`} />
			{highRisk && <Text size="small" color={WARNING} text={HIGH_RISK_LABEL} />}
			{!locked && !cleared && versions[0].pitch !== "" && (
				<Text size="small" light={true} text={`“${versions[0].pitch}”`} />
			)}
			<Text size="small" color={GOLD} text={highRisk ? `Pays ${payout} for each case` : `Pays ${payout}`} />
			<Text
				size="small"
				text={`${plural(minutes, "minute")} · Managers bring in ${income > 0 ? money(income) : "nothing"}`}
			/>
			<Text size="small" text={`Ends at: ${exit}`} />
			<Text size="small" text={`Good to have along: ${SPECIALTIES[helps].title}`} />
			{locks.map((lock, index) => (
				<Text key={`Lock${index}`} size="small" color={WARNING} text={lock} />
			))}
			{locked && <Button text="Not yet" disabled={true} onPress={() => {}} />}
			{!locked && coop && (
				<Text size="small" color={GOLD} text="Tap another Boss's car on the Strip to invite them" />
			)}
			{!locked && !coop && cleared && !highRisk && <ReturnCalls job={job} />}
			{!locked && !coop && (!cleared || highRisk) && (
				<Button
					kind="primary"
					text={`Start ${title}`}
					onPress={highRisk ? startRisky : () => send({ kind: "job", job })}
				/>
			)}
		</Card>
	);
}

/** Two people who do better side by side. Only an idea: the Boss sends whoever they like. */
function PairIdea({ order }: Placed) {
	const { view, send } = useDesk();
	const { state } = view;
	const idea = pairIdea(state);
	if (idea === undefined) return undefined;
	const names = listNames(idea.map((each) => each.name));
	const leaving = idea.filter((each) => each.assignment !== "field" && each.assignment !== "reserve");
	return (
		<Card order={order} gap={6}>
			<Text text={`${names} know each other's moves`} />
			<Text size="small" light={true} color={FADED} text={bondLine(state, idea[0], idea[1]) ?? ""} />
			{leaving.map((each) => (
				<Text
					key={`Leaves${each.id}`}
					size="small"
					color={WARNING}
					text={`${firstName(each.name)} would leave ${assignmentTitle(each.assignment).lower()}`}
				/>
			))}
			<Button text="Bring the pair" onPress={() => send({ kind: "bring", ids: idea.map((each) => each.id) })} />
		</Card>
	);
}

/** Lies open on the pool table: what the calls have turned up so far. */
function ReceiptBook({ order }: Placed) {
	const found = clues(useDesk().view.state);
	if (found.size() === 0) return undefined;
	return (
		<Card order={order} gap={6}>
			<Text text="Receipt book" />
			{found.map((clue, index) => (
				<Text key={`Clue${index}`} size="small" light={true} text={clue} />
			))}
		</Card>
	);
}

export function JobsTab() {
	const { view } = useDesk();
	const { width, gap } = useSizes();
	return (
		<Scroll>
			<Columns width={width} count={2} shares={[0.58, 0.42]}>
				<Stack gap={gap}>
					{board(view.state.everything).map((job) => (
						<Contract key={job} job={job} />
					))}
				</Stack>
				<Stack gap={gap}>
					<Lineup />
					<PairIdea />
					<ReceiptBook />
				</Stack>
			</Columns>
		</Scroll>
	);
}
