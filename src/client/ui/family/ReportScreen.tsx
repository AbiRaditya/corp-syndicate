/** How it went: what the town reads, what came in, each kind by itself, who got hurt, and one button on. */

import React from "@rbxts/react";
import { Place, useDesk } from "client/ui/family/desk";
import { Panel, Plaque, plaqueHeight } from "client/ui/family/enamel";
import { Cutting, Fact } from "client/ui/family/facts";
import { Amount, Beside, Button, Note, Placed, Rule, Scroll, Stack, Text } from "client/ui/family/kit";
import { useDeskArea } from "client/ui/family/Page";
import { Face, picture } from "client/ui/family/portrait";
import { BRASS, IGNITION, PETROL, PRINT, useSizes } from "client/ui/family/theme";
import { strike } from "client/ui/motion";
import { SHEETS } from "client/ui/pictures";
import { playTune } from "client/ui/tunes";
import { crateCount, money } from "client/world";
import { NextStep } from "shared/campaign/next";
import { REVIVE_COST, treat } from "shared/family/familyRules";
import { firstName, listNames, waitingPromotions, whyNot } from "shared/family/familyText";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { leadsOf, placeOf } from "shared/family/leads";
import { OperationReport } from "shared/family/messages";
import { ReportLine } from "shared/family/operations";
import { plainClipping } from "shared/jobs/deeds";
import { NightReport } from "shared/night/booking";
import { goodsText } from "shared/ui/nightText";

/** Whoever a line is about, so their face can stand beside it. */
function about(state: FamilyState, line: ReportLine): Recruit | undefined {
	return state.recruits.find((each) => line.text.find(each.name, 1, true)[0] !== undefined);
}

/** One line about somebody or something that happened. */
function Told({ line, order }: { readonly line: ReportLine } & Placed) {
	const { state } = useDesk().view;
	const { compact } = useSizes();
	const who = about(state, line);
	const size = compact ? 34 : 46;
	const words = (
		<Text
			size="small"
			face={line.good ? "body" : "strong"}
			tone={line.good ? "text" : "bad"}
			text={`${line.text}.`}
		/>
	);
	return (
		<Stack order={order} gap={compact ? 5 : 8}>
			<Rule />
			{who !== undefined ? (
				<Beside
					sideWidth={size + (compact ? 6 : 10)}
					side={<Face name={who.name} look={who.look} person={picture(who)} size={size} />}
				>
					{words}
				</Beside>
			) : (
				words
			)}
		</Stack>
	);
}

