/** How it went: what the town reads, what came in, each kind by itself, who got hurt, and one button on. */

import React from "@rbxts/react";
import { Sign } from "client/ui/family/Sign";
import { Place, useDesk } from "client/ui/family/desk";
import { Divider, Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Cutting } from "client/ui/family/facts";
import { Beside, Button, Heading, inOrder, Note, Placed, Scroll, Stack, Text } from "client/ui/family/kit";
import { useDeskArea } from "client/ui/family/Page";
import { Face, picture } from "client/ui/family/portrait";
import { ALERT, BRASS, IGNITION, IVORY, PETROL, PRINT, useSizes } from "client/ui/family/theme";
import { useNow } from "client/ui/family/time";
import { strike } from "client/ui/motion";
import { IconName, SHEETS } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { crateCount, money } from "client/world";
import { NextStep } from "shared/campaign/next";
import { treat } from "shared/family/familyRules";
import { countdown, firstName, reviveSecondsLeft, waitingPromotions, whyNot } from "shared/family/familyText";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { placeOf } from "shared/family/leads";
import { OperationReport } from "shared/family/messages";
import { ReportLine } from "shared/family/operations";
import { plainClipping } from "shared/jobs/deeds";
import { NightReport } from "shared/night/booking";
import { bossOf } from "shared/night/bosses";
import { RIVAL_IDS, RIVALS } from "shared/night/rivals";
import { goodsText } from "shared/ui/nightText";

/** Whoever a line is about, so their face can stand beside it. */
function about(state: FamilyState, line: ReportLine): Recruit | undefined {
	return state.recruits.find((each) => line.text.find(each.name, 1, true)[0] !== undefined);
}

/** Whoever is in trouble first, then everybody else with a name, then the small news. */
function ranked(state: FamilyState, lines: ReadonlyArray<ReportLine>): ReadonlyArray<ReportLine> {
	const weight = (line: ReportLine) => (line.good ? 1 : 0) + (about(state, line) === undefined ? 2 : 0);
	return lines
		.map((line, index) => ({ line, rank: weight(line) * 100 + index }))
		.sort((a, b) => a.rank < b.rank)
		.map(({ line }) => line);
}

/** What the one whose door it was makes of it. */
function Rival({ night, order }: { readonly night: NightReport } & Placed) {
	const { compact, body, heading } = useSizes();
	const id = RIVAL_IDS.find((each) => RIVALS[each].title === night.rival);
	if (id === undefined || !night.raided) return undefined;
	const { boss } = RIVALS[id];
	const size = compact ? 48 : 76;
	const told = night.beaten
		? "Is counting what you left him. It won't take long."
		: night.ending === "caught"
			? "Had you put out on the street. Hats on."
			: "Kept the best of it, and knows your face now.";
	return (
		<Stack order={order}>
			<Beside
				sideWidth={size + (compact ? 4 : 8)}
				side={<Face name={boss} look={0} person={bossOf(id)} size={size} rim={BRASS} />}
			>
				<Stack gap={compact ? 0 : 2}>
					<Heading text={boss} size={compact ? body : heading} tone="accent" />
					<Text text={told} size={compact ? "small" : "body"} face="strong" />
				</Stack>
			</Beside>
		</Stack>
	);
}

/** Somebody who did not come home, and how long there still is to change that. */
function Left({ who, order }: { readonly who: Recruit } & Placed) {
	const now = useNow(true);
	const left = reviveSecondsLeft(who, now);
	return (
		<Told
			order={order}
			line={{
				text: `${who.name} was left behind. ${left !== undefined ? countdown(left) : "Hours"} to bring them home`,
				good: false,
			}}
		/>
	);
}

/** What happened to somebody: their face, their name, and the rest of the line. Nothing on this page matters more. */
function Told({ line, order }: { readonly line: ReportLine } & Placed) {
	const { state } = useDesk().view;
	const { compact, body, heading } = useSizes();
	const who = about(state, line);
	const size = compact ? 48 : 76;
	const tone = line.good ? "text" : "bad";
	if (who === undefined) return <Text order={order} text={`${line.text}.`} size="small" tone="faded" />;
	// Their name stands over it, and need not be said twice.
	const [rest, cut] = line.text.gsub(`^${who.name.gsub("%p", "%%%0")[0]} `, "");
	return (
		<Stack order={order} gap={0}>
			<Beside
				sideWidth={size + (compact ? 4 : 8)}
				side={
					<Face
						name={who.name}
						look={who.look}
						person={picture(who)}
						size={size}
						grey={who.fellAt !== undefined}
						rim={line.good ? IVORY : ALERT}
					/>
				}
			>
				<Stack gap={compact ? 0 : 2}>
					<Heading text={firstName(who.name)} size={compact ? body : heading} />
					<Text
						text={cut > 0 ? `${rest.sub(1, 1).upper()}${rest.sub(2)}.` : `${line.text}.`}
						size={compact ? "small" : "body"}
						face="strong"
						tone={tone}
					/>
				</Stack>
			</Beside>
		</Stack>
	);
}

