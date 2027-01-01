/**
 * The dispatch desk. The city is the way to a job: a pin and its line in the list are the same thing. What it brings,
 * who comes along and the starter stay in sight, whatever else is being looked at.
 */

import React, { useEffect, useState } from "@rbxts/react";
import { CityMap } from "client/ui/family/CityMap";
import { useDesk, useKept } from "client/ui/family/desk";
import { Divider, Icon, Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Button, inOrder, Kicker, Link, Note, Placed, Quote, Scroll, Stack, Text } from "client/ui/family/kit";
import { useDeskArea } from "client/ui/family/Page";
import { Pick } from "client/ui/family/Pick";
import { FreeSeat, picture, Seat } from "client/ui/family/portrait";
import { BRASS, GAUGE, IVORY, useSizes } from "client/ui/family/theme";
import { IconName } from "client/ui/pictures";
import { crateCount, money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { assignedTo, isHealthy, LIMITS, REVIVE_COST, REVIVE_SECONDS } from "shared/family/familyRules";
import { expectedIncome, firstName, going, HIGH_RISK_LABEL, listNames } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";
import { bondLine, pairIdea } from "shared/family/home/bonds";
import { coverText } from "shared/family/moves";
import { WALLET_PER_MINUTE } from "shared/family/operations";
import { HABIT_INFO, historyOf, limitWarning } from "shared/family/people/history";
import { workAhead } from "shared/family/projects";
import { JobId, JOBS } from "shared/jobs/catalog";
import { choices, retryOf } from "shared/jobs/rotation";
import { board, clues, jobLocks } from "shared/jobs/unlocks";
import { JOB_PLACES, Pin } from "shared/ui/pins";

/** Let the caller decide, or the setup they failed. Anything else is a version's id. */
const SURPRISE = "surprise";
const RETRY = "retry";
/** As many as fit in the car beside the Boss. */
const SEATS = 2;

function versionsOf(state: FamilyState, job: JobId) {
	const versions = choices(state, job);
	const options = versions.map(({ id, title }) => ({ id, title }));
	if (versions.size() <= 1) return [];
	return [
		{ id: SURPRISE, title: "Surprise me" },
		...(retryOf(state, job) !== undefined ? [{ id: RETRY, title: "Same as last time" }] : []),
		...options,
	];
}

// ── The dispatch window ────────────────────────────────────────────────────

interface FactProps extends Placed {
	readonly icon: IconName;
	readonly text: string;
	readonly lit?: boolean;
}

/** One of the four things that decide whether to go. */
function Sign({ icon, text, lit = false, order }: FactProps) {
	const { compact, body } = useSizes();
	const size = compact ? 20 : 40;
	return (
		<frame LayoutOrder={order} Size={new UDim2(0.25, -1, 1, 0)} BackgroundTransparency={1}>
			<Icon
				name={icon}
				size={size}
				color={lit ? BRASS : IVORY}
				anchor={new Vector2(0.5, 0)}
				position={UDim2.fromScale(0.5, 0)}
			/>
			<textlabel
				key="Value"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, body + 4)}
				BackgroundTransparency={1}
				FontFace={GAUGE}
				Text={text}
				TextColor3={lit ? BRASS : IVORY}
				TextSize={compact ? 14 : body + 2}
			/>
		</frame>
	);
}

interface DispatchProps {
	readonly jobs: ReadonlyArray<JobId>;
	readonly job: JobId;
	readonly version: string;
	readonly onVersion: (id: string) => void;
	readonly onPick: (job: JobId) => void;
	readonly solo: boolean;
	readonly onSolo: () => void;
}

