/** The card in somebody's file. The front says what matters now, and the life they had is on the back. */

import React from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Button, Heading, Items, Kicker, Link, Note, On, Quote, Rule, Scroll, Text, Typed } from "client/ui/family/kit";
import { Fact, Sheet } from "client/ui/family/paper";
import { MANILA, PAPER, useSizes } from "client/ui/family/theme";
import { localDate } from "client/ui/family/time";
import { turnOver } from "client/ui/motion";
import { money } from "client/world";
import { WEAPONS } from "shared/combat/weapons";
import { perkTitle, SPECIALTIES, TRAITS } from "shared/family/crewTraits";
import { rankOf } from "shared/family/familyRules";
import { firstName, markText, plural, traitEffects } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";
import { bondLine } from "shared/family/home/bonds";
import { isReady, needsOf } from "shared/family/home/goals";
import { describeSignature } from "shared/family/home/signature";
import { feelingOf } from "shared/family/home/trust";
import { ManageRequest } from "shared/family/messages";
import { DISCOVERY_LEVELS } from "shared/family/people/attributes";
import { HABIT_INFO, HABITS, historyOf, LIMIT_INFO } from "shared/family/people/history";
import { describePractice, nextBenefit, rankAt, RANKS } from "shared/family/people/practice";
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

/** Where they are now, as somebody would say it. */
const WHERE: Record<Assignment, string> = {
	field: "Comes out with you",
	guard: "Guards the block",
	"pool hall": "Runs the pool hall",
	garage: "Runs the garage",
	training: "In training",
	lead: "Leads a project",
	reserve: "Resting",
};

interface FrontProps {
	readonly recruit: Recruit;
	readonly onPost: () => void;
}

/** The front of the card: who it is, and what the Boss has to know before sending them anywhere. */
export function Front({ recruit, onPost }: FrontProps) {
	const { view, send } = useDesk();
	const { state } = view;
	const { compact, pad, page } = useSizes();
	const { specialty, trait, level, age, injury, weapon } = recruit;
	const story = storyOf(recruit.story);
	const [good, bad] = traitEffects(trait) as readonly [string, string | undefined];
	const needs = needsOf(state, recruit);
	const done = needs.filter((need) => need.done).size();
	const room = compact ? pad : pad + 12;
	const change = compact ? 84 : 112;
	return (
		<Sheet>
			<frame
				key="Written"
				Position={UDim2.fromOffset(room, room - 4)}
				Size={new UDim2(1, -room - (compact ? 4 : 18), 1, -room)}
				BackgroundTransparency={1}
			>
				<Scroll keep={`front ${recruit.id}`} gap={0}>
					<Heading text={recruit.name} size={compact ? page : page + 10} />
					<Typed
						text={`${SPECIALTIES[specialty].title}, ${rankOf(level).lower()}, level ${level}, age ${age}`}
					/>
					{!compact && (
						<frame Size={new UDim2(1, 0, 0, 62)} BackgroundTransparency={1}>
							<uipadding PaddingTop={new UDim(0, 12)} />
							<Quote text={story.voice} size={24} />
						</frame>
					)}
					{compact && <frame Size={UDim2.fromOffset(0, 6)} BackgroundTransparency={1} />}
					{injury > 0 && <Fact label="Hurt" title={`Misses ${plural(injury, "operation")}`} tone="bad" />}
					<Fact label="On a job" title={`${SPECIALTIES[specialty].text}.`} />
					<Fact
						label="By nature"
						title={TRAITS[trait].title}
						text={bad !== undefined ? `${good}. ${bad}.` : `${good}.`}
					/>
					{recruit.goalDone !== undefined ? (
						<Fact
							label="Wanted"
							title={`To ${story.wants}`}
							text={`It happened. In the hall hangs ${story.mark}.`}
						/>
					) : (
						<Fact
							label="Wants"
							title={`To ${story.wants}`}
							text={
								isReady(state, recruit)
									? "Has something to show you. Talk to them."
									: `${done} of ${needs.size()} done`
							}
						/>
					)}
					<Fact
						label="Now"
						title={WHERE[recruit.assignment]}
						sideWidth={change}
						side={<Link text="Change" right={true} onPress={onPost} />}
					/>
					<Fact
						label="Carries"
						title={WEAPONS[weapon].label}
						text={`${RANKS[rankAt(recruit.melee)].title} up close, ${RANKS[rankAt(recruit.firearms)].title.lower()} with a gun`}
						sideWidth={change}
						side={
							<Link text="Swap" right={true} onPress={() => send({ kind: "weapon", id: recruit.id })} />
						}
					/>
				</Scroll>
			</frame>
		</Sheet>
	);
}