/** The picture in the paper: a car that was seen leaving. */
function Press({ order }: Placed) {
	const { compact } = useSizes();
	// As tall as the words leave it. Where that is little, all of the car matters more than filling the sheet.
	const size = UDim2.fromScale(1, 0);
	if (SHEETS.cutting !== "")
		return (
			<imagelabel
				LayoutOrder={order}
				Size={size}
				BackgroundTransparency={1}
				Image={SHEETS.cutting}
				ScaleType={compact ? Enum.ScaleType.Fit : Enum.ScaleType.Crop}
			>
				<uiflexitem FlexMode={Enum.UIFlexMode.Fill} />
			</imagelabel>
		);
	const shape = (name: string, x: number, y: number, wide: number, high: number, color: Color3, round = 0) => (
		<frame
			key={name}
			Position={UDim2.fromScale(x, y)}
			Size={UDim2.fromScale(wide, high)}
			BackgroundColor3={color}
			BorderSizePixel={0}
		>
			<uicorner CornerRadius={new UDim(round, 0)} />
		</frame>
	);
	const pale = PRINT.track;
	return (
		<frame
			LayoutOrder={order}
			Size={size}
			BackgroundColor3={PRINT.line}
			BorderSizePixel={0}
			ClipsDescendants={true}
		>
			<uiflexitem FlexMode={Enum.UIFlexMode.Fill} />
			{shape("Works", 0.52, 0.3, 0.4, 0.4, PRINT.faded)}
			{[0.6, 0.68, 0.76].map((x) => shape(`Stack${x}`, x, 0.06, 0.03, 0.3, PRINT.faded))}
			{shape("Road", 0, 0.78, 1, 0.22, PETROL)}
			{shape("Roof", 0.2, 0.34, 0.3, 0.3, PETROL, 0.4)}
			{shape("Glass", 0.25, 0.42, 0.2, 0.14, pale, 0.3)}
			{shape("Body", 0.08, 0.54, 0.56, 0.26, PETROL, 0.35)}
			{shape("Trim", 0.1, 0.66, 0.52, 0.025, pale)}
			{shape("Lamp", 0.59, 0.58, 0.035, 0.1, pale, 0.5)}
			{[0.16, 0.46].map((x) => shape(`Wheel${x}`, x, 0.7, 0.1, 0.2, PRINT.faded, 0.5))}
		</frame>
	);
}

/** As large as it can be without pushing the picture off the page. */
function headlineSize(text: string, compact: boolean): number {
	const length = text.size();
	if (compact) return length > 34 ? 25 : length > 22 ? 30 : 36;
	return length > 34 ? 56 : length > 22 ? 70 : 88;
}

/** What the town reads next morning. */
function Ledger({ report }: ReportProps) {
	const { compact } = useSizes();
	const { clipping, success, lines } = report;
	const { headline } =
		clipping ??
		plainClipping(
			success,
			lines.some((line) => !line.good),
		);
	return (
		<Cutting gap={compact ? 5 : 10} keep="ledger" whole={true} turned={compact ? -2 : -4}>
			<Text key="Name" text="The Ironvale Ledger" face="masthead" size={compact ? 18 : 36} center={true} />
			<frame key="Under" Size={new UDim2(1, 0, 0, 3)} BackgroundColor3={PRINT.text} BorderSizePixel={0} />
			<Text key="Headline" text={headline} face="headline" size={headlineSize(headline, compact)} />
			<Press key="Picture" />
		</Cutting>
	);
}

/** The clinic, and the extra pair of hands from the ringside while this report is open. */
function Care({ order }: Placed) {
	const { view, send } = useDesk();
	const { state, spendable } = view;
	const patients = state.recruits.filter(
		(each) => whyNot(state, spendable, (copy) => treat(copy, each.id)) === undefined,
	);
	if (patients.size() === 0) return undefined;
	const extra = state.works.extra === true;
	return (
		<Stack order={order} gap={6}>
			<Text face="strong" text={extra ? "Ringside care: one extra treatment" : "The clinic is ready"} />
			<Note
				text={
					extra
						? "Only while this report is open. The clinic keeps its own treatment for later."
						: "One treatment brings somebody back an operation sooner, for free."
				}
			/>
			{patients.map((each) => (
				<Button
					key={`Treat${each.id}`}
					sends={true}
					text={`Treat ${firstName(each.name)}`}
					onPress={() => send({ kind: "treat", id: each.id })}
				/>
			))}
		</Stack>
	);
}

