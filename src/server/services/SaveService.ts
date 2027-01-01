/**
 * Loading and saving families, and everything servers have to agree on: who
 * can be raided, who is being raided, and how each raid ended. A load that
 * fails never turns into an empty family.
 */

import ProfileStore from "server/vendor/ProfileStore";
import { FamilyState } from "shared/family/familyTypes";
import { newFamily, SAVE_VERSION } from "shared/family/familyRules";
import { bringUpToDate } from "shared/family/saves";
import { SAVE_ROUND } from "shared/family/testRound";
import { Rng } from "shared/rng";
import { RaidOutcome } from "shared/raid/settlement";

const DataStoreService = game.GetService("DataStoreService");
const MemoryStoreService = game.GetService("MemoryStoreService");
const Workspace = game.GetService("Workspace");
const WRITE_TRIES = 3;
const LISTED = 50;

interface SaveFile {
	family?: FamilyState;
}

/** What one server leaves for a family that may be anywhere. */
interface RaidMessage {
	readonly kind: "raid";
	readonly outcome: RaidOutcome;
}

const store = ProfileStore.New<SaveFile>(`Families-${SAVE_ROUND}`, {});
ProfileStore.OnError.Connect((message, _, key) => warn(`[Save] ${key}: ${message}`));

export interface OpenSave {
	readonly state: FamilyState;
	/** Whether changes still reach the save. */
	readonly isOpen: () => boolean;
	/** Save now, for moments that matter. */
	readonly saveNow: () => void;
	/** Whether Roblox has confirmed a save in which this is true. */
	readonly isSaved: (test: (state: FamilyState) => boolean) => boolean;
	readonly close: () => void;
	/** The server is closing under them: the last moment in which a change is still saved. Must not yield. */
	readonly onShutdown: (last: () => void) => void;
	/** Hear about raids that ended while nobody was home. The earliest come right away. */
	readonly onRaid: (settle: (outcome: RaidOutcome) => void) => void;
}

function keyOf(id: number): string {
	return `family_${id}`;
}

function waitForStore(): void {
	while (ProfileStore.DataStoreState === "NotReady") task.wait(0.1);
}

/** False in a place that cannot save, such as an unpublished test. */
export function savesAreReal(): boolean {
	return ProfileStore.DataStoreState === "Access";
}

/** Hear when Roblox stops storing saves for a while, and when it does again. */
export function onSavingTrouble(tell: (failing: boolean) => void): void {
	ProfileStore.OnCriticalToggle.Connect(tell);
}

/** Yields. Undefined when the family could not be opened, so the player must not play. */
export function openSave(player: Player): OpenSave | undefined {
	waitForStore();
	const profile = store.StartSessionAsync(keyOf(player.UserId), {
		Cancel: () => player.Parent === undefined,
	});
	if (profile === undefined) return undefined;
	if ((profile.Data.family?.version ?? 0) > SAVE_VERSION) {
		// Saved by a newer version of the game: touching it could lose what this one doesn't know.
		profile.EndSession();
		return undefined;
	}
	if (player.UserId > 0) profile.AddUserId(player.UserId);
	const now = Workspace.GetServerTimeNow();
	const state = profile.Data.family ?? newFamily(player.DisplayName, now, new Rng(os.clock() * 1e6 + player.UserId));
	const [ready, problem] = pcall(() => bringUpToDate(state));
	if (!ready) {
		// Put back exactly what was loaded, so a fixed version of the game can still open it.
		warn(`[Save] ${keyOf(player.UserId)} could not be brought up to date: ${problem}`);
		profile.Data.family = profile.LastSavedData.family;
		profile.EndSession();
		return undefined;
	}
	profile.Data.family = state;
	let closing = false;
	profile.OnSessionEnd.Connect(() => {
		if (!closing) player.Kick("Your family was opened on another server. Please join again.");
	});
	return {
		state,
		isOpen: () => profile.IsActive(),
		saveNow: () => {
			if (profile.IsActive()) profile.Save();
		},
		isSaved: (test) => {
			const { family } = profile.LastSavedData;
			return family !== undefined && test(family);
		},
		close: () => {
			closing = true;
			profile.EndSession();
		},
		onShutdown: (last) => {
			profile.OnLastSave.Connect((reason) => {
				if (reason === "Shutdown") last();
			});
		},
		onRaid: (settle) => {
			profile.MessageHandler((message, processed) => {
				const { kind, outcome } = message as RaidMessage;
				if (kind === "raid") settle(outcome);
				processed();
			});
		},
	};
}

/** Yields. Someone else's family as last saved. "online" when a server has it open. */
export function peek(id: number): FamilyState | "online" | undefined {
	waitForStore();
	const profile = store.GetAsync(keyOf(id));
	if (profile?.Data.family === undefined || profile.Data.family.version > SAVE_VERSION) return undefined;
	if (profile.Session !== undefined) return "online";
	const { family } = profile.Data;
	return pcall(() => bringUpToDate(family))[0] ? family : undefined;
}

