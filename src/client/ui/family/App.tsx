/** The back room of the pool hall: which page is open, what is behind it, and everything that can come up over it. */

import React, { useEffect, useRef, useState } from "@rbxts/react";
import { BusinessTab } from "client/ui/family/BusinessTab";
import { ClinicTab } from "client/ui/family/ClinicTab";
import { ClubTab } from "client/ui/family/ClubTab";
import { DefenseTab } from "client/ui/family/DefenseTab";
import { Desk, DeskContext, Place, Question, TabId, useDesk } from "client/ui/family/desk";
import { DistrictTab } from "client/ui/family/DistrictTab";
import { FamilyCardScreen } from "client/ui/family/FamilyCardScreen";
import { FamilyTab } from "client/ui/family/FamilyTab";
import { GearTab } from "client/ui/family/GearTab";
import { HireTab } from "client/ui/family/HireTab";
import { HistoryTab } from "client/ui/family/HistoryTab";
import { HomeTab } from "client/ui/family/HomeTab";
import { HouseTab } from "client/ui/family/HouseTab";
import { InvitePrompt } from "client/ui/family/InvitePrompt";
import { Button, Dialog, Pair, Text } from "client/ui/family/kit";
import { MemorialTab } from "client/ui/family/MemorialTab";
import { JobsTab } from "client/ui/family/JobsTab";
import { NavBar } from "client/ui/family/NavBar";
import { NightScreen } from "client/ui/night/NightScreen";
import { NightTab } from "client/ui/night/NightTab";
import { OffersTab } from "client/ui/family/OffersTab";
import { PersonTab } from "client/ui/family/PersonTab";
import { PlanTab } from "client/ui/family/PlanTab";
import { RaidNews } from "client/ui/family/RaidPages";
import { RaidReportScreen } from "client/ui/family/RaidReportScreen";
import { RaidTab } from "client/ui/family/RaidTab";
import { ReportScreen } from "client/ui/family/ReportScreen";
import { RescueScreen } from "client/ui/family/RescueScreen";
import { Night } from "client/ui/family/Night";
import { SettingsTab } from "client/ui/family/SettingsTab";
import { StripTab } from "client/ui/family/StripTab";
import { StyleTab } from "client/ui/family/StyleTab";
import { TalkScreen } from "client/ui/family/TalkScreen";
import { PETROL, Sizes, SizesContext, sizesFor } from "client/ui/family/theme";
import { Conversation } from "shared/family/home/talk";
import {
	CardView,
	ChallengeRequest,
	FamilyView,
	Invitation,
	ManageRequest,
	OperationReport,
	RescueAnswer,
	RescuePrompt,
} from "shared/family/messages";
import { NightRequest } from "shared/night/requests";
import { hasBeenOut } from "shared/ui/nightText";
import { RaidBoard, RaidRequest } from "shared/remotes";

export interface AppProps {
	/** The screen without notches, in pixels. */
	readonly screen: Vector2;
	/** Where Roblox's own buttons end, from the left. */
	readonly menuEnd: number;
	readonly view: FamilyView | undefined;
	/** A request is on its way, so nothing is sent twice. */
	readonly waiting: boolean;
	readonly open: boolean;
	readonly report: OperationReport | undefined;
	readonly rescue: RescuePrompt | undefined;
	readonly raidReport: RaidNews | undefined;
	/** The card of the family whose car was tapped. */
	readonly card: CardView | undefined;
	readonly invitation: Invitation | undefined;
	readonly board: RaidBoard | undefined;
	/** Where to open. A new object opens it again. */
	readonly start: Place;
	/** Somebody waits for an answer. */
	readonly talk: Conversation | undefined;
	readonly onTalk: (choice: number | undefined) => void;
	readonly onClose: () => void;
	readonly onRequest: (request: ManageRequest) => void;
	readonly onRescue: (answer: RescueAnswer) => void;
	/** Done reading. Open the back room at this place, or not at all. */
	readonly onReportRead: (goTo?: Place) => void;
	readonly onRaidReportRead: (goTo?: Place) => void;
	readonly onCardRead: (goTo?: Place) => void;
	readonly onChallenge: (request: ChallengeRequest) => void;
	readonly onScout: () => void;
	readonly onRaid: (request: RaidRequest) => void;
	readonly onNight: (request: NightRequest) => void;
	/** A night is under way, and right now nobody is playing: a choice, or the road. */
	readonly onRoad: boolean;
}