/** What is asked, what it brings, and everything else that is waiting. */
function DispatchWindow({ jobs, job, version, onVersion, onPick, solo, onSolo }: DispatchProps) {
	const { view, goTo } = useDesk();
	const { state } = view;
	const { compact, heading } = useSizes();
	const { title, caller, helps, minutes, pay, exit, highRisk = false, coop = false, versions } = JOBS[job];
	const locks = jobLocks(state, job);
	const options = versionsOf(state, job);
	const heard =
		versions.find((each) => each.id === version) ?? (state.cleared[job] === true ? undefined : versions[0]);
	const pitch =
		version === RETRY
			? "Same place, same trouble. Think you've got it this time?"
			: (heard?.pitch ?? "You know how this goes. I won't tell you which one it is.");
	const income = expectedIncome(state, minutes);
	const works = workAhead(state, true, assignedTo(state, "garage").size() > 0);
	const crew = going(state);
	const helper = crew.find((each) => each.specialty === helps);
	const specialty = SPECIALTIES[helps].title.lower();
	const article = specialty.match("^[aeiou]")[0] !== undefined ? "An" : "A";
	const [who] = caller.split(",");
	const warnings = [
		...crew.mapFiltered((each) => limitWarning(each)),
		...crew.mapFiltered((each) => {
			const { active } = historyOf(each);
			return active !== undefined ? `${firstName(each.name)}: ${HABIT_INFO[active].title}` : undefined;
		}),
	];
	const idea = pairIdea(state);
	const { send } = useDesk();
	const size = compact ? heading : heading + 4;
	const top = plaqueHeight(size) + (compact ? 4 : 14);
	const facts = compact ? 42 : 74;
	const edge = compact ? 12 : 22;
	return (
		<Panel opens={true}>
			<frame
				key="Title"
				Position={UDim2.fromOffset(edge, compact ? 6 : 14)}
				Size={new UDim2(1, -edge * 2, 0, plaqueHeight(size))}
				BackgroundTransparency={1}
			>
				<Plaque text={title} size={title.size() > 15 ? size - (compact ? 2 : 5) : size} />
			</frame>
			<frame
				key="Facts"
				Position={UDim2.fromOffset(edge, top + (compact ? 5 : 10))}
				Size={new UDim2(1, -edge * 2, 0, facts)}
				BackgroundTransparency={1}
			>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					VerticalAlignment={Enum.VerticalAlignment.Center}
					SortOrder={Enum.SortOrder.LayoutOrder}
				/>
				{inOrder([
					<Sign key="Cash" icon="cash" text={money(pay.cash)} />,
					<Divider key="One" tall={0.8} />,
					<Sign key="Parts" icon="crate" text={crateCount(pay.crates)} />,
					<Divider key="Two" tall={0.8} />,
					<Sign key="Time" icon="time" text={`${minutes} min`} />,
					<Divider key="Three" tall={0.8} />,
					<Sign
						key="Risk"
						icon={highRisk ? "alarm" : "shield"}
						text={highRisk ? "Deadly" : "Safe"}
						lit={highRisk}
					/>,
				])}
			</frame>
			<frame
				key="Rest"
				Position={UDim2.fromOffset(edge, top + facts + (compact ? 11 : 24))}
				Size={new UDim2(1, -edge - 8, 1, -top - facts - (compact ? 18 : 42))}
				BackgroundTransparency={1}
			>
				<Scroll keep={`call ${job}`} gap={compact ? 6 : 10}>
					{locks.size() === 0 ? (
						<Quote text={pitch} size={compact ? "small" : "body"} />
					) : (
						<Text text={`${locks.join(". ")} first.`} face="strong" tone="bad" />
					)}
					{coop && (
						<Text face="strong" text="Two Bosses. Tap another Boss's car on the Strip to ask them along." />
					)}
					{options.size() > 0 && (
						<Stack gap={5}>
							{options.map((each) => (
								<Pick
									key={each.id}
									title={each.title}
									slim={true}
									picked={each.id === (options.some(({ id }) => id === version) ? version : SURPRISE)}
									onPress={() => onVersion(each.id)}
								/>
							))}
						</Stack>
					)}
					{jobs.size() > 1 && <Kicker text="Also waiting" />}
					{jobs
						.filter((each) => each !== job)
						.map((each) => {
							const closed = jobLocks(state, each)[0];
							return (
								<Pick
									key={`Job ${each}`}
									title={JOBS[each].title}
									note={closed?.gsub("^Clear ", "After ")[0]}
									slim={true}
									side={
										<Icon name={closed !== undefined ? "lock" : "phone"} size={compact ? 18 : 24} />
									}
									sideWidth={compact ? 20 : 30}
									onPress={() => onPick(each)}
								/>
							);
						})}
					<Kicker text={`About this one, from ${who}`} />
					{warnings.map((warning) => (
						<Text key={warning} size="small" tone="bad" text={`${warning}.`} />
					))}
					{assignedTo(state, "guard").size() < LIMITS.guard && (
						<Text key="Cover" size="small" tone="bad" text={coverText(state)} />
					)}
					<Text
						key="Helps"
						size="small"
						text={
							helper !== undefined
								? `${article} ${specialty} helps here, and ${firstName(helper.name)} is one.`
								: `${article} ${specialty} would help here. ${SPECIALTIES[helps].text}.`
						}
					/>
					<Note
						key="Ends"
						text={`Ends at: ${exit.sub(1, 1).lower()}${exit.sub(2)}. Early or late, the pay is the same.`}
					/>
					<Note
						key="Risk"
						text={
							highRisk
								? `Anyone left behind can die. ${REVIVE_SECONDS / 3600} hours to save them.`
								: "Safe: nobody can be lost. Whoever goes down misses two operations, or one if they are carried out."
						}
					/>
					<Note
						key="Pocket"
						text={`${money(minutes * WALLET_PER_MINUTE)} goes in your own pocket${income > 0 ? `, and the businesses bring in ${money(income)} meanwhile` : ""}.`}
					/>
					{works.map((work) => (
						<Note
							key={work.queue}
							text={`${work.title}: ${work.finishes ? "finished if you win" : `${work.project.done + work.adds} of ${work.need} if you win`}.`}
						/>
					))}
					{clues(state).map((clue, index) => (
						<Note key={`Clue${index}`} text={`Receipt book: ${clue}`} />
					))}
					{idea !== undefined && (
						<Stack gap={0}>
							<Note text={bondLine(state, idea[0], idea[1]) ?? ""} />
							<Link
								text={`Bring ${listNames(idea.map((each) => each.name))} together`}
								onPress={() => send({ kind: "bring", ids: idea.map((each) => each.id) })}
							/>
						</Stack>
					)}
					{crew.size() > 0 && !coop && !solo && <Link key="Solo" text="Go alone" onPress={onSolo} />}
					<Link key="Posts" text="Everybody's posts" onPress={() => goTo("district", "people")} />
				</Scroll>
			</frame>
		</Panel>
	);
}

