/** The back room: who needs the Boss, what can be done next, and the family on the wall. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk } from "client/ui/family/desk";
import { Button, Card, Heading, Kicker, Note, Scroll, Stack, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { PoolTable, Wall } from "client/ui/family/Hall";
import { useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { isPath } from "shared/campaign/next";
import { PATH_LIST, PATHS } from "shared/campaign/paths";
import { perkChoice } from "shared/family/crewTraits";
import { AREAS, areasHeld, capacity, holdsDistrict } from "shared/family/familyRules";
import { countdown, plural, reviveSecondsLeft } from "shared/family/familyText";
import { FamilyState } from "shared/family/familyTypes";
import { familyTitle } from "shared/family/house";
import { Lead, leadsOf } from "shared/family/leads";
import { projectTitle, workOf } from "shared/family/projects";
import { board, jobLocks } from "shared/jobs/unlocks";

/** "$300" and "Free" fit beside a title. A sentence does not. */
const SHORT_REWARD = 8;

/** What the wall, the board and the phone would say if somebody asked. */
function wallText(state: FamilyState): string {
	const waiting = state.recruits.filter(
		(each) => each.fellAt === undefined && (perkChoice(each) !== undefined || each.points > 0),
	);
	const promotions = waiting.size() > 0 ? ` · ${plural(waiting.size(), "promotion")} ready` : "";
	return `${state.recruits.size()} of ${capacity(state)} seats${promotions}`;
}

function boardText(state: FamilyState): string {
	const { construction } = state.works;
	if (construction === undefined) return "The builders are free";
	return `${projectTitle(state, construction.what)}: ${construction.done} of ${workOf(state, construction.what)}`;
}

function phoneText(state: FamilyState): string {
	const open = board(state.everything).filter((job) => jobLocks(state, job).size() === 0);
	const fresh = open.filter((job) => state.cleared[job] !== true).size();
	return fresh > 0 ? `${plural(open.size(), "caller")} · ${fresh} new` : `${plural(open.size(), "caller")} waiting`;
}

/** One lead, as plain data. Following it opens a screen, or asks the server for the scene. */
export function LeadCard({
	lead,
	main,
	order,
}: {
	readonly lead: Lead;
	readonly main: boolean;
	readonly order?: number;
}) {
	const { goTo, send, view } = useDesk();
	const { compact } = useSizes();
	const now = useNow(lead.urgent === true);
	const { title, text, reward, action, screen, about, request, urgent, locked } = lead;
	const fallen = urgent === true ? view.state.recruits.find((each) => each.fellAt !== undefined) : undefined;
	const left = fallen !== undefined ? reviveSecondsLeft(fallen, now) : undefined;
	const follow = () => (request !== undefined ? send(request) : goTo(screen, about));
	const kicker =
		left !== undefined ? `Time left / ${countdown(left)}` : main ? "Your next move" : "Or, if you'd rather";
	const priced = reward !== undefined && reward.size() <= SHORT_REWARD;
	if (!main) {
		return (
			<Stack order={order} gap={3}>
				<Kicker text={kicker} tone="faded" />
				<Pick
					title={title}
					note={compact ? undefined : text}
					value={priced ? reward : undefined}
					slim={compact}
					onPress={follow}
				/>
			</Stack>
		);
	}
	return (
		<Card order={order} shade={urgent === true ? "warning" : "picked"} gap={compact ? 3 : 7}>
			<Kicker text={kicker} />
			<Heading text={title} size="title" />
			<Text text={text} size="small" />
			{reward !== undefined && !compact && <Text text={reward} face="strong" size="small" tone="accent" />}
			<Button kind="main" text={action} why={locked} sends={request !== undefined} onPress={follow} />
		</Card>
	);
}

export function HomeTab() {
	const { view, start, goTo, close, send } = useDesk();
	const { compact } = useSizes();
	const { state, saved } = view;
	const { main, other } = leadsOf(state);
	const raids = holdsDistrict(state);
	return (
		<Page
			kicker={`${familyTitle(state)} / ${areasHeld(state)} of ${AREAS.size()} areas`}
			title="The back room"
			noBack={true}
			left={[
				!compact && <Button key="Street" text="Back to the street" width="text" onPress={close} />,
				<Button key="Settings" text="Settings" width="text" onPress={() => goTo("settings")} />,
				compact && <Button key="Raids" text="Raids" width="text" onPress={() => start("raid")} />,
				compact && <Button key="Strip" text="The Strip" width="text" onPress={() => start("strip")} />,
			]}
			right={[
				<Button
					key="Roster"
					text={compact ? "Family" : "Open roster"}
					width="text"
					onPress={() => start("family")}
				/>,
				<Button key="Job" text="Choose a job" width="text" onPress={() => start("jobs")} />,
			]}
			why={saved ? undefined : "This place can't save your progress"}
		>
			<frame key="List" Size={UDim2.fromScale(compact ? 0.45 : 0.42, 1)} BackgroundTransparency={1}>
				<Scroll keep="home">
					<LeadCard lead={main} main={true} />
					{other !== undefined && <LeadCard lead={other} main={false} />}
					{raids && (
						<Stack gap={3}>
							<Kicker text="What matters to you now" tone="faded" />
							<Choice
								count={1}
								options={PATH_LIST.map((id) => ({ id, title: PATHS[id].title }))}
								picked={isPath(state.pinned) ? [state.pinned] : []}
								onPick={(goal) => send({ kind: "goal", goal })}
							/>
						</Stack>
					)}
					{state.house === undefined && state.opened && (
						<Pick
							title="Name the family"
							note="Pick a name and two colors"
							slim={true}
							onPress={() => goTo("house")}
						/>
					)}
					<Pick title="Portrait wall" note={wallText(state)} slim={compact} onPress={() => start("family")} />
					<Pick
						title="District board"
						note={boardText(state)}
						slim={compact}
						onPress={() => start("district")}
					/>
					{!compact && <Pick title="The phone" note={phoneText(state)} onPress={() => start("jobs")} />}
					{!compact && (
						<Pick
							title="Raid board"
							note={raids ? "See who can be raided" : `Opens with all ${AREAS.size()} areas`}
							onPress={() => start("raid")}
						/>
					)}
					{state.opened && (
						<Pick
							title="Rescue drill"
							note="A free rehearsal. Nobody gets hurt"
							slim={true}
							onPress={() => send({ kind: "drill" })}
						/>
					)}
					{!state.opened && <Note text={state.sharedMemory} />}
				</Scroll>
			</frame>
			<frame
				key="Hall"
				AnchorPoint={new Vector2(1, 0)}
				Position={UDim2.fromScale(1, 0)}
				Size={UDim2.fromScale(compact ? 0.53 : 0.55, 1)}
				BackgroundTransparency={1}
			>
				<Wall />
				<PoolTable />
			</frame>
		</Page>
	);
}