/** Whoever picks up the phone wants to go out. The old jobs are only for a family that has not had its first night. */
function Phone() {
	return hasBeenOut(useDesk().view.state) ? <NightTab /> : <JobsTab />;
}

const PAGES: Record<TabId, () => React.Element> = {
	home: HomeTab,
	family: FamilyTab,
	hire: HireTab,
	business: BusinessTab,
	clinic: ClinicTab,
	history: HistoryTab,
	memorial: MemorialTab,
	person: PersonTab,
	jobs: Phone,
	night: NightTab,
	district: DistrictTab,
	plan: PlanTab,
	defense: DefenseTab,
	gear: GearTab,
	raid: RaidTab,
	strip: StripTab,
	style: StyleTab,
	house: HouseTab,
	club: ClubTab,
	offers: OffersTab,
	settings: SettingsTab,
};
const HOME: Place = { tab: "home" };

function trailTo(place: Place): ReadonlyArray<Place> {
	return place.tab === "home" ? [HOME] : [HOME, place];
}

interface HallProps {
	readonly sizes: Sizes;
	readonly children?: React.ReactNode;
}

/** How far the night goes on behind a notch, in pixels. */
const BEYOND = 60;

/** The city goes all the way to the edges, also behind a notch. Everything in front of it stays clear of that. */
function Hall({ sizes, children }: HallProps) {
	const { screen, zoom } = sizes;
	return (
		<React.Fragment>
			<textbutton
				key="Shade"
				Position={UDim2.fromScale(-0.5, -0.5)}
				Size={UDim2.fromScale(2, 2)}
				BackgroundColor3={PETROL}
				BorderSizePixel={0}
				AutoButtonColor={false}
				Text=""
				Modal={true}
				ZIndex={0}
			/>
			<frame
				key="City"
				Position={new UDim2(-0.12, 0, 0, -BEYOND)}
				Size={new UDim2(1.24, 0, 1, BEYOND * 2)}
				BackgroundTransparency={1}
				ZIndex={1}
			>
				<Night />
			</frame>
			<frame key="Page" Size={UDim2.fromOffset(screen.X, screen.Y)} BackgroundTransparency={1} ZIndex={2}>
				<uiscale Scale={zoom} />
				{children}
			</frame>
		</React.Fragment>
	);
}

/** Dialogs over a fight or the street, without the desk behind them. */
function Over({ sizes, children }: HallProps) {
	return (
		<frame Size={UDim2.fromOffset(sizes.screen.X, sizes.screen.Y)} BackgroundTransparency={1} ZIndex={10}>
			<uiscale Scale={sizes.zoom} />
			{children}
		</frame>
	);
}

