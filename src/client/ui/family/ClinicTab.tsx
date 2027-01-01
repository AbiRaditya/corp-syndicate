/** Who is recovering, how long it takes, and the clinic's one treatment. */

import React from "@rbxts/react";
import { TabId, useDesk, useKept } from "client/ui/family/desk";
import { familyViews } from "client/ui/family/familyViews";
import { Button, Card, Heading, Kicker, Note, Rule, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Bar, NowAndThen } from "client/ui/family/facts";
import { Pick } from "client/ui/family/Pick";
import { Face, picture } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { treat } from "shared/family/familyRules";
import { firstName, plural, whyNot } from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";

/** What to do about it when the clinic cannot help. */
function remedy(patient: Recruit, why: string): string {
	if (patient.revived === true) return `${why}. Both operations have to pass.`;
	return patient.injury < 2 ? "The last operation of a recovery can't be skipped" : why;
}

export function ClinicTab() {
	const { view, send, start, place, goTo } = useDesk();
	const { compact } = useSizes();
	const { state, spendable } = view;
	const patients = state.recruits.filter((each) => each.fellAt === undefined && each.injury > 0);
	const [picked, pick] = useKept("patient", (place.about as number | undefined) ?? 0);
	const patient = patients.find((each) => each.id === picked) ?? patients[0];
	const why = patient && whyNot(state, spendable, (copy) => treat(copy, patient.id));
	const size = compact ? 48 : 76;
	const built = state.built.clinic === true;
	return (
		<Page
			kicker="Family / Clinic"
			title="Recovery"
			views={familyViews(state)}
			view="clinic"
			onView={(id) => start(id as TabId)}
			why={patient !== undefined && why !== undefined ? remedy(patient, why) : undefined}
			right={
				built
					? patient !== undefined && (
							<Button
								kind="main"
								sends={true}
								text={`Treat ${firstName(patient.name)} · Free`}
								disabled={why !== undefined}
								width="text"
								onPress={() => send({ kind: "treat", id: patient.id })}
							/>
						)
					: [
							<Button
								key="Build"
								text="See the clinic project"
								width="text"
								onPress={() => goTo("district", "clinic")}
							/>,
						]
			}
		>
			{patient === undefined ? (
				<Side key="Empty">
					<Card shade="panel">
						<Heading text="Everybody is on their feet" />
						<Button text="Rescue drill" width="text" onPress={() => send({ kind: "drill" })} />
						<Note
							text={
								state.treatment
									? "One treatment is ready for whoever needs it next."
									: "The clinic is ready again after your next operation."
							}
						/>
					</Card>
				</Side>
			) : (
				<Split key="Patients" shares={[0.54, 0.46]}>
					<Side>
						{patients.map((each) => (
							<Pick
								key={`Patient${each.id}`}
								title={each.name}
								note={`${each.revived === true ? "Revived" : "Injured"} · misses ${plural(each.injury, "operation")}`}
								value={each.injury >= 2 && each.revived !== true ? "Can treat" : "Resting"}
								valueTone={each.injury >= 2 && each.revived !== true ? "good" : "faded"}
								picked={each === patient}
								sideWidth={size}
								side={<Face name={each.name} look={each.look} person={picture(each)} size={size} />}
								onPress={() => pick(each.id)}
							/>
						))}
						<Note text="Every operation you finish brings each of them one closer. They return to reserve." />
					</Side>
					<Side on="panel" gap={8}>
						<Kicker text={built ? "Free / Treatment room" : "No clinic yet"} />
						<Heading text={`Treat ${firstName(patient.name)}`} size="title" />
						<NowAndThen
							now={["Now", `${patient.injury} left`]}
							after={["With care", `${math.max(1, patient.injury - 1)} left`]}
						/>
						<Bar share={1 / math.max(1, patient.injury)} />
						<Rule />
						<Text
							size="small"
							text={
								state.works.extra === true && !state.treatment
									? "Ringside care gives you one extra treatment on this report."
									: "One treatment between operations. Finish an operation to refill it."
							}
						/>
						{patient.revived === true && (
							<Text
								size="small"
								tone="bad"
								text="Somebody who was brought back needs both operations. Treatment can't shorten it."
							/>
						)}
					</Side>
				</Split>
			)}
		</Page>
	);
}
