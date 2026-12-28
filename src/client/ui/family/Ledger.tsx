/** One person's page: who they are, what they bring in, and everything the Boss can do for them. */

import React, { useState } from "@rbxts/react";
import { useDesk } from "client/ui/family/desk";
import { Beside, Button, Card, Columns, Face, Placed, Round, Scroll, Stack, Text, picture } from "client/ui/family/kit";
import { AttributesCard, PracticeCard } from "client/ui/family/Attributes";
import { KitCard, RiskCard } from "client/ui/family/GearParts";
import { hasDecision } from "shared/family/home/talk";
import { LifeStory } from "client/ui/family/LifeStory";
import { Mirror } from "client/ui/family/Mirror";
import { Promotion } from "client/ui/family/Promotion";
import { DARK, FADED, GOLD, LIGHT, RAISED, useSizes, WARNING } from "client/ui/family/theme";
import { localDate, localDeadline, useNow } from "client/ui/family/time";
import { money } from "client/world";
import { WEAPONS } from "shared/combat/weapons";
import { perkChoice, perkTitle, SPECIALTIES, TRAITS } from "shared/family/crewTraits";
import {
	deadlineOf,
	findRecruit,
	gearOf,
	incomeFor,
	invest,
	INVESTMENTS,
	MAX_LEVEL,
	rankOf,
	rateOf,
	retire,
	REVIVE_COST,
	revive,
	treat,
} from "shared/family/familyRules";
import {
	ASSIGNMENTS,
	conditionOf,
	countdown,
	firstName,
	JOBS_PER_MARK,
	jobsToRepay,
	markText,
	plural,
	retireLosses,
	reviveSecondsLeft,
	traitEffects,
	tryMove,
	whyNot,
} from "shared/family/familyText";
import { Recruit } from "shared/family/familyTypes";
import { JOBS } from "shared/jobs/catalog";

interface PartProps extends Placed {
	readonly recruit: Recruit;
}

interface WideProps extends PartProps {
	readonly width: number;
}

function Revival({ recruit, order }: PartProps) {
	const { view, send } = useDesk();
	const now = useNow(true);
	const left = reviveSecondsLeft(recruit, now) ?? 0;
	const reason =
		left > 0
			? whyNot(view.state, view.spendable, (copy, pay) => revive(copy, recruit.id, pay, now))
			: "Out of time";
	const name = firstName(recruit.name);
	return (
		<Card order={order} edge={WARNING} gap={6}>
			<Text text={`${name} has fallen`} color={WARNING} />
			<Text size="title" text={left > 0 ? `${countdown(left)} left` : "Time has run out"} />
			<Text
				size="small"
				light={true}
				text={`Bring ${name} back before ${localDeadline(deadlineOf(recruit) ?? now, now)}, your time. The clock keeps running while you're offline. After that they are gone for good.`}
			/>
			<Button
				kind="primary"
				text={`Revive for ${money(REVIVE_COST)}`}
				disabled={reason !== undefined}
				onPress={() => send({ kind: "revive", id: recruit.id })}
			/>
			{reason !== undefined && <Text size="small" color={WARNING} text={reason} />}
		</Card>
	);
}

