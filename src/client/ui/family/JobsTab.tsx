/** The pad beside the phone: who called, what they want and what it pays. Whoever comes along is clipped to it, so one look and one button are enough. */

import React, { useEffect, useState } from "@rbxts/react";
import { useDesk, useKept } from "client/ui/family/desk";
import { Button, Heading, Kicker, Link, Note, Pencil, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Sheet } from "client/ui/family/paper";
import { Pick } from "client/ui/family/Pick";
import { Hung, picture } from "client/ui/family/portrait";
import { CANARY, CREAM, PAPER, STRONG, TYPED, Tone, useSizes } from "client/ui/family/theme";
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

/** Let the caller decide, or the setup they failed. Anything else is a version's id. */
const SURPRISE = "surprise";
const RETRY = "retry";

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

// ── The slip ───────────────────────────────────────────────────────────────

interface FigureProps extends Placed {
	readonly value: string;
	readonly text: string;
	readonly tone?: Tone;
}

/** One of the three things that decide whether to go. */
function Figure({ value, text, tone = "text", order }: FigureProps) {
	const { compact, page } = useSizes();
	return (
		<frame LayoutOrder={order} Size={UDim2.fromScale(1 / 3, 1)} BackgroundTransparency={1}>
			<Stack gap={0}>
				<Text text={value} face="heading" size={compact ? 23 : page - 6} tone={tone} cut={true} />
				<Text text={text} size="small" />
			</Stack>
		</frame>
	);
}

/** The circle in front of a line that can be ticked off. */
function Option({
	title,
	on,
	onPress,
	order,
}: { readonly title: string; readonly on: boolean; readonly onPress: () => void } & Placed) {
	const { compact, tap, body } = useSizes();
	return (
		<textbutton
			LayoutOrder={order}
			Size={new UDim2(1, 0, 0, compact ? tap - 6 : 40)}
			BackgroundTransparency={1}
			FontFace={STRONG}
			Text={title}
			TextColor3={PAPER.text}
			TextSize={compact ? body - 1 : body}
			TextXAlignment={Enum.TextXAlignment.Left}
			Event={{ Activated: onPress }}
		>
			<uipadding PaddingLeft={new UDim(0, 30)} />
			<frame
				key="Box"
				AnchorPoint={new Vector2(0, 0.5)}
				Position={new UDim2(0, -30, 0.5, 0)}
				Size={UDim2.fromOffset(16, 16)}
				BackgroundTransparency={1}
			>
				<uistroke Color={PAPER.text} Thickness={1.5} />
				{on && (
					<frame
						key="Tick"
						Position={UDim2.fromOffset(0, -7)}
						Size={UDim2.fromOffset(25, 21)}
						BackgroundTransparency={1}
					>
						<Pencil mark="tick" />
					</frame>
				)}
			</frame>
		</textbutton>
	);
}

interface SlipProps {
	readonly job: JobId;
	readonly version: string;
	readonly onVersion: (id: string) => void;
}