/** Try something with Roblox's services a few times. Yields. */
function insist(what: string, attempt: () => void): boolean {
	for (let i = 0; i < WRITE_TRIES; i++) {
		const [ok, problem] = pcall(attempt);
		if (ok) return true;
		warn(`[Save] ${what}: ${problem}`);
		task.wait(1 + i);
	}
	return false;
}

// ── The list of districts that can be raided ───────────────────────────────

/** Stand in for the real stores where nothing can be saved. */
const memoryList = new Map<number, number>();
const memoryResults = new Map<string, RaidOutcome>();
const memoryLocks = new Map<number, number>();

/** Yields. From now on other servers can find this family. */
export function enlist(id: number, strength: number): void {
	memoryList.set(id, strength);
	if (!savesAreReal() || id <= 0) return;
	insist(`list ${id}`, () =>
		DataStoreService.GetOrderedDataStore(`Districts-${SAVE_ROUND}`).SetAsync(tostring(id), math.floor(strength)),
	);
}

/** Yields. Ids of families that can be raided, the closest in strength first. */
export function listed(strength: number): Array<number> {
	const found = new Array<{ id: number; strength: number }>();
	if (!savesAreReal()) {
		for (const [id, theirs] of memoryList) found.push({ id, strength: theirs });
	} else {
		pcall(() => {
			const pages = DataStoreService.GetOrderedDataStore(`Districts-${SAVE_ROUND}`).GetSortedAsync(false, LISTED);
			for (const { key, value } of pages.GetCurrentPage() as Array<{ key: string; value: number }>) {
				found.push({ id: tonumber(key)!, strength: value });
			}
		});
	}
	found.sort((a, b) => math.abs(a.strength - strength) < math.abs(b.strength - strength));
	return found.map((each) => each.id);
}

// ── One raid at a time ─────────────────────────────────────────────────────

/** Yields. Claim a family nobody is home at, so no other server can raid it. */
export function lockDistrict(id: number, seconds: number): boolean {
	const now = Workspace.GetServerTimeNow();
	if (!savesAreReal()) {
		if ((memoryLocks.get(id) ?? 0) > now) return false;
		memoryLocks.set(id, now + seconds);
		return true;
	}
	let mine = false;
	const [ok] = pcall(() => {
		MemoryStoreService.GetHashMap(`RaidLocks-${SAVE_ROUND}`).UpdateAsync(
			tostring(id),
			(busyTill: unknown) => {
				mine = !typeIs(busyTill, "number") || busyTill <= now;
				return mine ? now + seconds : undefined;
			},
			seconds,
		);
	});
	return ok && mine;
}

/** Yields. */
export function unlockDistrict(id: number): void {
	memoryLocks.delete(id);
	if (savesAreReal()) {
		insist(`unlock ${id}`, () =>
			MemoryStoreService.GetHashMap(`RaidLocks-${SAVE_ROUND}`).RemoveAsync(tostring(id)),
		);
	}
}

/** Yields. Seconds until a raid on this family has to be over. 0 when there is none. */
export function lockedFor(id: number): number {
	const now = Workspace.GetServerTimeNow();
	if (!savesAreReal()) return math.max(0, (memoryLocks.get(id) ?? 0) - now);
	const [ok, busyTill] = pcall(() => MemoryStoreService.GetHashMap(`RaidLocks-${SAVE_ROUND}`).GetAsync(tostring(id)));
	return ok && typeIs(busyTill, "number") ? math.max(0, busyTill - now) : 0;
}

// ── Raid results ───────────────────────────────────────────────────────────

/**
 * Yields. A raid's result is written down once, before either family changes.
 * If this fails, nothing changes hands.
 */
export function recordRaid(outcome: RaidOutcome): boolean {
	if (!savesAreReal()) {
		memoryResults.set(outcome.id, outcome);
		return true;
	}
	return insist(`raid ${outcome.id}`, () =>
		DataStoreService.GetDataStore(`RaidResults-${SAVE_ROUND}`).SetAsync(outcome.id, outcome),
	);
}

/** Yields. "unknown" means Roblox could not say, so ask again later. */
export function readRaid(id: string): RaidOutcome | "none" | "unknown" {
	if (!savesAreReal()) return memoryResults.get(id) ?? "none";
	const [ok, value] = pcall(
		() => DataStoreService.GetDataStore(`RaidResults-${SAVE_ROUND}`).GetAsync<RaidOutcome>(id)[0],
	);
	if (!ok) return "unknown";
	return (value as RaidOutcome | undefined) ?? "none";
}

/** Yields. Leave a raid's result for a family that was away. Safe to send twice. False when the server is closing. */
export function sendRaid(outcome: RaidOutcome): boolean {
	const message: RaidMessage = { kind: "raid", outcome };
	return store.MessageAsync(keyOf(outcome.defenderId), message);
}