function Moves({ recruit, width, order }: WideProps) {
	const { view, send } = useDesk();
	const { small, body, pad } = useSizes();
	return (
		<Card order={order} gap={6}>
			<Text text="Move to" />
			<Columns width={width - pad * 2} count={2} gap={6}>
				{ASSIGNMENTS.map(({ id, title, text }) => {
					const here = recruit.assignment === id;
					const { blocked, replaces } = tryMove(view.state, recruit.id, id);
					const off = here || blocked !== undefined;
					const makesRoom = replaces !== undefined ? `${firstName(replaces)} moves to reserve` : text;
					return (
						<textbutton
							key={title}
							Size={new UDim2(1, 0, 0, body + small * 2 + 20)}
							BackgroundColor3={here ? GOLD : RAISED}
							BackgroundTransparency={blocked !== undefined ? 0.65 : 0}
							BorderSizePixel={0}
							Active={!off}
							AutoButtonColor={!off}
							Text=""
							Event={{
								Activated: () => {
									if (!off) send({ kind: "assign", id: recruit.id, to: id });
								},
							}}
						>
							<Round radius={6} />
							<textlabel
								key="Title"
								Position={UDim2.fromOffset(8, 5)}
								Size={new UDim2(1, -16, 0, body + 2)}
								BackgroundTransparency={1}
								Font={Enum.Font.GothamBold}
								Text={title}
								TextColor3={here ? DARK : blocked !== undefined ? FADED : LIGHT}
								TextSize={body}
								TextXAlignment={Enum.TextXAlignment.Left}
							/>
							<textlabel
								key="Reason"
								Position={UDim2.fromOffset(8, body + 9)}
								Size={new UDim2(1, -16, 0, small * 2 + 6)}
								BackgroundTransparency={1}
								Font={Enum.Font.GothamMedium}
								Text={here ? "Here now" : (blocked ?? makesRoom)}
								TextColor3={here ? DARK : blocked !== undefined ? WARNING : FADED}
								TextSize={small}
								TextWrapped={true}
								TextXAlignment={Enum.TextXAlignment.Left}
								TextYAlignment={Enum.TextYAlignment.Top}
							/>
						</textbutton>
					);
				})}
			</Columns>
		</Card>
	);
}

function Treatment({ recruit, order }: PartProps) {
	const { view, send } = useDesk();
	const reason = whyNot(view.state, view.spendable, (copy) => treat(copy, recruit.id));
	return (
		<Card order={order} gap={6}>
			<Text text="Clinic" />
			<Text
				size="small"
				light={true}
				text={`${firstName(recruit.name)} would be back one operation sooner. The clinic treats one person between operations, for free.`}
			/>
			<Button
				kind="primary"
				text={`Treat ${firstName(recruit.name)}`}
				disabled={reason !== undefined}
				onPress={() => send({ kind: "treat", id: recruit.id })}
			/>
			{reason !== undefined && <Text size="small" color={WARNING} text={reason} />}
		</Card>
	);
}

/** One radio goes out with the field crew and one stays with the guards. */
function Radio({ recruit, order }: PartProps) {
	const { view, send } = useDesk();
	const { state } = view;
	const { compact } = useSizes();
	const carrying = gearOf(state, recruit) === "radio";
	const holderId = recruit.assignment === "guard" ? state.radioHome : state.radioField;
	const holder = holderId !== undefined && !carrying ? findRecruit(state, holderId) : undefined;
	return (
		<Card order={order}>
			<Beside
				after={true}
				sideWidth={compact ? 110 : 150}
				side={
					<Button
						text={carrying ? "Put it down" : "Carry the radio"}
						kind={carrying ? "gold" : "plain"}
						onPress={() => send({ kind: "radio", id: recruit.id })}
					/>
				}
			>
				<Text text={carrying ? "Carrying the radio" : "Radio"} />
				<Text
					size="small"
					light={true}
					color={FADED}
					text="Lookouts mark rivals for longer, and Drivers call the car from anywhere. Without it, they wear gloves and pick things up faster."
				/>
				{holder !== undefined && holder.assignment === recruit.assignment && (
					<Text size="small" text={`${firstName(holder.name)} has it now`} />
				)}
			</Beside>
		</Card>
	);
}

