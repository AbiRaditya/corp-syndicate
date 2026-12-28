/** Opens the family's back room, and shows whatever the server says about it. */

import React from "@rbxts/react";
import { createPortal, createRoot } from "@rbxts/react-roblox";
import { bind } from "client/input";
import { App } from "client/ui/family/App";
import { TabId } from "client/ui/family/desk";
import { RaidNews } from "client/ui/family/RaidReportScreen";
import { DARK, isCompact, LIGHT } from "client/ui/family/theme";
import { Hud } from "client/ui/Hud";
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
import { Conversation } from "shared/family/home/talk";
import { firstLookProblem } from "shared/family/style";
import { RaidBoard, RaidRequest, RemoteName, ScreenName, waitForRemote } from "shared/remotes";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const StarterGui = game.GetService("StarterGui");
const UserInputService = game.GetService("UserInputService");

/** Requests wait for the last answer, or this long when it was refused, so a double tap never buys twice. */
const ANSWER_SECONDS = 1.2;
const DOUBLE_TAP_SECONDS = 0.35;
const SCOUT_SECONDS = 2;

export class FamilyController {
	private readonly gui = new Instance("ScreenGui");
	private readonly root = createRoot(new Instance("Folder"));
	private readonly button = new Instance("TextButton");
	private readonly face = new Instance("TextLabel");
	private readonly manage = waitForRemote(RemoteName.Manage);
	private readonly rescueRemote = waitForRemote(RemoteName.Rescue);
	private readonly listRemote = waitForRemote(RemoteName.RaidList);
	private readonly challengeRemote = waitForRemote(RemoteName.Challenge);
	private readonly raidRemote = waitForRemote(RemoteName.RaidStart);
	private view: FamilyView | undefined;
	private report: OperationReport | undefined;
	private rescue: RescuePrompt | undefined;
	private raidReport: RaidNews | undefined;
	private card: CardView | undefined;
	private talk: Conversation | undefined;
	private invitation: Invitation | undefined;
	/** The free suit, paint and pose come up by themselves once. */
	private offeredLook = false;
	private board: RaidBoard | undefined;
	private startTab: TabId = "family";
	private scoutedAt = 0;
	/** Whether the first view after joining has been checked for unread reports. */
	private shownUnread = false;
	private open = false;
	private askedAt = 0;
	private waiting = false;
	private covered = false;

	constructor(hud: Hud) {
		this.gui.Name = "FamilyScreens";
		this.gui.ResetOnSpawn = false;
		// Under the alerts, so notices stay readable.
		this.gui.DisplayOrder = 1;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		this.gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		this.addButton(hud);
		bind({ name: "RaidMenu", key: Enum.KeyCode.T, button: hud.raid }, () => this.toggle("raid"));

		const render = () => this.render();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(render);
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(render);
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(render);

		waitForRemote(RemoteName.Family).OnClientEvent.Connect((view) => {
			this.view = view as FamilyView;
			this.waiting = false;
			if (this.view.busy) {
				// Nothing may cover a raid. Promotions wait on the portrait wall.
				this.open = false;
				this.report = undefined;
				this.raidReport = undefined;
				this.card = undefined;
				this.talk = undefined;
			} else if (this.view.state.unread > 0 && !this.shownUnread) {
				// Something happened while they were away: that comes before anything else.
				const { reports } = this.view.state;
				this.raidReport = reports[reports.size() - 1];
			}
			this.shownUnread = true;
			this.render();
		});
		this.listRemote.OnClientEvent.Connect((board) => {
			this.board = board as RaidBoard;
			this.render();
		});
		waitForRemote(RemoteName.RaidResult).OnClientEvent.Connect((news) => {
			this.raidReport = news as RaidNews;
			this.render();
		});
		waitForRemote(RemoteName.Report).OnClientEvent.Connect((report) => {
			this.report = report as OperationReport;
			this.render();
		});
		waitForRemote(RemoteName.Screen).OnClientEvent.Connect((name) => {
			if (!this.open) this.toggle(name as ScreenName);
		});
		waitForRemote(RemoteName.Card).OnClientEvent.Connect((card) => {
			if (this.open || this.isReading() || this.view === undefined || this.view.busy) return;
			this.card = card as CardView;
			this.render();
		});
		waitForRemote(RemoteName.Talk).OnClientEvent.Connect((talk) => {
			this.open = false;
			this.talk = talk as Conversation;
			this.render();
		});
		this.challengeRemote.OnClientEvent.Connect((invitation) => {
			this.invitation = invitation as Invitation | undefined;
			this.render();
		});
		this.rescueRemote.OnClientEvent.Connect((prompt) => {
			this.rescue = prompt as RescuePrompt | undefined;
			this.render();
		});
		this.render();
	}

