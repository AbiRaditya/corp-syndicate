/** The contracts on offer, who would go, and who would be left at home. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Columns, Face, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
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
	jobLocks,
	listNames,
	plural,
} from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { JobId, JOBS } from "shared/family/operations";

const ORDER: ReadonlyArray<JobId> = ["payroll", "pickup"];

function Member({ recruit, order }: { readonly recruit: Recruit } & Placed) {
	const { title, text } = SPECIALTIES[recruit.specialty];
	return (
		<Beside order={order} sideWidth={36} side={<Face name={recruit.name} look={recruit.look} size={36} />}>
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
				{crew.size() === 0 && (
					<Text size="small" color={FADED} text="Nobody. You can still do a Payroll Run on your own." />
				)}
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

function Contract({ job, order }: { readonly job: JobId } & Placed) {
	const { view, send, ask } = useDesk();
	const { state } = view;
	const { title, text, minutes, pay, highRisk } = JOBS[job];
	const locks = jobLocks(state, job);
	const locked = locks.size() > 0;
	const income = expectedIncome(state, minutes);
	const crew = going(state);
	const payout = `${money(pay.cash)} and ${crateCount(pay.crates)}`;
	const start = () => {
		if (!highRisk) {
			send({ kind: "job", job });
			return;
		}
		ask({
			title: `Start ${title}?`,
			label: HIGH_RISK_LABEL,
			lines: [
				`${text}.`,
				crew.size() > 0 ? `Going with you: ${listNames(crew.map((each) => each.name))}` : "You're going alone.",
				`If you leave someone behind, you have ${HIGH_RISK_LABEL.split(" · ")[1].split(" to ")[0]} of real time to bring them back for ${money(REVIVE_COST)}. Being offline doesn't pause it.`,
			],
			yes: `Start ${title}`,
			no: "Not now",
			request: { kind: "job", job },
		});
	};
	return (
		<Card order={order} gap={5} edge={highRisk ? WARNING : undefined}>
			<Text size="title" text={title} color={locked ? FADED : LIGHT} />
			{highRisk && <Text size="small" color={WARNING} text={HIGH_RISK_LABEL} />}
			<Text size="small" light={true} text={`${text}.`} />
			<Text size="small" color={GOLD} text={highRisk ? `Pays ${payout} for each case` : `Pays ${payout}`} />
			<Text
				size="small"
				text={`${plural(minutes, "minute")} · Managers bring in ${income > 0 ? money(income) : "nothing"}`}
			/>
			{locks.map((lock, index) => (
				<Text key={`Lock${index}`} size="small" color={WARNING} text={lock} />
			))}
			<Button kind="primary" text={locked ? "Locked" : `Start ${title}`} disabled={locked} onPress={start} />
		</Card>
	);
}

export function JobsTab() {
	const { width, gap } = useSizes();
	return (
		<Scroll>
			<Columns width={width} count={2} shares={[0.58, 0.42]}>
				<Stack gap={gap}>
					{ORDER.map((job) => (
						<Contract key={job} job={job} />
					))}
				</Stack>
				<Lineup />
			</Columns>
		</Scroll>
	);
}