function Income({ recruit, order }: PartProps) {
	const { view, send } = useDesk();
	const tier = INVESTMENTS[recruit.invested];
	const reason = whyNot(view.state, view.spendable, (copy, pay) => invest(copy, recruit.id, pay));
	const { minutes } = JOBS.payroll;
	return (
		<Card order={order} gap={6}>
			<Text text={`Brings in ${money(rateOf(recruit))} every two minutes as a manager`} />
			{tier !== undefined ? (
				<Stack gap={6}>
					<Text size="small" color={FADED} text={`Next investment: ${tier.title.lower()}`} />
					<Text
						size="small"
						light={true}
						text={`Adds ${money(incomeFor(tier.adds, minutes))} to every two-minute job they manage. Pays for itself after ${plural(jobsToRepay(recruit.invested), "job")}.`}
					/>
					<Button
						kind="gold"
						text={`Invest ${money(tier.cost)}`}
						disabled={reason !== undefined}
						onPress={() => send({ kind: "invest", id: recruit.id })}
					/>
					{reason !== undefined && <Text size="small" color={WARNING} text={reason} />}
				</Stack>
			) : (
				<Text size="small" color={FADED} text="Every investment has been made" />
			)}
		</Card>
	);
}

function Mark({ recruit, order }: PartProps) {
	const steps = new Array<number>();
	for (let step = 1; step <= JOBS_PER_MARK; step++) steps.push(step);
	const done = recruit.level >= MAX_LEVEL ? JOBS_PER_MARK : recruit.managed;
	return (
		<Card order={order} gap={6}>
			<Text text={`Manager's mark: ${done} of ${JOBS_PER_MARK}`} />
			<frame Size={new UDim2(1, 0, 0, 8)} BackgroundTransparency={1}>
				{steps.map((step) => (
					<frame
						key={`Step${step}`}
						Position={new UDim2((step - 1) / JOBS_PER_MARK, 0, 0, 0)}
						Size={new UDim2(1 / JOBS_PER_MARK, -4, 1, 0)}
						BackgroundColor3={step <= done ? GOLD : RAISED}
						BorderSizePixel={0}
					>
						<Round radius={4} />
					</frame>
				))}
			</frame>
			<Text size="small" color={FADED} text={markText(recruit)} />
		</Card>
	);
}

function Retirement({ recruit, order }: PartProps) {
	const { view, ask } = useDesk();
	const reason = whyNot(view.state, view.spendable, (copy) => retire(copy, recruit.id, 0));
	const name = firstName(recruit.name);
	return (
		<Card order={order} gap={6}>
			<Button
				text={`Retire ${name}`}
				disabled={reason !== undefined}
				onPress={() =>
					ask({
						title: `Retire ${name}?`,
						lines: [
							`${name} leaves for good and joins the alumni. Their seat opens. You lose:`,
							...retireLosses(recruit).map((each) => `•  ${each}`),
							"Nothing is refunded, and this can't be undone.",
						],
						yes: `Retire ${name}`,
						no: `Keep ${name}`,
						request: { kind: "retire", id: recruit.id },
					})
				}
			/>
			{reason !== undefined && <Text size="small" color={FADED} text={reason} />}
		</Card>
	);
}

function Profile({ recruit, order }: PartProps) {
	const { send } = useDesk();
	const { compact, gap } = useSizes();
	const [good, bad] = traitEffects(recruit.trait) as readonly [string, string | undefined];
	const fallen = recruit.fellAt !== undefined;
	return (
		<Stack order={order} gap={gap}>
			<Card>
				<Beside
					sideWidth={compact ? 56 : 84}
					side={
						<Face
							name={recruit.name}
							look={recruit.look}
							person={picture(recruit)}
							size={compact ? 56 : 84}
							grey={fallen}
						/>
					}
				>
					<Text size="title" text={recruit.name} />
					<Text size="small" color={FADED} text={`${rankOf(recruit.level)} · level ${recruit.level}`} />
					<Text
						size="small"
						color={fallen || recruit.injury > 0 ? WARNING : GOLD}
						text={
							recruit.injury > 0 && !fallen
								? `Hurt · misses ${plural(recruit.injury, "more operation")}`
								: conditionOf(recruit)
						}
					/>
				</Beside>
				<Text text={SPECIALTIES[recruit.specialty].title} />
				<Text size="small" light={true} text={SPECIALTIES[recruit.specialty].text} />
				<Text text={TRAITS[recruit.trait].title} />
				<Text size="small" light={true} text={`+  ${good}`} />
				{bad !== undefined && <Text size="small" light={true} color={WARNING} text={`–  ${bad}`} />}
				<Text text="Perks" />
				<Text
					size="small"
					light={true}
					color={recruit.perks.size() > 0 ? LIGHT : FADED}
					text={
						recruit.perks.size() > 0
							? recruit.perks.map((id) => perkTitle(recruit.specialty, id)).join(", ")
							: "None yet"
					}
				/>
			</Card>
			<Card>
				<Beside
					after={true}
					sideWidth={compact ? 110 : 150}
					side={
						<Button
							text={WEAPONS[recruit.weapon].label}
							disabled={fallen}
							onPress={() => send({ kind: "weapon", id: recruit.id })}
						/>
					}
				>
					<Text text="Weapon" />
					<Text size="small" color={FADED} text="Tap to change. Every weapon is free." />
				</Beside>
			</Card>
			<LifeStory face={recruit} />
			{!fallen && <Income recruit={recruit} />}
			{!fallen && <Mark recruit={recruit} />}
			<PracticeCard recruit={recruit} />
		</Stack>
	);
}