	/** Beside the Raid button. The part that can be tapped is taller than the part that shows. */
	private addButton(hud: Hud): void {
		this.button.Name = "Family";
		this.button.Text = "";
		this.button.BackgroundTransparency = 1;
		this.button.Position = hud.raid.Position.add(UDim2.fromOffset(hud.raid.Size.X.Offset + 4, -6));
		this.button.Size = hud.raid.Size.add(UDim2.fromOffset(8, 12));
		this.face.Name = "Face";
		this.face.AnchorPoint = new Vector2(0.5, 0.5);
		this.face.Position = UDim2.fromScale(0.5, 0.5);
		this.face.Size = hud.raid.Size;
		this.face.BackgroundColor3 = DARK;
		this.face.BackgroundTransparency = 0.25;
		this.face.Font = Enum.Font.GothamBold;
		this.face.TextColor3 = LIGHT;
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0, 8);
		corner.Parent = this.face;
		this.face.Parent = this.button;
		this.button.Parent = hud.raid.Parent;
		bind({ name: "FamilyMenu", key: Enum.KeyCode.B, button: this.button }, () => this.toggle("family"));
	}

	/** Something that has to be put away first covers the screen. */
	private isReading(): boolean {
		const { report, rescue, raidReport, card, talk } = this;
		return (
			talk !== undefined ||
			report !== undefined ||
			rescue !== undefined ||
			raidReport !== undefined ||
			card !== undefined
		);
	}

	/** Open the back room on this tab, or close it. Nothing opens over a report or a rescue. */
	private toggle(tab: TabId): void {
		if (this.view === undefined || this.view.busy || this.isReading()) return;
		this.open = !this.open;
		this.startTab = tab;
		if (this.open && tab === "raid") this.scout();
		this.render();
	}

	private scout(): void {
		if (os.clock() - this.scoutedAt < SCOUT_SECONDS) return;
		this.scoutedAt = os.clock();
		this.listRemote.FireServer();
	}

	private request(request: ManageRequest): void {
		const since = os.clock() - this.askedAt;
		if (since < DOUBLE_TAP_SECONDS || (this.waiting && since < ANSWER_SECONDS)) return;
		this.askedAt = os.clock();
		this.waiting = true;
		this.manage.FireServer(request);
	}

	/** Roblox draws the thumbstick, chat and player list on top of everything, so put them away meanwhile. */
	private clearTheWay(covered: boolean): void {
		if (covered === this.covered) return;
		this.covered = covered;
		GuiService.TouchControlsEnabled = !covered;
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.Chat, !covered);
		StarterGui.SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, !covered);
	}

	private render(): void {
		const touch = UserInputService.PreferredInput === Enum.PreferredInput.Touch;
		this.button.Visible = this.view !== undefined && !this.view.busy;
		this.face.Text = touch ? "Family" : "Family [B]";
		this.face.TextSize = touch ? 16 : 14;
		this.clearTheWay(this.open || this.isReading());
		const app = React.createElement(App, {
			screen: this.gui.AbsoluteSize,
			menuEnd: isCompact(this.gui.AbsoluteSize) ? GuiService.TopbarInset.Min.X : 0,
			view: this.view,
			open: this.open,
			report: this.report,
			rescue: this.rescue,
			onClose: () => {
				this.open = false;
				this.render();
			},
			onReportRead: () => {
				this.report = undefined;
				if (!this.offeredLook && this.view?.busy === false && firstLookProblem(this.view.state) === undefined) {
					this.offeredLook = true;
					this.startTab = "style";
					this.open = true;
				}
				this.render();
			},
			onRequest: (request) => this.request(request),
			onRescue: (answer: RescueAnswer) => this.rescueRemote.FireServer(answer),
			raidReport: this.raidReport,
			card: this.card,
			talk: this.talk,
			onTalk: (choice) => {
				const { talk } = this;
				this.talk = undefined;
				this.render();
				if (talk !== undefined && choice !== undefined) {
					this.manage.FireServer({ kind: "answer", id: talk.id, about: talk.about, choice });
				}
			},
			invitation: this.invitation,
			onCardRead: (goTo?: TabId) => {
				this.card = undefined;
				if (goTo !== undefined) this.toggle(goTo);
				this.render();
			},
			onChallenge: (request: ChallengeRequest) => this.challengeRemote.FireServer(request),
			board: this.board,
			startTab: this.startTab,
			onScout: () => this.scout(),
			onRaid: (request: RaidRequest) => this.raidRemote.FireServer(request),
			onRaidReportRead: (goTo?: TabId) => {
				this.raidReport = undefined;
				this.manage.FireServer({ kind: "seen" } satisfies ManageRequest);
				if (goTo !== undefined && this.view?.busy === false) {
					this.startTab = goTo;
					this.open = true;
				}
				this.render();
			},
		});
		this.root.render(createPortal(app, this.gui));
	}
}