interface Step extends Place {
	readonly action: string;
}

/** One useful thing to do next: go on with the story, save somebody, promote somebody, or whatever the back room would say. */
function stepAfter(state: FamilyState, ready: ReadonlyArray<Recruit>, story: NextStep | undefined): Step {
	if (story !== undefined) return { ...story, ...placeOf(story) };
	const fallen = state.recruits.find((each) => each.fellAt !== undefined);
	if (fallen !== undefined) {
		const name = firstName(fallen.name);
		return {
			action: `Bring ${name} home`,
			tab: "person",
			about: fallen.id,
		};
	}
	const [first] = ready;
	if (first !== undefined) {
		return {
			action: `Promote ${firstName(first.name)}`,
			tab: "person",
			about: `${first.id} promote`,
		};
	}
	return {
		action: "Out again",
		tab: "night",
	};
}

interface ReportProps {
	readonly report: OperationReport;
}

function jobVerdict(success: boolean, paid: boolean): string {
	if (!success) return "It fell apart";
	return paid ? "Job complete" : "It's done";
}

/** A whole night in a few words. */
function verdictOf({ beaten, ending, raided, rival }: NightReport): string {
	if (ending === "caught") return "Caught";
	if (beaten) return `${rival} beaten`;
	return raided ? "Home by morning" : "Home early";
}

/** The big word over everything, in front of the sun. */
function Verdict({ text, good }: { readonly text: string; readonly good: boolean }) {
	const { compact } = useSizes();
	const ref = React.useRef<Frame>();
	React.useEffect(() => {
		if (ref.current !== undefined) strike(ref.current, 1.3);
		playTune(good ? "horn" : "bass");
	}, []);
	return (
		<frame
			ref={ref}
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(0.5, 0.5)}
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
		>
			<Plaque text={text} size={compact ? 22 : 36} />
		</frame>
	);
}