// ── Who comes along ────────────────────────────────────────────────────────

/** What they would leave for it. */
const NOW: Partial<Record<Assignment, string>> = {
	guard: "On guard",
	"pool hall": "Pool hall",
	garage: "Garage",
	training: "Training",
	lead: "Project",
};

/** Everybody who could come, whoever does first. Tap to take them along, and again to leave them at home. */
function Seats() {
	const { view, send, waiting } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const crew = going(state);
	const home = state.recruits.filter((each) => isHealthy(each) && each.assignment !== "field");
	const size = compact ? 56 : 92;
	const wide = compact ? 128 : 176;
	const tap = (each: Recruit, along: boolean) => {
		if (along) send({ kind: "assign", id: each.id, to: "reserve" });
		// The car is full: whoever was asked last gives up the seat.
		else if (crew.size() >= SEATS) send({ kind: "bring", ids: [crew[0].id, each.id] });
		else send({ kind: "assign", id: each.id, to: "field" });
	};
	return (
		<scrollingframe
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
			BorderSizePixel={0}
			ScrollBarThickness={3}
			ScrollBarImageColor3={BRASS}
			ScrollingDirection={Enum.ScrollingDirection.X}
			AutomaticCanvasSize={Enum.AutomaticSize.X}
			CanvasSize={UDim2.fromOffset(0, 0)}
		>
			<uilistlayout
				FillDirection={Enum.FillDirection.Horizontal}
				VerticalAlignment={Enum.VerticalAlignment.Center}
				SortOrder={Enum.SortOrder.LayoutOrder}
				Padding={new UDim(0, compact ? 4 : 10)}
			/>
			{[...crew, ...home].map((each, index) => {
				const along = index < crew.size();
				return (
					<Seat
						key={`Seat${each.id}`}
						order={along ? index : index + SEATS}
						beside={true}
						width={new UDim(0, wide)}
						name={firstName(each.name)}
						line={along ? SPECIALTIES[each.specialty].title : (NOW[each.assignment] ?? "Free")}
						look={each.look}
						person={picture(each)}
						size={along ? size : size - (compact ? 8 : 16)}
						picked={along}
						disabled={waiting}
						onPress={() => tap(each, along)}
					/>
				);
			})}
			{crew.size() + home.size() === 0 && (
				<FreeSeat size={size - 20} text="You can go alone" width={new UDim(0, wide)} onPress={() => {}} />
			)}
		</scrollingframe>
	);
}

// ── The page ───────────────────────────────────────────────────────────────

