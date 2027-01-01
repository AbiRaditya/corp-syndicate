/** What will change when the next operation is won, before anybody leaves. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import type { BoardPage } from "client/ui/family/DistrictTab";
import { Button, Heading, Kicker, Note, Rule, Stack, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row, Steps } from "client/ui/family/facts";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { money } from "client/world";
import { isPath } from "shared/campaign/next";
import { PATH_LIST, PATHS } from "shared/campaign/paths";
import { assignedTo, holdsDistrict, incomeFor, rateOf, VETERAN_LEVEL } from "shared/family/familyRules";
import { firstName, going, listNames, plural } from "shared/family/familyText";
import { coverText } from "shared/family/moves";
import { AGREEMENTS, projectTitle, workAhead } from "shared/family/projects";
import { JOBS } from "shared/jobs/catalog";

export function NextView({ page }: { readonly page: BoardPage }) {
	const { view, send, start } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const { works } = state;
	const staffed = assignedTo(state, "garage").size() > 0;
	const ahead = workAhead(state, true, staffed);
	const managers = [...assignedTo(state, "pool hall"), ...assignedTo(state, "garage")];
	const [lead] = assignedTo(state, "lead");
	const healing = state.recruits.filter((each) => each.fellAt === undefined && each.injury > 0);
	const lesson = assignedTo(state, "training");
	const mentor = lesson.find((each) => each.level >= VETERAN_LEVEL);
	const rookie = lesson.find((each) => each.level === 1);
	const crew = going(state);
	const { minutes } = JOBS.payroll;
	return (
		<Page
			{...page}
			kicker="District / If the next job is won"
			title="Next operation"
			note={coverText(state)}
			right={<Button kind="main" text="Out tonight" width="text" onPress={() => start("night")} />}
		>
			<Split shares={[0.5, 0.5]}>
				<Side keep="next" gap={compact ? 6 : 10}>
					<Pick
						title="Going out"
						note={crew.size() > 0 ? `You, ${listNames(crew.map((each) => each.name))}` : "You go alone"}
						value={`${crew.size()} of 2`}
						slim={compact}
						onPress={() => page.onView("people")}
					/>
					<Pick
						title="Project lead"
						note={
							lead !== undefined
								? `${firstName(lead.name)} on ${works.lead === "contacts" ? "contacts" : "construction"}`
								: "Nobody. A lead adds one more work"
						}
						value={lead !== undefined ? "Ready" : "Empty"}
						valueTone={lead !== undefined ? "good" : "faded"}
						slim={compact}
						onPress={() => page.onView("people")}
					/>
					<Pick
						title="Switchboard"
						note={works.line !== undefined ? AGREEMENTS[works.line].text : "No agreement is connected"}
						value={works.line !== undefined ? "On" : "Off"}
						valueTone={works.line !== undefined ? "good" : "faded"}
						slim={compact}
						onPress={() => page.onView("contacts")}
					/>
					{holdsDistrict(state) && (
						<Stack gap={4}>
							<Kicker text="What matters to you now" />
							<Choice
								count={1}
								options={PATH_LIST.map((id) => ({ id, title: PATHS[id].title }))}
								picked={isPath(state.pinned) ? [state.pinned] : []}
								onPick={(goal) => send({ kind: "goal", goal })}
							/>
						</Stack>
					)}
					{(["construction", "contacts"] as const).map((queue) => {
						const pinned = works.pins[queue];
						if (pinned === undefined) return false;
						return (
							<Note
								key={queue}
								text={`Pinned after that: ${projectTitle(state, pinned)}. It reserves nothing.`}
							/>
						);
					})}
				</Side>
				<Side on="panel" gap={compact ? 5 : 8}>
					<Kicker text="Result preview" />
					<Heading text="On a win" size="title" />
					{ahead.map((work) => (
						<Stack key={work.queue} gap={4}>
							<Row
								label={work.title}
								value={
									work.finishes
										? "Finished"
										: `+${work.adds}, ${work.project.done + work.adds} of ${work.need}`
								}
								tone="good"
								bare={true}
							/>
							<Steps done={work.project.done} need={work.need} adds={work.adds} />
						</Stack>
					))}
					{ahead.size() === 0 && <Text size="small" text="No project is under way, so no work is done." />}
					{managers.map((each) => (
						<Row
							key={`Manager${each.id}`}
							label={`${firstName(each.name)}, every 2 minutes`}
							value={`+${money(incomeFor(rateOf(each), minutes))}`}
						/>
					))}
					{mentor !== undefined && rookie !== undefined && (
						<Row
							label={`${firstName(mentor.name)} trains ${firstName(rookie.name)}`}
							value="Level 2"
							tone="good"
						/>
					)}
					{healing.map((each) => (
						<Row
							key={`Healing${each.id}`}
							label={firstName(each.name)}
							value={each.injury === 1 ? "Fit again" : `Misses ${each.injury - 1} more`}
							tone={each.injury === 1 ? "good" : "text"}
						/>
					))}
					{state.built.clinic === true && !state.treatment && (
						<Row label="Clinic" value="Ready again" tone="good" />
					)}
					{state.freeHires === 0 && (
						<Row
							label="New faces"
							value={
								state.sinceCandidates >= 1
									? "Come by"
									: `After ${plural(2 - state.sinceCandidates, "win")}`
							}
						/>
					)}
					<Rule />
					<Note text="Losing costs the lead their turn. The work already done stays." />
				</Side>
			</Split>
		</Page>
	);
}
