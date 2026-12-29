/** The pool hall phone: who is calling, what they want this time, and what it pays. */

import React from "@rbxts/react";
import { Choice } from "client/ui/family/Choice";
import { useDesk, useKept } from "client/ui/family/desk";
import { Beside, Button, Heading, Kicker, Note, Quote, Rule, Tag, Text } from "client/ui/family/kit";
import { Page } from "client/ui/family/Page";
import { Row } from "client/ui/family/paper";
import { Phone } from "client/ui/family/Phone";
import { Pick } from "client/ui/family/Pick";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { crateCount, money } from "client/world";
import { SPECIALTIES } from "shared/family/crewTraits";
import { HIGH_RISK_LABEL, plural } from "shared/family/familyText";
import { FamilyState } from "shared/family/familyTypes";
import { JobId, JOBS } from "shared/jobs/catalog";
import { choices } from "shared/jobs/rotation";
import { board, clues, jobLocks } from "shared/jobs/unlocks";

/** Let the caller decide, or the setup they failed. Anything else is a version's id. */
export const SURPRISE = "surprise";
export const RETRY = "retry";

function versionsOf(state: FamilyState, job: JobId) {
	const versions = choices(state, job);
	const options = versions.map(({ id, title }) => ({ id, title }));
	if (versions.size() <= 1) return [];
	return [
		{ id: SURPRISE, title: "Surprise me" },
		...(state.calls[job]?.retry !== undefined ? [{ id: RETRY, title: "Same setup" }] : []),
		...options,
	];
}

function Call({
	job,
	version,
	onVersion,
}: {
	readonly job: JobId;
	readonly version: string;
	readonly onVersion: (id: string) => void;
}) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const { title, caller, minutes, pay, exit, helps, highRisk = false, coop = false, versions } = JOBS[job];
	const cleared = state.cleared[job] === true;
	const locks = jobLocks(state, job);
	const options = versionsOf(state, job);
	const heard = versions.find((each) => each.id === version) ?? (cleared ? undefined : versions[0]);
	const [first] = caller.split(",");
	const words =
		version === RETRY
			? "Same place, same trouble. Think you've got it this time?"
			: (heard?.pitch ?? "You know how this goes. I won't tell you which one it is.");
	return (
		<Side key={job} on="panel" keep={`call ${job}`} gap={compact ? 6 : 10}>
			<Beside sideWidth={compact ? 50 : 92} side={<Phone size={compact ? 50 : 92} />}>
				<Kicker text={caller} />
				<Heading text={title} size={compact ? "heading" : "title"} />
			</Beside>
			{words !== "" && locks.size() === 0 && <Quote text={words} size="small" />}
			{locks.map((lock) => (
				<Text key={lock} size="small" face="strong" tone="bad" text={lock} />
			))}
			{options.size() > 0 && (
				<Choice
					count={compact ? 2 : 3}
					options={options}
					picked={[options.some((each) => each.id === version) ? version : SURPRISE]}
					onPick={onVersion}
				/>
			)}
			<Rule />
			<Row
				label={highRisk ? "Pays for each case" : "Pays"}
				value={`${money(pay.cash)} + ${crateCount(pay.crates)}`}
				tone="accent"
			/>
			<Row label="Listed time" value={plural(minutes, "minute")} />
			<Row label="Ends at" value={exit} />
			<Row label="Good to have along" value={SPECIALTIES[helps].title} />
			<Tag text={highRisk ? HIGH_RISK_LABEL : "No deaths, injuries only"} tone={highRisk ? "bad" : "good"} />
			{coop && <Text size="small" tone="accent" text="Tap another Boss's car on the Strip to invite them." />}
			<Note text={`${first} pays in full, however fast you are.`} />
		</Side>
	);
}

export function JobsTab() {
	const { view, goTo, place } = useDesk();
	const { compact } = useSizes();
	const { state } = view;
	const jobs = board(state.everything);
	const open = jobs.filter((job) => jobLocks(state, job).size() === 0);
	const [kept, pick] = useKept("job", (place.about as string | undefined) ?? open[0] ?? jobs[0]);
	const job = (jobs.find((each) => each === kept) ?? jobs[0]) as JobId;
	const [version, setVersion] = useKept(`version ${job}`, SURPRISE);
	const [lock] = jobLocks(state, job);
	const found = clues(state);
	const { highRisk = false, coop = false } = JOBS[job];
	return (
		<Page
			kicker={`Pool hall phone / ${plural(open.size(), "caller")}`}
			title="Choose a job"
			tag={
				compact
					? undefined
					: { text: highRisk ? "High risk" : "Free to start", tone: highRisk ? "bad" : "good" }
			}
			why={lock !== undefined ? `${lock} first` : undefined}
			note={compact ? undefined : "The listed time sets the pay. Finish early and keep the full cut."}
			right={
				!coop && (
					<Button
						kind="main"
						text="Choose crew"
						width="text"
						disabled={lock !== undefined}
						onPress={() => goTo("crew", job)}
					/>
				)
			}
		>
			<Split shares={compact ? [0.44, 0.56] : [0.42, 0.58]}>
				<Side keep="phone">
					{jobs.map((each) => {
						const { title, minutes, pay } = JOBS[each];
						const closed = jobLocks(state, each)[0];
						const fresh = closed === undefined && state.cleared[each] !== true;
						return (
							<Pick
								key={title}
								title={title}
								note={closed ?? `${minutes} min · ${crateCount(pay.crates)}${fresh ? " · new" : ""}`}
								noteTone={closed !== undefined ? "bad" : "faded"}
								value={money(pay.cash)}
								valueTone={closed !== undefined ? "faded" : "accent"}
								picked={each === job}
								onPress={() => pick(each)}
							/>
						);
					})}
					{found.size() > 0 && <Kicker text="Receipt book" />}
					{found.map((clue, index) => (
						<Note key={`Clue${index}`} text={clue} />
					))}
				</Side>
				<Call job={job} version={version} onVersion={setVersion} />
			</Split>
		</Page>
	);
}