/** "While you were out": the message somebody took down. */
function MessageSlip({ job, version, onVersion }: SlipProps) {
	const { state } = useDesk().view;
	const { compact, pad, small, page } = useSizes();
	const { title, caller, minutes, pay, exit, highRisk = false, coop = false, versions } = JOBS[job];
	const cleared = state.cleared[job] === true;
	const locks = jobLocks(state, job);
	const options = versionsOf(state, job);
	const heard = versions.find((each) => each.id === version) ?? (cleared ? undefined : versions[0]);
	const words =
		version === RETRY
			? "Same place, same trouble. Think you've got it this time?"
			: (heard?.pitch ?? "You know how this goes. I won't tell you which one it is.");
	const income = expectedIncome(state, minutes);
	const works = workAhead(state, true, assignedTo(state, "garage").size() > 0);
	const side = compact ? pad : pad + 12;
	const head = small + (compact ? 12 : 22);
	const foot = compact ? 52 : 92;
	return (
		<Sheet color={CANARY} turned={compact ? 0 : -0.7}>
			<frame
				key="Form"
				Position={UDim2.fromOffset(side, 0)}
				Size={new UDim2(1, -side * 2, 0, head)}
				BackgroundTransparency={1}
			>
				<textlabel
					key="Printed"
					Size={UDim2.fromScale(0.5, 1)}
					BackgroundTransparency={1}
					FontFace={STRONG}
					Text="While you were out"
					TextColor3={PAPER.text}
					TextSize={small}
					TextXAlignment={Enum.TextXAlignment.Left}
				/>
				<textlabel
					key="Caller"
					Position={UDim2.fromScale(0.4, 0)}
					Size={UDim2.fromScale(0.6, 1)}
					BackgroundTransparency={1}
					FontFace={TYPED}
					Text={caller}
					TextColor3={PAPER.written}
					TextSize={small}
					TextXAlignment={Enum.TextXAlignment.Right}
				/>
				<frame
					key="Line"
					AnchorPoint={new Vector2(0, 1)}
					Position={UDim2.fromScale(0, 1)}
					Size={new UDim2(1, 0, 0, compact ? 2 : 3)}
					BackgroundColor3={PAPER.text}
					BorderSizePixel={0}
				/>
			</frame>
			<frame
				key="Message"
				Position={UDim2.fromOffset(side - 2, head + (compact ? 4 : 14))}
				Size={new UDim2(1, -side - (compact ? 4 : 12), 1, -head - foot - (compact ? 8 : 26))}
				BackgroundTransparency={1}
			>
				<Scroll keep={`call ${job}`} gap={compact ? 4 : 9}>
					<Heading text={title} size={compact ? page : page + 8} />
					{locks.size() === 0 ? (
						words !== "" && <Text text={words} face="hand" size={compact ? 16 : 25} tone="written" />
					) : (
						<Text text={`${locks.join(". ")} first.`} face="strong" tone="bad" />
					)}
					{coop && (
						<Text face="strong" text="Two Bosses. Tap another Boss's car on the Strip to ask them along." />
					)}
					{options.size() > 0 && (
						<Stack gap={0}>
							{options.map((each) => (
								<Option
									key={each.id}
									title={each.title}
									on={each.id === (options.some(({ id }) => id === version) ? version : SURPRISE)}
									onPress={() => onVersion(each.id)}
								/>
							))}
						</Stack>
					)}
					<Note
						text={`Ends at: ${exit.sub(1, 1).lower()}${exit.sub(2)}. Early or late, the pay is the same.`}
					/>
					<Note
						text={
							highRisk
								? `Anyone left behind can die. Carry them to the car before you leave.`
								: "Whoever goes down misses two operations, or one if they are carried out."
						}
					/>
					<Note
						text={`${money(minutes * WALLET_PER_MINUTE)} goes in your own pocket${income > 0 ? `, and the businesses bring in ${money(income)} meanwhile` : ""}.`}
					/>
					{works.map((work) => (
						<Note
							key={work.queue}
							text={`${work.title}: ${work.finishes ? "finished if you win" : `${work.project.done + work.adds} of ${work.need} if you win`}.`}
						/>
					))}
				</Scroll>
			</frame>
			<frame
				key="Foot"
				AnchorPoint={new Vector2(0, 1)}
				Position={new UDim2(0, side, 1, 0)}
				Size={new UDim2(1, -side * 2, 0, foot)}
				BackgroundTransparency={1}
			>
				<frame key="Line" Size={new UDim2(1, 0, 0, 1)} BackgroundColor3={PAPER.text} BorderSizePixel={0} />
				<frame
					key="Figures"
					Position={UDim2.fromOffset(0, compact ? 6 : 12)}
					Size={new UDim2(1, 0, 1, -6)}
					BackgroundTransparency={1}
				>
					<uilistlayout
						FillDirection={Enum.FillDirection.Horizontal}
						SortOrder={Enum.SortOrder.LayoutOrder}
					/>
					<Figure
						order={1}
						value={money(pay.cash)}
						text={`and ${crateCount(pay.crates)}${highRisk ? ", each case" : ""}`}
					/>
					<Figure order={2} value={`${minutes} min`} text="more or less" />
					<Figure
						order={3}
						value={highRisk ? "Deadly" : "Safe"}
						text={highRisk ? `${REVIVE_SECONDS / 3600} h to save them` : "nobody dies"}
						tone={highRisk ? "bad" : "text"}
					/>
				</frame>
			</frame>
		</Sheet>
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

interface CrewProps {
	readonly job: JobId;
}

/** Two places beside the Boss. Tap somebody at home to bring them, and again to leave them there. */
function Crew({ job }: CrewProps) {
	const { view, send, waiting } = useDesk();
	const { compact, narrow, gap, small } = useSizes();
	const { state } = view;
	const { helps } = JOBS[job];
	const crew = going(state);
	const home = state.recruits.filter((each) => isHealthy(each) && each.assignment !== "field");
	const idea = pairIdea(state);
	const helper = crew.find((each) => each.specialty === helps);
	const move = (each: Recruit, to: Assignment) => send({ kind: "assign", id: each.id, to });
	const tall = compact ? 98 : 196;
	const size = compact ? new Vector2(narrow ? 56 : 62, 78) : new Vector2(104, 132);
	const warnings = [
		...crew.mapFiltered((each) => limitWarning(each)),
		...crew.mapFiltered((each) => {
			const { active } = historyOf(each);
			return active !== undefined ? `${firstName(each.name)}: ${HABIT_INFO[active].title}` : undefined;
		}),
	];
	const specialty = SPECIALTIES[helps].title.lower();
	const article = specialty.match("^[aeiou]")[0] !== undefined ? "An" : "A";
	return (
		<Scroll keep="crew" gap={compact ? 6 : 10}>
			<Heading text="Who comes along?" size={compact ? 18 : 27} />
			<frame Size={new UDim2(1, 0, 0, tall)} BackgroundTransparency={1}>
				{[0, 1].map((seat) => {
					const each = crew[seat] as Recruit | undefined;
					const place = {
						Position: new UDim2(seat / 2, seat === 1 ? gap / 2 : 0, 0, 0),
						Size: new UDim2(0.5, -gap / 2, 1, 0),
					};
					return (
						<frame key={`Seat${seat}`} {...place} BackgroundTransparency={1}>
							{each !== undefined ? (
								<Hung
									name={firstName(each.name)}
									look={each.look}
									person={picture(each)}
									disabled={waiting}
									onPress={() => move(each, "reserve")}
								>
									<frame
										key="Tick"
										AnchorPoint={new Vector2(1, 1)}
										Position={new UDim2(1, compact ? -10 : -18, 1, compact ? -10 : -18)}
										Size={compact ? UDim2.fromOffset(22, 18) : UDim2.fromOffset(38, 30)}
										BackgroundTransparency={1}
										ZIndex={7}
									>
										<Pencil mark="tick" color={PAPER.pencil} />
									</frame>
								</Hung>
							) : (
								<frame
									key="Free"
									Size={UDim2.fromScale(1, 1)}
									BackgroundColor3={CREAM}
									BackgroundTransparency={0.9}
									BorderSizePixel={0}
								>
									<frame
										key="Words"
										Position={UDim2.fromScale(0.1, 0.12)}
										Size={UDim2.fromScale(0.8, 0.7)}
										BackgroundTransparency={1}
									>
										<Note
											text={
												crew.size() === 0 && seat === 0
													? "You can go alone"
													: "One more could come"
											}
										/>
									</frame>
								</frame>
							)}
						</frame>
					);
				})}
			</frame>
			<Text
				size="small"
				text={
					helper !== undefined
						? `${article} ${specialty} helps here, and ${firstName(helper.name)} is one.`
						: `${article} ${specialty} would help here. ${SPECIALTIES[helps].text}.`
				}
			/>
			{assignedTo(state, "guard").size() < LIMITS.guard && (
				<Text size="small" tone="bad" text={coverText(state)} />
			)}
			{warnings.map((warning) => (
				<Text key={warning} size="small" tone="bad" text={`${warning}.`} />
			))}
			{home.size() > 0 && <Kicker text="At home" />}
			<frame Size={UDim2.fromScale(1, 0)} AutomaticSize={Enum.AutomaticSize.Y} BackgroundTransparency={1}>
				<uilistlayout
					FillDirection={Enum.FillDirection.Horizontal}
					Wraps={true}
					SortOrder={Enum.SortOrder.LayoutOrder}
					Padding={new UDim(0, compact ? 7 : 12)}
				/>
				{home.map((each, index) => (
					<frame
						key={`Home${each.id}`}
						LayoutOrder={index}
						Size={UDim2.fromOffset(size.X, size.Y + small + 4)}
						BackgroundTransparency={1}
					>
						<Hung
							name={firstName(each.name)}
							look={each.look}
							person={picture(each)}
							size={size}
							disabled={waiting}
							onPress={() => move(each, "field")}
						/>
						<frame
							key="Now"
							AnchorPoint={new Vector2(0, 1)}
							Position={UDim2.fromScale(0, 1)}
							Size={new UDim2(1, 0, 0, small)}
							BackgroundTransparency={1}
						>
							<Note text={NOW[each.assignment] ?? SPECIALTIES[each.specialty].title} cut={true} />
						</frame>
					</frame>
				))}
			</frame>
			{idea !== undefined && (
				<Stack gap={0}>
					<Note text={bondLine(state, idea[0], idea[1]) ?? ""} />
					<Link
						text={`Bring ${listNames(idea.map((each) => each.name))} together`}
						onPress={() => send({ kind: "bring", ids: idea.map((each) => each.id) })}
					/>
				</Stack>
			)}
		</Scroll>
	);
}

// ── The page ───────────────────────────────────────────────────────────────

export function JobsTab() {
	const { view, goTo, place, send, ask, waiting } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const jobs = board(state.everything);
	const open = jobs.filter((job) => jobLocks(state, job).size() === 0);
	const [kept, pick] = useKept("job", (place.about as string | undefined) ?? open[0] ?? jobs[0]);
	const job = (jobs.find((each) => each === kept) ?? jobs[0]) as JobId;
	const [version, setVersion] = useKept(`version ${job}`, SURPRISE);
	const locked = jobLocks(state, job).size() > 0;
	const found = clues(state);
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
	const gap = compact ? 12 : 30;
	const shares = compact ? [0.25, 0.42, 0.33] : [0.25, 0.43, 0.32];
	const column = (index: number): { Position: UDim2; Size: UDim2 } => {
		const from = shares.reduce((sum, share, at) => (at < index ? sum + share : sum), 0);
		const last = index === shares.size() - 1;
		return { Position: UDim2.fromScale(from, 0), Size: new UDim2(shares[index], last ? 0 : -gap, 1, 0) };
	};
	return (
		<Page
			noBack={true}
			left={[
				<Button key="Posts" text="Everybody's posts" width="text" onPress={() => goTo("district", "people")} />,
				crew.size() > 0 && !coop && !compact && (
					<Button
						key="Solo"
						text="Go alone"
						width="text"
						disabled={solo}
						sends={true}
						onPress={() => setSolo(true)}
					/>
				),
			]}
			right={
				!coop && (
					<Button
						kind="main"
						sends={true}
						text={version === RETRY ? "Try it again" : `Start ${title}`}
						width="text"
						disabled={locked}
						onPress={start}
					/>
				)
			}
		>
			<frame key="Calls" {...column(0)} BackgroundTransparency={1}>
				<Scroll keep="phone" gap={0}>
					{jobs.map((each) => {
						const { title: name, caller, pay } = JOBS[each];
						const closed = jobLocks(state, each)[0];
						const [who] = caller.split(",");
						return (
							<Pick
								key={name}
								title={name}
								note={
									closed !== undefined
										? closed.gsub("^Clear ", "After ")[0]
										: `${money(pay.cash)} from ${who}`
								}
								noteTone={closed !== undefined ? "faded" : "accent"}
								picked={each === job}
								slim={compact}
								onPress={() => pick(each)}
							/>
						);
					})}
					{found.size() > 0 && <Kicker text="From the receipt book" />}
					{found.map((clue, index) => (
						<Note key={`Clue${index}`} text={clue} />
					))}
				</Scroll>
			</frame>
			<frame key="Slip" {...column(1)} BackgroundTransparency={1}>
				<MessageSlip key={job} job={job} version={version} onVersion={setVersion} />
			</frame>
			<frame key="Crew" {...column(2)} BackgroundTransparency={1}>
				{coop ? (
					<Note text="The other Boss brings one of theirs, and you bring one of yours." />
				) : (
					<Crew job={job} />
				)}
			</frame>
		</Page>
	);
}
