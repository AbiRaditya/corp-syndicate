/** The first page of somebody's file: the photograph, the facts, and the life they had before. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Heading, Kicker, Note, Quote, Rule, Text } from "client/ui/family/kit";
import { Row } from "client/ui/family/paper";
import { picture, Polaroid } from "client/ui/family/portrait";
import { Side, Split } from "client/ui/family/Split";
import { useSizes } from "client/ui/family/theme";
import { localDate } from "client/ui/family/time";
import { money } from "client/world";
import { perkTitle, SPECIALTIES, TRAITS } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { conditionOf, firstName, markText, plural, traitEffects } from "shared/family/familyText";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { bondLine } from "shared/family/home/bonds";
import { isReady, needsOf } from "shared/family/home/goals";
import { feelingOf } from "shared/family/home/trust";
import { ManageRequest } from "shared/family/messages";
import { DISCOVERY_LEVELS } from "shared/family/people/attributes";
import { HABIT_INFO, HABITS, historyOf, LIMIT_INFO } from "shared/family/people/history";
import { describePractice, nextBenefit, rankAt, RANKS } from "shared/family/people/practice";
import { describeSignature } from "shared/family/home/signature";
import { storyOf } from "shared/family/people/stories";

function hiddenTalent({ discovered }: Recruit): string {
	const level = DISCOVERY_LEVELS[discovered];
	return level !== undefined ? `Level ${level}` : "Both known";
}

/** What the work has left them with: habits to choose from, healed marks, and what stays. In order, like the rest. */
function learned(recruit: Recruit, send: (request: ManageRequest) => void): Array<React.Element> {
	const { active, first, hidden, learned: known, limit, scars } = historyOf(recruit);
	const { id } = recruit;
	const rows = [<Kicker key="Habit" text="Habit" />];
	const leads = HABITS.some((habit) => known[habit] !== undefined) ? "None in use" : "None yet";
	const now = active !== undefined ? `${HABIT_INFO[active].title}. ${HABIT_INFO[active].text}.` : leads;
	rows.push(<Text key="Active" size="small" text={now} />);
	for (const habit of HABITS) {
		const { title, how } = HABIT_INFO[habit];
		const began = first[habit];
		if (known[habit] === undefined) {
			const note = began !== undefined ? `${title}, 1 of 2: ${began.text}` : `${title}: ${how}`;
			rows.push(<Note key={habit} text={note} />);
			continue;
		}
		const on = active === habit;
		rows.push(
			<Button
				key={habit}
				kind={on ? "picked" : "plain"}
				sends={true}
				text={on ? `${title}: in use` : `Use ${title}`}
				onPress={() => send({ kind: "habit", id, habit: on ? undefined : habit })}
			/>,
		);
	}
	if (scars.size() === 0) return rows;
	rows.push(<Kicker key="Marks" text="Healed marks" />);
	if (limit !== undefined) {
		const { title, text } = LIMIT_INFO[limit.kind];
		rows.push(<Text key="Limit" size="small" tone="bad" text={`${title}: ${text}`} />);
	}
	for (const scar of scars) rows.push(<Note key={scar.from} text={`${scar.text}. ${localDate(scar.at)}`} />);
	rows.push(
		<Button
			key="Hide"
			text={hidden === true ? "Show the marks" : "Hide the marks"}
			sends={true}
			onPress={() => send({ kind: "scars", id, hidden: hidden !== true })}
		/>,
	);
	return rows;
}