function History({ recruit, order }: PartProps) {
	const { gap } = useSizes();
	const memories = recruit.memories.map((_, index) => recruit.memories[recruit.memories.size() - 1 - index]);
	return (
		<Stack order={order} gap={gap}>
			<Card>
				<Text text="Service record" />
				<Text
					size="small"
					light={true}
					text={`${plural(recruit.jobs, "job")} · ${plural(recruit.raids, "raid")} · ${plural(recruit.rescues, "rescue")}\n${money(recruit.earned)} earned as a manager\nWith the family since ${localDate(recruit.hiredAt)}`}
				/>
				{recruit.mentorName !== undefined && (
					<Text size="small" light={true} text={`Mentor: ${recruit.mentorName}`} />
				)}
			</Card>
			<Card>
				<Text text="Memories" />
				{memories.size() === 0 && <Text size="small" color={FADED} text="Nothing to tell yet" />}
				{memories.map((memory, index) => (
					<Text key={`Memory${index}`} size="small" light={true} text={memory.text} />
				))}
			</Card>
		</Stack>
	);
}

export function Ledger({ recruit, onBack }: { readonly recruit: Recruit; readonly onBack: () => void }) {
	const { width, compact, gap } = useSizes();
	const [dressing, setDressing] = useState(false);
	const { view, send } = useDesk();
	const half = math.floor((width - gap) / 2);
	const fallen = recruit.fellAt !== undefined;
	const onDuty = recruit.assignment === "field" || recruit.assignment === "guard";
	if (dressing && !fallen) return <Mirror recruit={recruit} onBack={() => setDressing(false)} />;
	return (
		<Scroll>
			<Columns key="Top" width={width} count={compact ? 3 : 4}>
				<Button text="Back to the family" onPress={onBack} />
				<Button text="Dressing room" disabled={fallen} onPress={() => setDressing(true)} />
				<Button
					kind={hasDecision(view.state, recruit) ? "gold" : "plain"}
					text={`Talk to ${firstName(recruit.name)}`}
					disabled={fallen}
					onPress={() => send({ kind: "talk", id: recruit.id })}
				/>
			</Columns>
			<Columns width={width} count={2}>
				<Profile recruit={recruit} />
				<Stack gap={gap}>
					{fallen && <Revival recruit={recruit} />}
					{!fallen && perkChoice(recruit) !== undefined && <Promotion recruit={recruit} width={half} />}
					{!fallen && <AttributesCard key={`Attributes${recruit.id}`} recruit={recruit} width={half} />}
					{!fallen && recruit.injury >= 2 && <Treatment recruit={recruit} />}
					{!fallen && <Moves recruit={recruit} width={half} />}
					{!fallen && onDuty && <Radio recruit={recruit} />}
					{!fallen && <KitCard who={recruit.id} />}
					<RiskCard recruit={recruit} />
					<History recruit={recruit} />
					{!fallen && <Retirement recruit={recruit} />}
				</Stack>
			</Columns>
		</Scroll>
	);
}
