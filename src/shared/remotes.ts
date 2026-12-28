/**
 * RemoteEvent registry. The server creates every event at boot and clients wait
 * for the same names. Clients only ask; the server decides.
 */

const FOLDER_NAME = "Remotes";

export const enum RemoteName {
	/** Client → server, no payload: do whatever the action button means here. */
	Action = "Action",
	/** Client → server: boolean, whether the player wants to sprint. */
	Sprint = "Sprint",
	/** Client → server: the Vector3 being aimed at. The server traces the shot itself. */
	Attack = "Attack",
	/** Client → server, no payload. */
	Shove = "Shove",
	/** Client → server, no payload. */
	Reload = "Reload",
	/** Client → server: (slot 1 | 2, Vector3). The server works out which order that means. */
	Order = "Order",
	/** Client → server: slot to call back, or 0 for everyone. */
	Regroup = "Regroup",
	/** Client → server: slot 0 (Boss), 1 or 2. Steps to the next weapon. */
	Loadout = "Loadout",
	/** Server → client: something to see or hear. Never changes the game. */
	Effect = "Effect",
}

export type EffectName = "shot" | "swing" | "hit" | "down" | "shove" | "reload";

const SERVER_CREATED: ReadonlyArray<RemoteName> = [
	RemoteName.Action,
	RemoteName.Sprint,
	RemoteName.Attack,
	RemoteName.Shove,
	RemoteName.Reload,
	RemoteName.Order,
	RemoteName.Regroup,
	RemoteName.Loadout,
	RemoteName.Effect,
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
	folder.Parent = game.GetService("ReplicatedStorage");
	return remotes;
}

/** Client-side: wait for one remote by name. */
export function waitForRemote(name: RemoteName): RemoteEvent {
	const folder = game.GetService("ReplicatedStorage").WaitForChild(FOLDER_NAME);
	return folder.WaitForChild(name) as RemoteEvent;
}