export function ReportScreen({ report }: ReportProps) {
	const { view, close, goTo, send } = useDesk();
	const { compact, pad, gap, heading, tap, screen } = useSizes();
	const area = useDeskArea();
	const { state } = view;
	const { success, title, pay, income, wallet, lines, next: story } = report;
	const paid = pay.cash + pay.crates + income + wallet > 0;
	const ready = view.busy ? [] : waitingPromotions(state);
	// A night is its own story. What the old chapters would say next has nothing to do with it.
	const step = stepAfter(state, ready, "ending" in report ? undefined : story);
	const follow = () => {
		if (story?.request !== undefined) {
			send(story.request);
			close();
		} else goTo(step.tab, step.about);
	};
	const night = "ending" in report ? (report as NightReport) : undefined;
	const verdict = night !== undefined ? verdictOf(night) : jobVerdict(success, paid);
	const missing = night?.missing ?? { cash: 0, crates: 0 };
	const big = compact ? 22 : 36;
	const top = plaqueHeight(big) + (compact ? 2 : 8);
	const edge = pad + (compact ? 0 : 6);
	const wide = math.min(area.wide, 1120);
	const half = compact ? 0.45 : 0.49;
	const tall = compact ? tap + 2 : 64;
	const told = ranked(state, lines);
	// What there was none of is not worth a place.
	const coming: ReadonlyArray<{ readonly icon: IconName; readonly text: string }> = [
		{ icon: "cash", text: money(pay.cash) },
		{ icon: "crate", text: crateCount(pay.crates) },
		...(wallet > 0 ? [{ icon: "people" as const, text: `You ${money(wallet)}` }] : []),
		...(income > 0 ? [{ icon: "shop" as const, text: `+${money(income)}` }] : []),
	];
	// The verdict names whose night it was, and the room is for people.
	const crown = night !== undefined ? (compact ? 0 : 4) : plaqueHeight(heading);
	const coins = compact ? 48 : 92;
	// The money is one line. Everything under it belongs to the people.
	const above = crown + (compact ? 14 : 36) + (paid ? coins : 0);
	return (
		<frame Position={area.position} Size={area.size} BackgroundTransparency={1}>
			<frame key="Rays" Size={new UDim2(1, 0, 0, top)} BackgroundTransparency={1}>
				{[-64, -48, -32, 32, 48, 64].map((turn) => (
					<frame
						key={`Ray${turn}`}
						AnchorPoint={new Vector2(0.5, 0.5)}
						Position={new UDim2(0.5, math.sin(math.rad(turn)) * screen.X * 0.34, 0.5, 0)}
						Size={UDim2.fromOffset(screen.X * 0.2, 2)}
						Rotation={turn > 0 ? turn - 90 : turn + 90}
						BackgroundColor3={math.abs(turn) === 48 ? IGNITION : BRASS}
						BackgroundTransparency={0.3}
						BorderSizePixel={0}
					/>
				))}
			</frame>
			<frame key="Verdict" Size={new UDim2(1, 0, 0, plaqueHeight(big))} BackgroundTransparency={1} ZIndex={3}>
				<Verdict text={verdict} good={success && night?.ending !== "caught"} />
			</frame>
			<frame
				key="Both"
				AnchorPoint={new Vector2(0.5, 0)}
				Position={new UDim2(0.5, 0, 0, top)}
				Size={new UDim2(0, wide, 1, -top)}
				BackgroundTransparency={1}
			>
				<frame
					key="Paper"
					Position={UDim2.fromOffset(compact ? 4 : 12, compact ? 4 : 10)}
					Size={new UDim2(half, -gap * 2, 1, compact ? -8 : -24)}
					BackgroundTransparency={1}
				>
					<Ledger report={report} />
				</frame>
				<Panel
					key="Account"
					position={UDim2.fromScale(half, 0)}
					size={UDim2.fromScale(1 - half, 1)}
					opens={true}
				>
					{night === undefined && (
						<frame
							key="Title"
							Position={UDim2.fromOffset(0, compact ? 5 : 12)}
							Size={new UDim2(1, 0, 0, plaqueHeight(heading))}
							BackgroundTransparency={1}
						>
							<Plaque text={title} size={heading} />
						</frame>
					)}
					{paid && (
						<frame
							key="Money"
							Position={UDim2.fromOffset(edge, crown + (compact ? 8 : 20))}
							Size={new UDim2(1, -edge * 2, 0, coins)}
							BackgroundTransparency={1}
						>
							<uilistlayout
								FillDirection={Enum.FillDirection.Horizontal}
								VerticalAlignment={Enum.VerticalAlignment.Center}
								SortOrder={Enum.SortOrder.LayoutOrder}
							/>
							{inOrder(
								coming.map(({ icon, text }, index) => [
									index > 0 && <Divider key={`Before ${icon}`} tall={0.8} />,
									<Sign key={icon} icon={icon} text={text} share={1 / coming.size()} />,
								]),
							)}
						</frame>
					)}
					<frame
						key="Lines"
						Position={UDim2.fromOffset(edge, above)}
						Size={new UDim2(1, -edge - 8, 1, -above - tall - edge - (compact ? 6 : 14))}
						BackgroundTransparency={1}
					>
						<Scroll gap={compact ? 4 : 10} keep="account">
							{!paid && (
								<Text
									text={
										success
											? "No money changed hands this time."
											: "A failed job costs nothing. The phone will ring again."
									}
								/>
							)}
							{missing.cash + missing.crates > 0 && (
								<Heading text={`They took ${goodsText(missing)}`} size={compact ? 16 : 24} tone="bad" />
							)}
							<Stack gap={compact ? 6 : 10}>
								{state.recruits
									.filter((each) => each.fellAt !== undefined)
									.map((each) => (
										<Left key={`Left${each.id}`} who={each} />
									))}
								{told
									.filter((line) => !line.good)
									.map((line, index) => (
										<Told key={`Bad${index}`} line={line} />
									))}
								{night !== undefined && <Rival night={night} />}
								{told
									.filter((line) => line.good)
									.map((line, index) => (
										<Told key={`Good${index}`} line={line} />
									))}
								<Care key="Care" />
							</Stack>
						</Scroll>
					</frame>
					<frame
						key="On"
						AnchorPoint={new Vector2(0, 1)}
						Position={new UDim2(0, edge, 1, -edge)}
						Size={new UDim2(1, -edge * 2, 0, tall)}
						BackgroundTransparency={1}
					>
						<frame key="Home" Size={new UDim2(0.32, -gap, 1, 0)} BackgroundTransparency={1}>
							<Button text="Hall" tall={tall} onPress={close} />
						</frame>
						<frame
							key="Next"
							Position={UDim2.fromScale(0.32, 0)}
							Size={UDim2.fromScale(0.68, 1)}
							BackgroundTransparency={1}
						>
							<Button
								kind="main"
								text={step.action}
								tall={tall}
								sends={story?.request !== undefined}
								onPress={follow}
							/>
						</frame>
					</frame>
				</Panel>
			</frame>
		</frame>
	);
}