export function App(props: AppProps) {
	const { screen, menuEnd, view, waiting, report, rescue, raidReport, card, talk, invitation, start } = props;
	const { onRequest, onClose, onChallenge } = props;
	const [trail, setTrail] = useState<ReadonlyArray<Place>>(() => trailTo(start));
	const [question, setQuestion] = useState<Question>();
	const kept = useRef(new Map<string, defined>()).current!;
	const open = props.open && view !== undefined && !view.busy && !props.onRoad;

	useEffect(() => {
		setQuestion(undefined);
		setTrail(trailTo(start));
	}, [open, start]);

	const sizes = sizesFor(screen, menuEnd);
	const place = trail[trail.size() - 1];
	const desk: Desk | undefined = view && {
		view,
		place,
		send: onRequest,
		waiting,
		ask: setQuestion,
		goTo: (tab, about) => setTrail([...trail, { tab, about }]),
		start: (tab) => setTrail(trailTo({ tab })),
		back: () => {
			if (trail.size() > 1) setTrail(trail.filter((_, index) => index < trail.size() - 1));
			else onClose();
		},
		close: onClose,
		kept,
		board: props.board,
		scout: props.onScout,
		raid: props.onRaid,
		night: props.onNight,
	};
	// A report has nothing behind it: every way out of it closes it first.
	const reading = (tab: TabId, done: (goTo?: Place) => void): Desk | undefined =>
		desk && {
			...desk,
			place: { tab },
			goTo: (to, about) => done({ tab: to, about }),
			start: (to) => done({ tab: to }),
			back: () => done(),
			close: () => done(),
		};
	const Current = PAGES[place.tab];
	const quiet = rescue === undefined;
	const bar = <NavBar key="Bar" />;

	return (
		<SizesContext.Provider value={sizes}>
			{open && desk !== undefined && (
				<DeskContext.Provider key="Back room" value={desk}>
					<Hall sizes={sizes}>
						<Current key={`${place.tab}${place.about ?? ""}${trail.size()}`} />
						{bar}
						{question !== undefined && (
							<Dialog
								key="Question"
								title={question.title}
								footer={
									<Pair>
										<Button key="No" text={question.no} onPress={() => setQuestion(undefined)} />
										<Button
											key="Yes"
											kind="main"
											text={question.yes}
											onPress={() => {
												setQuestion(undefined);
												onRequest(question.request);
											}}
										/>
									</Pair>
								}
							>
								{question.label !== undefined && (
									<Text face="strong" tone="bad" text={question.label} />
								)}
								{question.lines.map((line, index) => (
									<Text key={`Line${index}`} text={line} />
								))}
							</Dialog>
						)}
					</Hall>
				</DeskContext.Provider>
			)}
			{props.onRoad && quiet && report === undefined && desk !== undefined && (
				<DeskContext.Provider key="Night" value={desk}>
					<Hall sizes={sizes}>
						<NightScreen />
					</Hall>
				</DeskContext.Provider>
			)}
			{card !== undefined && quiet && desk !== undefined && (
				<DeskContext.Provider key={`Card${card.card.id}`} value={reading("strip", props.onCardRead)}>
					<Hall sizes={sizes}>
						<FamilyCardScreen view={card} onChallenge={onChallenge} />
						{bar}
					</Hall>
				</DeskContext.Provider>
			)}
			{raidReport !== undefined && quiet && desk !== undefined && (
				<DeskContext.Provider key="Raid report" value={reading("raid", props.onRaidReportRead)}>
					<Hall sizes={sizes}>
						<RaidReportScreen news={raidReport} />
						{bar}
					</Hall>
				</DeskContext.Provider>
			)}
			{report !== undefined && quiet && desk !== undefined && (
				<DeskContext.Provider key="Report" value={reading("night", props.onReportRead)}>
					<Hall sizes={sizes}>
						<ReportScreen report={report} />
						{bar}
					</Hall>
				</DeskContext.Provider>
			)}
			{talk !== undefined && !open && quiet && view !== undefined && (
				<Over key={`Talk${talk.id}${talk.about}`} sizes={sizes}>
					<TalkScreen
						talk={talk}
						person={view.state.recruits.find((each) => each.id === talk.id)}
						onAnswer={props.onTalk}
					/>
				</Over>
			)}
			{invitation !== undefined && (
				<Over key="Invite" sizes={sizes}>
					<InvitePrompt invitation={invitation} onAnswer={onChallenge} />
				</Over>
			)}
			{rescue !== undefined && (
				<Over key={`Rescue${rescue.people.map((each) => each.id).join("-")}`} sizes={sizes}>
					<RescueScreen prompt={rescue} onAnswer={props.onRescue} />
				</Over>
			)}
		</SizesContext.Provider>
	);
}
