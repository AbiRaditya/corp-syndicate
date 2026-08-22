/**
 * RemoteEvent registry, v2.
 *
 * The server creates every event under ReplicatedStorage/FactoryRemotes at
 * boot; clients WaitForChild the same names. All gameplay requests travel
 * through BuildRequest-style payloads validated server-side by RemoteGuard —
 * clients own only ghosts, camera and UI.
 */

const FOLDER_NAME = "FactoryRemotes";

export const enum RemoteName {
	// ── Server → client ────────────────────────────────────────────────
	/** Full Array<PlacedNodeSchema> for one plot: (plotIndex, nodes). */
	LayoutSync = "LayoutSync",
	/** Per-plot snapshot: (plotIndex, FactorySnapshot). */
	Snapshot = "Snapshot",
	/** ContractsUpdate (per-player from M2; global until then). */
	Contracts = "Contracts",
	/** Result of a build request: BuildResult. */
	BuildResult = "BuildResult",
	/** Which plot the player owns / current visit state: PlotAssignment. */
	PlotAssignment = "PlotAssignment",

	// ── Client → server ────────────────────────────────────────────────
	/** PlaceNode at a WORLD cell: BuildPlaceRequest. */
	BuildPlace = "BuildPlace",
	/** Remove node at a WORLD cell: BuildRemoveRequest. */
	BuildRemove = "BuildRemove",
	/** Edit splitter rules: ConfigureSplitterRequest. */
	ConfigureSplitter = "ConfigureSplitter",
	/** Batched drag-paint places: Array<BuildPlaceRequest>. */
	BuildPlaceBatch = "BuildPlaceBatch",
	/** Client asks for one machine's live data: (cellX, cellZ, tag) → InspectView. */
	Inspect = "Inspect",
	/** Economy actions: ({ action: "collect" } | { action: "tech", techId }) → EconomyResult. */
	Economy = "Economy",
	// ── M5 espionage ──
	/** Spy actions: ({action:"scan"|"detain"|"bail", ...}) → SpyResult. */
	SpyAction = "SpyAction",
	/** Owner notifications: suspicion pings { plotIndex, cellX, cellZ, phase }. */
	SuspicionPing = "SuspicionPing",
	// ── M6 raids ──
	/** Raid terminal actions: scout/plan/launch/replay → RaidResult. */
	RaidAction = "RaidAction",
	// ── Tutorial ──
	/** Server → client: full tutorial state (beats, current index, skipped). */
	TutorialSync = "TutorialSync",
	/** Client → server: advance/skip requests. */
	TutorialAction = "TutorialAction",
}

export type AnyRemotePayload = Array<unknown> | number | string | boolean;

/** Names the server must create. Order-stable for deterministic boot. */
const SERVER_CREATED: ReadonlyArray<RemoteName> = [
	RemoteName.LayoutSync,
	RemoteName.Snapshot,
	RemoteName.Contracts,
	RemoteName.BuildResult,
	RemoteName.PlotAssignment,
	RemoteName.BuildPlace,
	RemoteName.BuildRemove,
	RemoteName.ConfigureSplitter,
	RemoteName.BuildPlaceBatch,
	RemoteName.Inspect,
	RemoteName.Economy,
	RemoteName.SpyAction,
	RemoteName.SuspicionPing,
	RemoteName.RaidAction,
	RemoteName.TutorialSync,
	RemoteName.TutorialAction,
];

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
	for (const name of SERVER_CREATED) {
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
