/** Opens the family's back room, and shows whatever the server says about it. */

import { showClearly } from "client/camera/view";
import { CloseUp } from "client/closeUp";
import React from "@rbxts/react";
import { createPortal, createRoot } from "@rbxts/react-roblox";
import { bind } from "client/input";
import { showRobloxScreens } from "client/ui/curtain";
import { App } from "client/ui/family/App";
import { Place } from "client/ui/family/desk";
import { RaidNews } from "client/ui/family/RaidPages";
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
import { firstName } from "shared/family/familyText";
import { Conversation, isGame } from "shared/family/home/talk";
import { dressOf } from "shared/family/people/looks";
import { firstLookProblem } from "shared/family/style";
import { NightRequest } from "shared/night/requests";
import { PlayerAttribute } from "shared/tags";
import { RaidBoard, RaidRequest, RemoteName, ScreenName, waitForRemote } from "shared/remotes";

const GuiService = game.GetService("GuiService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

/** Requests wait for the last answer, so a double tap never buys twice. Without any answer they open again after this long. */
const ANSWER_SECONDS = 4;
const DOUBLE_TAP_SECONDS = 0.35;
const SCOUT_SECONDS = 2;

/** Nobody else belongs in a picture of two hands. */
const CLOSE_BY = 4.5;
/** Open hands, and what they think of it. */
const SEES_THE_HANDS = 3.4;
/** A little past the Boss's own shoulder, so nobody stands in front of what it is about. */
const PAST_SHOULDER = math.rad(24);

function turnCamera(to: Vector3): void {
	const camera = Workspace.CurrentCamera;
	const root = Players.LocalPlayer.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	if (camera === undefined || root === undefined) return;
	const ahead = to.sub(root.Position).mul(new Vector3(1, 0, 1));
	if (ahead.Magnitude < 1) return;
	const look = CFrame.Angles(0, PAST_SHOULDER, 0)
		.mul(ahead.Unit)
		.sub(new Vector3(0, 0.16, 0));
	camera.CFrame = CFrame.lookAt(camera.CFrame.Position, camera.CFrame.Position.add(look));
}

export class FamilyController {
	private readonly gui = new Instance("ScreenGui");
	private readonly root = createRoot(new Instance("Folder"));
	private readonly manage = waitForRemote(RemoteName.Manage);
	private readonly rescueRemote = waitForRemote(RemoteName.Rescue);
	private readonly listRemote = waitForRemote(RemoteName.RaidList);
	private readonly challengeRemote = waitForRemote(RemoteName.Challenge);
	private readonly raidRemote = waitForRemote(RemoteName.RaidStart);
	private readonly nightRemote = waitForRemote(RemoteName.Night);
	private view: FamilyView | undefined;
	private report: OperationReport | undefined;
	private rescue: RescuePrompt | undefined;
	private raidReport: RaidNews | undefined;
	private card: CardView | undefined;
	private talk: Conversation | undefined;
	/** Whether what they are asked is part of a game. */
	private plays = false;
	private readonly closeUp = new CloseUp();
	private invitation: Invitation | undefined;
	/** The free suit, paint and pose come up by themselves once. */
	private offeredLook = false;
	private board: RaidBoard | undefined;
	private start: Place = { tab: "home" };
	private scoutedAt = 0;
	/** Whether the first view after joining has been checked for unread reports. */
	private shownUnread = false;
	private open = false;
	private askedAt = 0;
	/** Which request is waiting for an answer, if any. */
	private waiting: number | undefined;
	private asked = 0;
	private covered = false;
	/** A night is under way, and nobody is playing right now. */
	private onRoad = false;

	constructor(private readonly hud: Hud) {
		this.gui.Name = "FamilyScreens";
		this.gui.ResetOnSpawn = false;
		// Under the alerts, so notices stay readable.
		this.gui.DisplayOrder = 1;
		this.gui.ScreenInsets = Enum.ScreenInsets.DeviceSafeInsets;
		// The wall goes on behind a notch, and draws that part itself.
		this.gui.ClipToDeviceSafeArea = false;
		this.gui.SafeAreaCompatibility = Enum.SafeAreaCompatibility.None;
		this.gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling;
		this.gui.Parent = Players.LocalPlayer.WaitForChild("PlayerGui");
		bind({ name: "FamilyMenu", key: Enum.KeyCode.B, button: hud.room }, () => this.toggle({ tab: "home" }));
		bind({ name: "NightMenu", key: Enum.KeyCode.T }, () => this.toggle({ tab: "night" }));

		const render = () => this.render();
		this.gui.GetPropertyChangedSignal("AbsoluteSize").Connect(render);
		GuiService.GetPropertyChangedSignal("TopbarInset").Connect(render);
		UserInputService.GetPropertyChangedSignal("PreferredInput").Connect(render);

		waitForRemote(RemoteName.Family).OnClientEvent.Connect((view) => {
			this.view = view as FamilyView;
			this.waiting = undefined;
			const { night } = this.view.state;
			hud.setNight(night);
			hud.setFaces(
				this.view.state.recruits.map((each) => ({
					name: firstName(each.name),
					person: dressOf(each, "field"),
				})),
			);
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
			if (!this.open) this.toggle({ tab: name as ScreenName });
		});
		waitForRemote(RemoteName.Card).OnClientEvent.Connect((card) => {
			if (this.open || this.isReading() || this.view === undefined || this.view.busy) return;
			this.card = card as CardView;
			this.render();
		});
		RunService.RenderStepped.Connect((dt) => {
			const close = this.closeUp.target() !== undefined;
			const eye = this.closeUp.step(dt);
			if (close && eye === undefined && this.closeUp.target() === undefined) this.render();
			const look = this.closeUp.target() ?? (this.plays ? this.talk?.look : undefined);
			const from = eye ?? Workspace.CurrentCamera?.CFrame.Position;
			if (look !== undefined && from !== undefined)
				showClearly({
					eye: from,
					ends: [look],
					keep: [],
					over: { room: eye !== undefined ? CLOSE_BY : undefined, boss: "seen" },
				});
		});
		waitForRemote(RemoteName.Talk).OnClientEvent.Connect((talk?: Conversation) => {
			if (talk === undefined) {
				this.dropGame();
				return;
			}
			this.open = false;
			this.talk = talk;
			if (talk.look !== undefined) {
				if (talk.about === "hand") this.closeUp.begin(talk.look);
				else turnCamera(talk.look);
			}
			this.render();
		});
		Players.LocalPlayer.GetAttributeChangedSignal(PlayerAttribute.RaidRole).Connect(() => this.render());
		this.challengeRemote.OnClientEvent.Connect((invitation) => {
			this.invitation = invitation as Invitation | undefined;
			this.render();
		});
		this.rescueRemote.OnClientEvent.Connect((prompt) => {
			this.rescue = prompt as RescuePrompt | undefined;
			this.render();
		});
		// A refusal comes back as a notice, and nothing else changes.
		waitForRemote(RemoteName.Notice).OnClientEvent.Connect(() => {
			if (this.waiting === undefined) return;
			this.waiting = undefined;
			this.render();
		});
		this.render();
	}

	/** The Boss walked away from a game. Anything else they were asked stays. */
	private dropGame(): void {
		if (this.talk === undefined || !isGame(this.talk)) return;
		this.closeUp.endIn(0);
		this.talk = undefined;
		this.render();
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

	/** Open the back room at this place, or close it. Nothing opens over a report or a rescue. */
	private toggle(place: Place): void {
		if (this.view === undefined || this.view.busy || this.isReading()) return;
		this.open = !this.open;
		this.start = place;
		if (this.open && place.tab === "raid") this.scout();
		this.render();
	}

	private scout(): void {
		if (os.clock() - this.scoutedAt < SCOUT_SECONDS) return;
		this.scoutedAt = os.clock();
		this.listRemote.FireServer();
	}

	private request(request: ManageRequest): void {
		this.sent(() => this.manage.FireServer(request));
	}

	private sent(fire: () => void): void {
		if (this.waiting !== undefined || os.clock() - this.askedAt < DOUBLE_TAP_SECONDS) return;
		this.askedAt = os.clock();
		const asked = ++this.asked;
		this.waiting = asked;
		fire();
		task.delay(ANSWER_SECONDS, () => {
			if (this.waiting !== asked) return;
			this.waiting = undefined;
			this.render();
		});
		this.render();
	}

	/** On a night every answer is the next view, so it waits for that as well. */
	private askNight(request: NightRequest): void {
		this.sent(() => this.nightRemote.FireServer(request));
	}

	/** Go on from a report to a place in the back room, or back to the street. */
	private leave(goTo: Place | undefined): void {
		if (goTo !== undefined && this.view?.busy === false) {
			this.start = goTo;
			this.open = true;
			if (goTo.tab === "raid") this.scout();
		}
		this.render();
	}

	/** Roblox draws the thumbstick, chat and player list on top of everything, so put them away meanwhile. */
	private clearTheWay(covered: boolean): void {
		if (covered === this.covered) return;
		this.covered = covered;
		showRobloxScreens(!covered);
		// Its buttons would still answer from behind a page.
		this.hud.setShown(!covered, "page");
		if (!covered) this.hud.remind();
	}

	private render(): void {
		this.hud.showMenus(this.view !== undefined && !this.view.busy);
		// During a game people still have to be able to walk away.
		const plays = this.talk !== undefined && isGame(this.talk);
		this.plays = plays;
		this.hud.setShown(!plays && this.closeUp.target() === undefined, "close up");
		const playing = Players.LocalPlayer.GetAttribute(PlayerAttribute.RaidRole) !== undefined;
		// A choice covers the screen at once: the place behind it is being taken down.
		const night = this.view?.state.night;
		this.onRoad = night !== undefined && (night.phase === "choose" || !playing);
		this.clearTheWay(this.open || this.onRoad || (this.isReading() && !plays));
		const app = React.createElement(App, {
			screen: this.gui.AbsoluteSize,
			menuEnd: GuiService.TopbarInset.Min.X,
			view: this.view,
			waiting: this.waiting !== undefined,
			open: this.open,
			start: this.start,
			report: this.report,
			rescue: this.rescue,
			raidReport: this.raidReport,
			card: this.card,
			talk: this.talk,
			invitation: this.invitation,
			board: this.board,
			onClose: () => {
				this.open = false;
				this.render();
			},
			onReportRead: (goTo) => {
				this.report = undefined;
				this.manage.FireServer({ kind: "report read" } satisfies ManageRequest);
				if (
					goTo === undefined &&
					!this.offeredLook &&
					this.view?.busy === false &&
					firstLookProblem(this.view.state) === undefined
				) {
					this.offeredLook = true;
					this.leave({ tab: "style" });
				} else this.leave(goTo);
			},
			onRaidReportRead: (goTo) => {
				this.raidReport = undefined;
				this.manage.FireServer({ kind: "seen" } satisfies ManageRequest);
				this.leave(goTo);
			},
			onCardRead: (goTo) => {
				this.card = undefined;
				this.leave(goTo);
			},
			onTalk: (choice) => {
				const { talk } = this;
				this.talk = undefined;
				this.render();
				// In a game somebody is waiting, so "not now" is an answer, too.
				this.closeUp.endIn(choice !== undefined ? SEES_THE_HANDS : 0);
				const said = choice ?? (talk !== undefined && isGame(talk) ? -1 : undefined);
				if (talk !== undefined && said !== undefined) {
					this.manage.FireServer({ kind: "answer", id: talk.id, about: talk.about, choice: said });
				}
			},
			onRequest: (request) => this.request(request),
			onRescue: (answer: RescueAnswer) => this.rescueRemote.FireServer(answer),
			onChallenge: (request: ChallengeRequest) => this.challengeRemote.FireServer(request),
			onScout: () => this.scout(),
			onRaid: (request: RaidRequest) => this.raidRemote.FireServer(request),
			onNight: (request: NightRequest) => this.askNight(request),
			onRoad: this.onRoad,
		});
		this.root.render(createPortal(app, this.gui));
	}
}
