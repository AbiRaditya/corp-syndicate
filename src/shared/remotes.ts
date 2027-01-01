/**
 * RemoteEvent registry. The server creates every event at boot and clients wait
 * for the same names. Clients only ask; the server decides.
 */

import { RivalCard } from "shared/defense/sheet";

const FOLDER_NAME = "Remotes";
/** Where cars are, many times a second. A message that gets lost is soon followed by the next. */
const TRAFFIC = "Traffic";

export const enum RemoteName {
	/** Client → server: boolean, whether the action button is held. The server knows what it does here. */
	Action = "Action",
	/** Client → server: boolean, whether the player wants to sprint. */
	Sprint = "Sprint",
	/** Client → server: "light" or "heavy". */
	Strike = "Strike",
	/** Client → server: boolean, whether the guard is held up. */
	Guard = "Guard",
	/** Client → server: the Vector3 being aimed at, and the id of whoever is there. The server traces the shot itself. */
	Shoot = "Shoot",
	/** Client → server, no payload: take the gun out, or put it away. */
	Draw = "Draw",
	/** Server → client: a FightEvent. */
	Fight = "Fight",
	/** Client → server, no payload. */
	Reload = "Reload",
	/** Client → server: (slot 1 | 2, Vector3). The server works out which order that means. */
	Order = "Order",
	/** Client → server: slot to call back, or 0 for everyone. */
	Regroup = "Regroup",
	/** Everyone who is ready goes. */
	Signal = "Signal",
	/** Client → server: slot 0 (Boss) or 1 to 4. Steps to the next weapon. */
	Loadout = "Loadout",
	/** Client → server, no payload: who can I raid? Server → client: RaidBoard. */
	RaidList = "RaidList",
	/** Client → server: RaidRequest. A refusal comes back as a Notice. */
	RaidStart = "RaidStart",
	/** Client → server, no payload: raiders switch to the other way in while preparing. */
	Entry = "Entry",
	/** Client → server, no payload: the owner joins the defense. */
	Defend = "Defend",
	/** Server → client: a RaidReport, or a RaidOutcome with practice set. */
	RaidResult = "RaidResult",
	/** Server → client: a short message for this player. */
	Notice = "Notice",
	/** Server → client: FamilyView. */
	Family = "Family",
	/** Client → server: ManageRequest. A refusal comes back as a Notice. */
	Manage = "Manage",
	/** Client → server: a NightRequest. Everything about a night comes back with the FamilyView, and a refusal as a Notice. */
	Night = "Night",
	/** Server → client: the Report of a finished job or raid, or the NightReport of a whole night. */
	Report = "Report",
	/** Server → client: RescuePrompt, or nothing to close it. Client → server: RescueAnswer. */
	Rescue = "Rescue",
	/** Server → client: ScreenName, because the Boss walked up to the door that opens it. */
	Screen = "Screen",
	/** Server → client: who speaks and what they say. Shown as a caption. */
	Caption = "Caption",
	/** Server → client: CardView, because the player tapped a parked car or the recruit beside it. */
	Card = "Card",
	/** Client → server: ChallengeRequest. Server → client: Invitation, or nothing to close it. */
	Challenge = "Challenge",
	/** Server → client: a Conversation that waits for an answer. */
	Talk = "Talk",
	/** Server → client: something to see or hear. Never changes the game. */
	Effect = "Effect",
	/** Small things that move by themselves in a pool hall. */
	Glide = "Glide",
	/** A game of pool: how a shot starts, for everybody, and what the player at the table does. */
	Pool = "Pool",
	/** Server → client: a Show, or the run of one to stop. Client → server: (run, Answer), once it is over here. */
	Cinematic = "Cinematic",
	/** Server → client: ToyNews, about the things at home. Client → server: a ToyAsk from whoever has hold of one. */
	Toy = "Toy",
	/** Client → server: where to toss something. Server → client: a WatchEvent. */
	Watch = "Watch",
	/** Server → client: a ThingEvent, about what people do with the things in a room. */
	Things = "Things",
}

/** Screens that a door on the Strip opens. */
export type ScreenName = "family" | "style" | "gear" | "memorial";

/** The families a Boss can look at, those open to a raid first. */
export interface RaidBoard {
	readonly cards: ReadonlyArray<RivalCard>;
}

export interface RaidRequest {
	readonly target: number;
	/** Up to two recruits from the field crew. */
	readonly crew: ReadonlyArray<number>;
	/** The seal of the card the Boss agreed to. */
	readonly seal: string;
}

/** "dock" is where the first crate was picked up, for a family with Dock watch. */
export type EffectName = "alarm" | "dock";

const SERVER_CREATED: ReadonlyArray<RemoteName> = [
	RemoteName.Action,
	RemoteName.Sprint,
	RemoteName.Strike,
	RemoteName.Guard,
	RemoteName.Shoot,
	RemoteName.Draw,
	RemoteName.Fight,
	RemoteName.Reload,
	RemoteName.Order,
	RemoteName.Regroup,
	RemoteName.Signal,
	RemoteName.Loadout,
	RemoteName.RaidList,
	RemoteName.RaidStart,
	RemoteName.Entry,
	RemoteName.Defend,
	RemoteName.RaidResult,
	RemoteName.Notice,
	RemoteName.Family,
	RemoteName.Manage,
	RemoteName.Night,
	RemoteName.Report,
	RemoteName.Rescue,
	RemoteName.Screen,
	RemoteName.Caption,
	RemoteName.Card,
	RemoteName.Challenge,
	RemoteName.Talk,
	RemoteName.Effect,
	RemoteName.Glide,
	RemoteName.Pool,
	RemoteName.Cinematic,
	RemoteName.Toy,
	RemoteName.Watch,
	RemoteName.Things,
];

/** Server-side: create the remotes folder and all events. */
export function createRemotes(): Map<RemoteName, RemoteEvent> {
	const folder = new Instance("Folder");
	folder.Name = FOLDER_NAME;
	const remotes = new Map<RemoteName, RemoteEvent>();
	for (const name of SERVER_CREATED) {
		const remote = new Instance("RemoteEvent");
		remote.Name = name;
		remote.Parent = folder;
		remotes.set(name, remote);
	}
	const traffic = new Instance("UnreliableRemoteEvent");
	traffic.Name = TRAFFIC;
	traffic.Parent = folder;
	folder.Parent = game.GetService("ReplicatedStorage");
	return remotes;
}

/** Both sides: where the cars of a chase are. */
export function waitForTraffic(): UnreliableRemoteEvent {
	const folder = game.GetService("ReplicatedStorage").WaitForChild(FOLDER_NAME);
	return folder.WaitForChild(TRAFFIC) as UnreliableRemoteEvent;
}

/** Client-side: wait for one remote by name. */
export function waitForRemote(name: RemoteName): RemoteEvent {
	const folder = game.GetService("ReplicatedStorage").WaitForChild(FOLDER_NAME);
	return folder.WaitForChild(name) as RemoteEvent;
}