function Facts({ recruit }: { readonly recruit: Recruit }) {
	const { send } = useDesk();
	const { compact } = useSizes();
	const [good, bad] = traitEffects(recruit.trait) as readonly [string, string | undefined];
	const hurt = recruit.injury > 0;
	const { specialty, trait, perks } = recruit;
	return (
		<Side on="panel" keep={`facts ${recruit.id}`} gap={compact ? 5 : 8}>
			<Quote text={storyOf(recruit.story).voice} size={compact ? "small" : "body"} />
			<Row
				label="Now"
				value={hurt ? `Hurt, misses ${recruit.injury}` : conditionOf(recruit)}
				tone={hurt ? "bad" : "accent"}
			/>
			<Row label="Rank" value={rankOf(recruit.level)} />
			<Row label="Trait" value={TRAITS[trait].title} />
			<Row label="Melee" value={RANKS[rankAt(recruit.melee)].title} />
			<Row label="Firearms" value={RANKS[rankAt(recruit.firearms)].title} />
			<Row label="Next hidden talent" value={hiddenTalent(recruit)} />
			<Kicker text={SPECIALTIES[specialty].title} />
			<Text size="small" text={`${SPECIALTIES[specialty].text}.`} />
			<Kicker text={TRAITS[trait].title} />
			<Text size="small" tone="good" text={`+  ${good}`} />
			{bad !== undefined && <Text size="small" tone="bad" text={`-  ${bad}`} />}
			{learned(recruit, send)}
			<Kicker text="Perks" />
			<Text
				size="small"
				text={perks.size() > 0 ? perks.map((id) => perkTitle(specialty, id)).join(", ") : "None yet"}
			/>
			<Kicker text="Practice" />
			{(["melee", "firearms"] as const).map((skill) => (
				<Note
					key={skill}
					text={`${describePractice(recruit[skill])}. ${nextBenefit(skill, recruit[skill]) ?? "Nothing left to learn"}`}
				/>
			))}
			<Kicker text="Running a business" />
			<Note text={`${markText(recruit)}.`} />
		</Side>
	);
}

/** Everybody they have something with, the Boss first. */
function people(state: FamilyState, face: Recruit): Array<React.Element> {
	return state.recruits
		.filter((each) => each.id !== face.id)
		.map((each) => ({ each, line: bondLine(state, face, each) }))
		.filter(({ line }) => line !== undefined)
		.map(({ each, line }) => (
			<Text key={`Bond${each.id}`} size="small" text={`${firstName(each.name)}: ${line}`} />
		));
}

function Life({ recruit }: { readonly recruit: Recruit }) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const story = storyOf(recruit.story);
	const name = firstName(recruit.name);
	const memories = recruit.memories.map((_, index) => recruit.memories[recruit.memories.size() - 1 - index]);
	return (
		<Side on="paper" keep={`life ${recruit.id}`} gap={compact ? 5 : 7}>
			<Heading text="Before Ironvale" />
			<Text size="small" text={`${story.before}. ${recruit.age} years old.`} />
			<Note text={`Always carries ${story.object}. ${name} ${story.habit}.`} />
			<Kicker text="You'll know them by" />
			<Text size="small" text={describeSignature(recruit)} />
			<Rule />
			<Kicker text="What matters now" />
			<Text size="small" text={`${name} wants to ${story.wants}.`} />
			{recruit.goalDone !== undefined ? (
				<Text size="small" tone="good" text={`It happened. In the hall hangs ${story.mark}.`} />
			) : (
				needsOf(state, recruit).map((need) => (
					<Text
						key={need.text}
						size="small"
						tone={need.done ? "good" : "faded"}
						text={`${need.done ? "Done: " : "•  "}${need.text}`}
					/>
				))
			)}
			{recruit.goalDone === undefined && isReady(state, recruit) && (
				<Text
					size="small"
					face="strong"
					tone="good"
					text={`${name} has something to show you. Talk to them.`}
				/>
			)}
			<Rule />
			<Kicker text="People / The Boss" />
			<Text size="small" text={`${feelingOf(recruit)}. ${story.bond}`} />
			{people(state, recruit)}
			<Rule />
			<Kicker text="Service record" />
			<Text
				size="small"
				text={`${plural(recruit.jobs, "job")}, ${plural(recruit.raids, "raid")}, ${plural(recruit.rescues, "rescue")}. ${money(recruit.earned)} earned as a manager. With the family since ${localDate(recruit.hiredAt)}.`}
			/>
			{recruit.mentorName !== undefined && <Text size="small" text={`Mentor: ${recruit.mentorName}`} />}
			{memories.map((memory, index) => (
				<Note key={`Memory${index}`} text={memory.text} />
			))}
		</Side>
	);
}

export function RecordView({ recruit }: { readonly recruit: Recruit }) {
	const { compact } = useSizes();
	if (compact) {
		return (
			<Split shares={[0.26, 0.36, 0.38]}>
				<Side>
					<Polaroid look={recruit.look} person={picture(recruit)} height={190} />
				</Side>
				<Facts recruit={recruit} />
				<Life recruit={recruit} />
			</Split>
		);
	}
	return (
		<Split shares={[0.32, 0.34, 0.34]}>
			<Side>
				<Polaroid look={recruit.look} person={picture(recruit)} height={390} />
			</Side>
			<Facts recruit={recruit} />
			<Life recruit={recruit} />
		</Split>
	);
}