/** The back of the card: the life before, and what has been added since. */
export function Back({ recruit }: { readonly recruit: Recruit }) {
	const { view, send } = useDesk();
	const { state } = view;
	const { compact, pad } = useSizes();
	const ref = React.useRef<Frame>();
	React.useEffect(() => {
		if (ref.current !== undefined) turnOver(ref.current);
	}, []);
	const story = storyOf(recruit.story);
	const name = firstName(recruit.name);
	const { specialty, perks } = recruit;
	const memories = recruit.memories.map((_, index) => recruit.memories[recruit.memories.size() - 1 - index]);
	const gap = compact ? 4 : 7;
	const column = (at: number, children: Items) => (
		<frame
			key={`Column${at}`}
			Position={new UDim2(at / 2, at === 0 ? pad : pad / 2, 0, pad)}
			Size={new UDim2(0.5, -pad * 1.5, 1, -pad - 4)}
			BackgroundTransparency={1}
		>
			<Scroll keep={`back ${at} ${recruit.id}`} gap={gap}>
				{children}
			</Scroll>
		</frame>
	);
	return (
		<On surface={PAPER}>
			<frame
				ref={ref}
				AnchorPoint={new Vector2(0.5, 0)}
				Position={UDim2.fromScale(0.5, 0)}
				Size={UDim2.fromScale(1, 1)}
				BackgroundColor3={MANILA}
				BorderSizePixel={0}
				ClipsDescendants={true}
			>
				{column(0, [
					<Heading key="Before" text="Before Ironvale" />,
					<Typed key="Story" size={compact ? 14 : 17} text={`${story.before}.`} />,
					<Note key="Object" text={`Always carries ${story.object}. ${name} ${story.habit}.`} />,
					<Kicker key="Known" text="You'll know them by" />,
					<Text key="Signature" size="small" text={describeSignature(recruit)} />,
					<Rule key="Rule" />,
					<Kicker key="Boss" text="You and the others" />,
					<Text key="Feeling" size="small" text={`${feelingOf(recruit)}. ${story.bond}`} />,
					...people(state, recruit),
					...needsOf(state, recruit).map((need) => (
						<Text
							key={`Need${need.text}`}
							size="small"
							tone={need.done ? "good" : "text"}
							text={`${need.done ? "Done" : "Still to do"}: ${need.text}`}
						/>
					)),
					<Rule key="Rule2" />,
					<Kicker key="Service" text="Service" />,
					<Text
						key="Record"
						size="small"
						text={`${plural(recruit.jobs, "job")}, ${plural(recruit.raids, "raid")}, ${plural(recruit.rescues, "rescue")}. ${money(recruit.earned)} earned as a manager. With the family since ${localDate(recruit.hiredAt)}.`}
					/>,
					recruit.mentorName !== undefined && (
						<Text key="Mentor" size="small" text={`Learned from ${recruit.mentorName}`} />
					),
					...memories.map((memory, index) => <Note key={`Memory${index}`} text={memory.text} />),
				])}
				{column(1, [
					<Heading key="Learned" text="Learned here" />,
					...(["melee", "firearms"] as const).map((skill) => (
						<Text
							key={skill}
							size="small"
							text={`${describePractice(recruit[skill])}. ${nextBenefit(skill, recruit[skill]) ?? "Nothing left to learn"}`}
						/>
					)),
					<Kicker key="Perks" text="Perks" />,
					<Text
						key="PerkList"
						size="small"
						text={perks.size() > 0 ? perks.map((id) => perkTitle(specialty, id)).join(", ") : "None yet"}
					/>,
					<Kicker key="Hidden" text="Next hidden talent" />,
					<Text key="HiddenText" size="small" text={hiddenTalent(recruit)} />,
					<Kicker key="Running" text="Running a business" />,
					<Text key="Mark" size="small" text={`${markText(recruit)}.`} />,
					<Rule key="Rule3" />,
					...learned(recruit, send),
				])}
			</frame>
		</On>
	);
}