/** The picture in the paper: a car that was seen leaving. */
function Press({ order }: Placed) {
	const { compact } = useSizes();
	const tall = compact ? 112 : 204;
	if (SHEETS.cutting !== "")
		return (
			<imagelabel
				LayoutOrder={order}
				Size={new UDim2(1, 0, 0, tall)}
				BackgroundTransparency={1}
				Image={SHEETS.cutting}
				ScaleType={Enum.ScaleType.Crop}
			/>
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
			Size={new UDim2(1, 0, 0, tall)}
			BackgroundColor3={PRINT.line}
			BorderSizePixel={0}
			ClipsDescendants={true}
		>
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

/** What the town reads next morning. */
function Ledger({ report }: ReportProps) {
	const { compact } = useSizes();
	const { clipping, success, lines } = report;
	const { headline, text } =
		clipping ??
		plainClipping(
			success,
			lines.some((line) => !line.good),
		);
	return (
		<Cutting gap={compact ? 5 : 10} keep="ledger" turned={compact ? -1 : -2}>
			<Text key="Name" text="The Ironvale Ledger" face="masthead" size={compact ? 16 : 32} center={true} />
			<frame key="Under" Size={new UDim2(1, 0, 0, 3)} BackgroundColor3={PRINT.text} BorderSizePixel={0} />
			<Text key="Headline" text={headline} face="headline" size={compact ? 29 : 72} />
			<Press key="Picture" />
			<Text key="Story" text={text} size={compact ? "small" : "body"} />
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
	readonly title: string;
	readonly text: string;
	readonly action: string;
}

/** One useful thing to do next: go on with the story, save somebody, promote somebody, or whatever the back room would say. */
function stepAfter(state: FamilyState, ready: ReadonlyArray<Recruit>, story: NextStep | undefined): Step {
	if (story !== undefined) return { ...story, ...placeOf(story) };
	const fallen = state.recruits.find((each) => each.fellAt !== undefined);
	if (fallen !== undefined) {
		const name = firstName(fallen.name);
		return {
			title: `Bring ${name} home`,
			text: `${name}'s time is running. ${money(REVIVE_COST)} brings them back.`,
			action: `Bring ${name} home`,
			tab: "person",
			about: fallen.id,
		};
	}
	const [first] = ready;
	if (first !== undefined) {
		const names = listNames(ready.map((each) => each.name));
		return {
			title: ready.size() === 1 ? `Promote ${names}` : `${ready.size()} promotions`,
			text: `${names} earned it.`,
			action: `Promote ${firstName(first.name)}`,
			tab: "person",
			about: `${first.id} promote`,
		};
	}
	const { main } = leadsOf(state);
	return { title: main.title, text: main.text, action: main.action, tab: main.screen, about: main.about };
}

interface ReportProps {
	readonly report: OperationReport;
}

function jobVerdict(success: boolean, paid: boolean): string {
	if (!success) return "It fell apart";
	return paid ? "Job complete" : "It's done";
}

/** A whole night in three words at most. */
function verdictOf({ beaten, ending, raided }: NightReport): string {
	if (ending === "caught") return "Caught";
	if (beaten) return "Raid won";
	return raided ? "Home by morning" : "Home early";
}

/** The big word over everything, in front of the sun. */
function Verdict({ text }: { readonly text: string }) {
	const { compact } = useSizes();
	const ref = React.useRef<Frame>();
	React.useEffect(() => {
		if (ref.current !== undefined) strike(ref.current, 1.3);
		playTune("bass");
	}, []);
	return (
		<frame
			ref={ref}
			AnchorPoint={new Vector2(0.5, 0.5)}
			Position={UDim2.fromScale(0.5, 0.5)}
			Size={UDim2.fromScale(1, 1)}
			BackgroundTransparency={1}
		>
			<Plaque text={text} size={compact ? 20 : 40} />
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
	const step = stepAfter(state, ready, story);
	const follow = () => {
		if (story?.request !== undefined) {
			send(story.request);
			close();
		} else goTo(step.tab, step.about);
	};
	const night = "ending" in report ? (report as NightReport) : undefined;
	const verdict = night !== undefined ? verdictOf(night) : jobVerdict(success, paid);
	const missing = night?.missing ?? { cash: 0, crates: 0 };
	const big = compact ? 20 : 40;
	const top = plaqueHeight(big) + (compact ? 2 : 16);
	const edge = pad + (compact ? 0 : 6);
	const wide = math.min(area.wide, 1120);
	const half = compact ? 0.44 : 0.48;
	const tall = compact ? tap + 2 : 64;
	const change = compact ? 84 : 140;
	const figure = (text: string, good = false) => (
		<Amount text={text} size={compact ? "figure" : 23} right={true} tone={good ? "good" : "text"} />
	);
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
				<Verdict text={verdict} />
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
					<frame
						key="Title"
						Position={UDim2.fromOffset(0, compact ? 5 : 12)}
						Size={new UDim2(1, 0, 0, plaqueHeight(heading))}
						BackgroundTransparency={1}
					>
						<Plaque text={title} size={heading} />
					</frame>
					<frame
						key="Lines"
						Position={UDim2.fromOffset(edge, plaqueHeight(heading) + (compact ? 7 : 20))}
						Size={new UDim2(1, -edge - 8, 1, -plaqueHeight(heading) - tall - edge - (compact ? 16 : 40))}
						BackgroundTransparency={1}
					>
						<Scroll gap={0} keep="account">
							{paid ? (
								[
									<Fact
										key="Take"
										icon="cash"
										label={night !== undefined ? "The car" : "Job take"}
										sideWidth={change}
										side={figure(money(pay.cash))}
									/>,
									<Fact
										key="Supplies"
										icon="crate"
										label="Supplies"
										sideWidth={change}
										side={figure(pay.crates > 0 ? crateCount(pay.crates) : "None")}
									/>,
									missing.cash + missing.crates > 0 && (
										<Fact
											key="Missing"
											icon="alarm"
											label="Taken from you"
											sideWidth={change + 60}
											side={
												<Amount
													text={goodsText(missing)}
													size={compact ? "figure" : 23}
													right={true}
													tone="bad"
												/>
											}
										/>
									),
									<Fact
										key="Cut"
										icon="cash"
										label="Your pocket"
										sideWidth={change}
										side={figure(wallet > 0 ? money(wallet) : "Nothing")}
									/>,
									<Fact
										key="Income"
										icon="shop"
										label="Businesses"
										sideWidth={change}
										side={figure(income > 0 ? `+${money(income)}` : "Nobody earning", income > 0)}
									/>,
									<Fact
										key="Now"
										icon="house"
										label="Family cash"
										sideWidth={change}
										side={figure(money(state.cash), true)}
									/>,
								]
							) : (
								<Text
									text={
										success
											? "No money changed hands this time."
											: "A failed job costs nothing. The phone will ring again."
									}
								/>
							)}
							<frame Size={UDim2.fromOffset(0, compact ? 6 : 12)} BackgroundTransparency={1} />
							<Stack gap={compact ? 6 : 10}>
								{[...lines.filter((line) => !line.good), ...lines.filter((line) => line.good)].map(
									(line, index) => (
										<Told key={`Line${index}`} line={line} />
									),
								)}
								<Care key="Care" />
								<Rule />
								<Text text={step.title} face="strong" />
								<Note text={step.text} />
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
						<frame key="Home" Size={new UDim2(0.42, -gap, 1, 0)} BackgroundTransparency={1}>
							<Button text={compact ? "Hall" : "To the hall"} tall={tall} onPress={close} />
						</frame>
						<frame
							key="Next"
							Position={UDim2.fromScale(0.42, 0)}
							Size={UDim2.fromScale(0.58, 1)}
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
