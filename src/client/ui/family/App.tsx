/** The back room of the pool hall: tabs, whatever is in front of them, and everything that can come up over them. */

import React, { useEffect, useState } from "@rbxts/react";
import { Desk, DeskContext, Question, TabId } from "client/ui/family/desk";
import { ClubTab } from "client/ui/family/ClubTab";
import { DistrictTab } from "client/ui/family/DistrictTab";
import { FamilyTab } from "client/ui/family/FamilyTab";
import { FamilyCardScreen } from "client/ui/family/FamilyCardScreen";
import { GearTab } from "client/ui/family/GearTab";
import { HireTab } from "client/ui/family/HireTab";
import { InvitePrompt } from "client/ui/family/InvitePrompt";
import { HouseTab } from "client/ui/family/HouseTab";
import { JobsTab } from "client/ui/family/JobsTab";
import { Button, Dialog, Pair, Round, Text } from "client/ui/family/kit";
import { Ledger } from "client/ui/family/Ledger";
import { MemorialTab } from "client/ui/family/MemorialTab";
import { RaidNews, RaidReportScreen } from "client/ui/family/RaidReportScreen";
import { RaidTab } from "client/ui/family/RaidTab";
import { ReportScreen } from "client/ui/family/ReportScreen";
import { RescueScreen } from "client/ui/family/RescueScreen";
import { OffersTab } from "client/ui/family/OffersTab";
import { TalkScreen } from "client/ui/family/TalkScreen";
import { Conversation } from "shared/family/home/talk";
import { StyleTab } from "client/ui/family/StyleTab";
import {
	CARD,
	DARK,
	isCompact,
	LIGHT,
	RED,
	Sizes,
	SizesContext,
	sizesFor,
	TOPBAR,
	WARNING,
} from "client/ui/family/theme";
import { crateCount, money } from "client/world";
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
import { RaidBoard, RaidRequest } from "shared/remotes";

export interface AppProps {
	/** The screen without notches, in pixels. */
	readonly screen: Vector2;
	/** Where Roblox's own buttons end, from the left. */
	readonly menuEnd: number;
	readonly view: FamilyView | undefined;
	readonly open: boolean;
	readonly report: OperationReport | undefined;
	readonly rescue: RescuePrompt | undefined;
	readonly raidReport: RaidNews | undefined;
	/** The card of the family whose car was tapped. */
	readonly card: CardView | undefined;
	readonly invitation: Invitation | undefined;
	readonly board: RaidBoard | undefined;
	/** Which tab to open on. */
	readonly startTab: TabId;
	/** Somebody waits for an answer. */
	readonly talk: Conversation | undefined;
	readonly onTalk: (choice: number | undefined) => void;
	readonly onClose: () => void;
	readonly onReportRead: () => void;
	readonly onRequest: (request: ManageRequest) => void;
	readonly onRescue: (answer: RescueAnswer) => void;
	/** The raid report is done with. Open the back room on this tab, or not at all. */
	readonly onRaidReportRead: (goTo?: TabId) => void;
	readonly onCardRead: (goTo?: TabId) => void;
	readonly onChallenge: (request: ChallengeRequest) => void;
	readonly onScout: () => void;
	readonly onRaid: (request: RaidRequest) => void;
}

const TABS: ReadonlyArray<{ readonly id: TabId; readonly title: string; readonly share: number }> = [
	{ id: "family", title: "Family", share: 66 },
	{ id: "hire", title: "Hire", share: 50 },
	{ id: "district", title: "District", share: 70 },
	{ id: "jobs", title: "Jobs", share: 50 },
	{ id: "raid", title: "Raid", share: 50 },
	{ id: "memorial", title: "History", share: 66 },
];

/** Pages inside the family tab. */
const PAGES: ReadonlyArray<TabId> = ["style", "gear", "house", "club", "offers"];

