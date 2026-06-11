/**
 * RemoteEvent registry. The server creates the events under a folder in
 * ReplicatedStorage; clients block on WaitForChild for the same names.
 */

const FOLDER_NAME = "FactoryRemotes";

export const enum RemoteName {
	/** Server → client: full Array<PlacedNodeSchema> layout (on join and on edits). */
	LayoutSync = "LayoutSync",
	/** Server → client: FactorySnapshot at SNAPSHOT_INTERVAL. */
	Snapshot = "Snapshot",
	/** Server → client: ContractsUpdate. */
	Contracts = "Contracts",
}

const REMOTE_NAMES: ReadonlyArray<RemoteName> = [RemoteName.LayoutSync, RemoteName.Snapshot, RemoteName.Contracts];

/** Server-side: create (or reuse) the remotes folder and all events. */
export function createRemotes(): Map<RemoteName, RemoteEvent> {
	const replicatedStorage = game.GetService("ReplicatedStorage");
	let folder = replicatedStorage.FindFirstChild(FOLDER_NAME) as Folder | undefined;
	if (folder === undefined) {
		folder = new Instance("Folder");
		folder.Name = FOLDER_NAME;
		folder.Parent = replicatedStorage;
	}
	const remotes = new Map<RemoteName, RemoteEvent>();
	for (const name of REMOTE_NAMES) {
		let remote = folder.FindFirstChild(name) as RemoteEvent | undefined;
		if (remote === undefined) {
			remote = new Instance("RemoteEvent");
			remote.Name = name;
			remote.Parent = folder;
		}
		remotes.set(name, remote);
	}
	return remotes;
}

/** Client-side: wait for one remote by name. */
export function waitForRemote(name: RemoteName): RemoteEvent {
	const replicatedStorage = game.GetService("ReplicatedStorage");
	const folder = replicatedStorage.WaitForChild(FOLDER_NAME);
	return folder.WaitForChild(name) as RemoteEvent;
}