export function JobsTab() {
	const { view, place, send, ask, waiting } = useDesk();
	const { compact, narrow, gap } = useSizes();
	const area = useDeskArea();
	const { state } = view;
	const jobs = board(state.everything);
	const open = jobs.filter((job) => jobLocks(state, job).size() === 0);
	const [kept, pick] = useKept("job", (place.about as string | undefined) ?? open[0] ?? jobs[0]);
	const job = (jobs.find((each) => each === kept) ?? jobs[0]) as JobId;
	const [version, setVersion] = useKept(`version ${job}`, SURPRISE);
	const locked = jobLocks(state, job).size() > 0;
	const { title, highRisk = false, coop = false } = JOBS[job];
	const crew = going(state);
	// Leaving somebody at home is one request each, so going alone asks again after every answer.
	const [solo, setSolo] = useState(false);
	useEffect(() => {
		if (!solo || waiting) return;
		const [first] = crew;
		if (first === undefined) setSolo(false);
		else send({ kind: "assign", id: first.id, to: "reserve" });
	}, [solo, waiting, crew.size()]);
	const request = {
		kind: "job",
		job,
		version: state.cleared[job] !== true || version === SURPRISE ? undefined : version,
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
				`If you leave someone behind, you have ${REVIVE_SECONDS / 3600} hours of real time to bring them back for ${money(REVIVE_COST)}. Being offline doesn't pause it.`,
			],
			yes: `Start ${title}`,
			no: "Not now",
			request,
		});
	};
	const pins = jobs.map((each): Pin => {
		const [lock] = jobLocks(state, each);
		return { id: each, place: JOB_PLACES[each], title: JOBS[each].title, locked: lock };
	});
	const foot = compact ? 88 : 158;
	const between = compact ? 6 : gap;
	const window = compact ? (narrow ? 232 : 262) : 400;
	const starter = compact ? 148 : 260;
	const badge = compact ? 112 : 196;
	const edge = compact ? 10 : 20;
	return (
		<frame Position={area.position} Size={area.size} BackgroundTransparency={1}>
			<frame key="Window" Size={new UDim2(0, window, 1, -foot - between)} BackgroundTransparency={1}>
				<DispatchWindow
					key={job}
					jobs={jobs}
					job={job}
					version={version}
					onVersion={setVersion}
					onPick={pick}
					solo={solo}
					onSolo={() => setSolo(true)}
				/>
			</frame>
			<frame
				key="City"
				Position={UDim2.fromOffset(window + between, 0)}
				Size={new UDim2(1, -window - between, 1, -foot - between)}
				BackgroundTransparency={1}
			>
				<CityMap pins={pins} picked={job} onPick={pick} />
			</frame>
			<frame
				key="Crew"
				AnchorPoint={new Vector2(0, 1)}
				Position={UDim2.fromScale(0, 1)}
				Size={new UDim2(1, 0, 0, foot)}
				BackgroundTransparency={1}
			>
				<Panel>
					{coop ? (
						<frame
							key="Two"
							Position={UDim2.fromOffset(edge * 2, edge)}
							Size={new UDim2(1, -edge * 4, 1, -edge * 2)}
							BackgroundTransparency={1}
						>
							<Text text="The other Boss brings one of theirs, and you bring one of yours." />
						</frame>
					) : (
						<React.Fragment>
							<frame
								key="Badge"
								AnchorPoint={new Vector2(0, 0.5)}
								Position={new UDim2(0, edge - 2, 0.5, 0)}
								Size={UDim2.fromOffset(badge, plaqueHeight(compact ? 12 : 19))}
								BackgroundTransparency={1}
							>
								<Plaque
									text={`Crew ${crew.size()}/${SEATS}`}
									size={compact ? 12 : 19}
									fin={compact ? 10 : 24}
								/>
							</frame>
							<frame
								key="Seats"
								Position={UDim2.fromOffset(edge + badge + (compact ? 4 : 12), compact ? 8 : 14)}
								Size={
									new UDim2(
										1,
										-edge * 2 - badge - starter - (compact ? 12 : 30),
										1,
										compact ? -16 : -28,
									)
								}
								BackgroundTransparency={1}
							>
								<Seats />
							</frame>
							<frame
								key="Starter"
								AnchorPoint={new Vector2(1, 0.5)}
								Position={new UDim2(1, -edge, 0.5, 0)}
								Size={UDim2.fromOffset(starter, compact ? 62 : 100)}
								BackgroundTransparency={1}
							>
								<Button
									kind="main"
									sends={true}
									tall={compact ? 62 : 96}
									text={version === RETRY ? "Try it again" : `Start\n${title}`}
									disabled={locked}
									onPress={start}
								/>
							</frame>
						</React.Fragment>
					)}
				</Panel>
			</frame>
		</frame>
	);
}