interface PanelProps {
	readonly sizes: Sizes;
	readonly headerLeft: number;
	readonly onClose: () => void;
	readonly tab: TabId;
	readonly onTab: (tab: TabId) => void;
	readonly chosen: number | undefined;
	readonly onChoose: (id: number | undefined) => void;
	readonly desk: Desk;
	readonly box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

function Panel({ sizes, headerLeft, onClose, tab, onTab, chosen, onChoose, desk, box }: PanelProps) {
	const { state, spendable } = desk.view;
	const { compact, pad, tap, body, small } = sizes;
	const recruit = chosen !== undefined ? state.recruits.find((each) => each.id === chosen) : undefined;
	const grow = compact ? 1 : 1.5;
	let x = headerLeft;
	const header = tap + 6;
	return (
		<frame
			key="Panel"
			Position={UDim2.fromOffset(box.x, box.y)}
			Size={UDim2.fromOffset(box.width, box.height)}
			BackgroundColor3={DARK}
			BackgroundTransparency={0.03}
			BorderSizePixel={0}
		>
			<Round radius={12} />
			{TABS.map(({ id, title, share }) => {
				const left = x;
				x += share * grow + 4;
				return (
					<textbutton
						key={`Tab${title}`}
						Position={UDim2.fromOffset(left, compact ? 6 : pad)}
						Size={UDim2.fromOffset(share * grow, tap)}
						BackgroundColor3={id === (PAGES.includes(tab) ? "family" : tab) ? RED : CARD}
						BorderSizePixel={0}
						Font={Enum.Font.GothamBold}
						Text={title}
						TextColor3={LIGHT}
						TextSize={body}
						Event={{ Activated: () => onTab(id) }}
					>
						<Round />
					</textbutton>
				);
			})}
			<textlabel
				key="Money"
				AnchorPoint={new Vector2(1, 0)}
				Position={new UDim2(1, -(compact ? 62 : 82) - pad, 0, compact ? 6 : pad)}
				Size={UDim2.fromOffset(compact ? 80 : 220, tap)}
				BackgroundTransparency={1}
				Font={Enum.Font.GothamBold}
				Text={`${money(spendable.cash)}${compact ? "\n" : " · "}${crateCount(spendable.crates)}`}
				TextColor3={LIGHT}
				TextSize={compact ? small : body}
				TextXAlignment={Enum.TextXAlignment.Right}
			/>
			<frame
				key="Close"
				AnchorPoint={new Vector2(1, 0)}
				Position={new UDim2(1, -pad, 0, compact ? 6 : pad)}
				Size={UDim2.fromOffset(compact ? 56 : 74, tap)}
				BackgroundTransparency={1}
			>
				<Button text="Close" onPress={onClose} />
			</frame>
			<frame
				key={`Page${tab}${recruit !== undefined ? recruit.id : ""}`}
				Position={UDim2.fromOffset(pad, header + (compact ? 8 : pad + 8))}
				Size={new UDim2(1, -pad * 2, 1, -header - (compact ? 14 : pad * 2 + 4))}
				BackgroundTransparency={1}
			>
				{tab === "family" && recruit === undefined && <FamilyTab onOpen={onChoose} />}
				{tab === "family" && recruit !== undefined && (
					<Ledger recruit={recruit} onBack={() => onChoose(undefined)} />
				)}
				{tab === "style" && <StyleTab />}
				{tab === "gear" && <GearTab />}
				{tab === "house" && <HouseTab />}
				{tab === "club" && <ClubTab />}
				{tab === "offers" && <OffersTab />}
				{tab === "hire" && <HireTab />}
				{tab === "district" && <DistrictTab />}
				{tab === "jobs" && <JobsTab />}
				{tab === "raid" && <RaidTab />}
				{tab === "memorial" && <MemorialTab />}
			</frame>
		</frame>
	);
}

/** Phones use the whole screen. Larger screens get a panel below Roblox's own buttons. */
function boxFor(screen: Vector2) {
	if (isCompact(screen)) return { x: 4, y: 2, width: screen.X - 8, height: screen.Y - 6 };
	const width = math.min(1060, screen.X - 40);
	const room = screen.Y - TOPBAR - 24;
	const height = math.min(740, room);
	return { x: (screen.X - width) / 2, y: TOPBAR + 8 + (room - height) / 2, width, height };
}

/** The scroll bar and its margins. */
const SCROLL_ROOM = 14;

export function App(props: AppProps) {
	const { screen, menuEnd, view, report, rescue, raidReport, card, talk, invitation, startTab, onRequest } = props;
	const [tab, setTab] = useState<TabId>(startTab);
	const [chosen, setChosen] = useState<number>();
	const [question, setQuestion] = useState<Question>();
	const open = props.open && view !== undefined && !view.busy;

	useEffect(() => {
		setQuestion(undefined);
		setChosen(undefined);
		setTab(startTab);
	}, [open, startTab]);

	const box = boxFor(screen);
	const plainSizes = sizesFor(screen, 0);
	const sizes = { ...plainSizes, width: math.floor(box.width - plainSizes.pad * 2 - SCROLL_ROOM) };
	const headerLeft = sizes.compact ? math.max(sizes.pad, menuEnd - box.x + 4) : sizes.pad;
	const desk: Desk | undefined = view && {
		view,
		send: onRequest,
		ask: setQuestion,
		goTo: (to) => {
			setChosen(undefined);
			setTab(to);
		},
		board: props.board,
		scout: props.onScout,
		raid: props.onRaid,
	};
	const covered =
		open ||
		talk !== undefined ||
		report !== undefined ||
		rescue !== undefined ||
		raidReport !== undefined ||
		card !== undefined;

	return (
		<SizesContext.Provider value={sizes}>
			<DeskContext.Provider value={desk}>
				{covered && (
					<textbutton
						key="Shade"
						Position={UDim2.fromScale(-0.5, -0.5)}
						Size={UDim2.fromScale(2, 2)}
						BackgroundColor3={Color3.fromRGB(0, 0, 0)}
						BackgroundTransparency={0.45}
						BorderSizePixel={0}
						AutoButtonColor={false}
						Text=""
						Modal={true}
						ZIndex={0}
					/>
				)}
				{open && desk !== undefined && (
					<Panel
						sizes={sizes}
						headerLeft={headerLeft}
						onClose={props.onClose}
						tab={tab}
						onTab={desk.goTo}
						chosen={chosen}
						onChoose={setChosen}
						desk={desk}
						box={box}
					/>
				)}
				{open && question !== undefined && (
					<Dialog
						key="Question"
						footer={
							<Pair>
								<Button key="No" text={question.no} onPress={() => setQuestion(undefined)} />
								<Button
									key="Yes"
									kind="primary"
									text={question.yes}
									onPress={() => {
										setQuestion(undefined);
										onRequest(question.request);
									}}
								/>
							</Pair>
						}
					>
						<Text size="title" text={question.title} />
						{question.label !== undefined && <Text color={WARNING} text={question.label} />}
						{question.lines.map((line, index) => (
							<Text key={`Line${index}`} light={true} text={line} />
						))}
					</Dialog>
				)}
				{card !== undefined && (
					<FamilyCardScreen
						key={`Card${card.card.id}`}
						view={card}
						onClose={props.onCardRead}
						onChallenge={props.onChallenge}
					/>
				)}
				{invitation !== undefined && (
					<InvitePrompt key="Invite" invitation={invitation} onAnswer={props.onChallenge} />
				)}
				{raidReport !== undefined && rescue === undefined && (
					<RaidReportScreen key="RaidReport" news={raidReport} onClose={props.onRaidReportRead} />
				)}
				{report !== undefined && rescue === undefined && (
					<ReportScreen key="Report" report={report} onClose={props.onReportRead} />
				)}
				{talk !== undefined && !open && rescue === undefined && view !== undefined && (
					<TalkScreen
						key={`Talk${talk.id}${talk.about}`}
						talk={talk}
						person={view.state.recruits.find((each) => each.id === talk.id)}
						onAnswer={props.onTalk}
					/>
				)}
				{rescue !== undefined && (
					<RescueScreen
						key={`Rescue${rescue.people.map((each) => each.id).join("-")}`}
						prompt={rescue}
						onAnswer={props.onRescue}
					/>
				)}
			</DeskContext.Provider>
		</SizesContext.Provider>
	);
}
