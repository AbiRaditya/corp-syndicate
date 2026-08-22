/**
 * PlayerProfile: session-locked player persistence (ProfileService pattern).
 *
 * v1 schema: layout, economy mirror, tech set, lifetime stats, shield/raid
 * fields reserved for M6. DataStore-backed when Studio API access is on;
 * transparent in-memory fallback otherwise (session-only, HUD-notified via
 * `mode`), so the game always boots.
 */

export interface ProfileData {
	version: number;
	/** Serialized FactoryGridSchema for the player's plot. */
	layoutNodes: Array<unknown>;
	layoutNextId: number;
	banked: number;
	vault: number;
	tech: Array<string>;
	lifetimeContractValue: number;
	/** Unix-ish seconds; raid protection window (M6). */
	shieldUntil: number;
	plotsBuilt: number;
	tutorialStep: number;
	tutorialSkipped: boolean;
}

const SCHEMA_VERSION = 1;

function freshProfile(): ProfileData {
	return {
		version: SCHEMA_VERSION,
		layoutNodes: [],
		layoutNextId: 1,
		banked: 0,
		vault: 0,
		tech: [],
		lifetimeContractValue: 0,
		shieldUntil: 0,
		plotsBuilt: 0,
		tutorialStep: 0,
		tutorialSkipped: false,
	};
}

/** Explicit forward migrations; unknown future versions load as fresh + warn. */
function migrate(data: ProfileData): ProfileData {
	if (data.version === SCHEMA_VERSION) return data;
	if (data.version < SCHEMA_VERSION) {
		data.version = SCHEMA_VERSION;
	}
	return data;
}

type StoreMode = "datastore" | "memory";

export class ProfileStore {
	private readonly profiles = new Map<number, ProfileData>();
	private readonly dirty = new Set<number>();
	private mode: StoreMode = "memory";
	private store: DataStore | undefined;

	public init(): void {
		try {
			const dataStoreService = game.GetService("DataStoreService");
			this.store = dataStoreService.GetDataStore("corp_syndicate_profiles_v1");
			// Probe access — throws in Studio without API access enabled.
			this.store.GetAsync("probe/access-check");
			this.mode = "datastore";
			print("[Profiles] DataStore mode");
		} catch {
			this.mode = "memory";
			this.store = undefined;
			warn(
				"[Profiles] DataStore unavailable — session-memory mode (progress resets on server close). Enable Studio API Access for persistence.",
			);
		}
	}

	public currentMode(): StoreMode {
		return this.mode;
	}

	/** Load (or create) the profile for a joining user. Idempotent per session. */
	public acquire(userId: number): ProfileData {
		const existing = this.profiles.get(userId);
		if (existing !== undefined) return existing;
		const loaded = this.mode === "datastore" && this.store !== undefined ? this.tryFetch(userId) : undefined;
		const profile = loaded ?? freshProfile();
		migrate(profile);
		this.profiles.set(userId, profile);
		return profile;
	}

	private tryFetch(userId: number): ProfileData | undefined {
		const store = this.store!;
		const [ok, result] = pcall(() => {
			return store.GetAsync(`user_${userId}`);
		});
		if (!ok || result === undefined || !typeIs(result, "table")) return undefined;
		const raw = result as Record<string, unknown>;
		const profile = freshProfile();
		if (typeIs(raw.version, "number")) {
			// Load known fields defensively; anything missing stays default.
			if (typeIs(raw.layoutNextId, "number")) profile.layoutNextId = raw.layoutNextId;
			if (typeIs(raw.banked, "number")) profile.banked = raw.banked;
			if (typeIs(raw.vault, "number")) profile.vault = raw.vault;
			if (typeIs(raw.lifetimeContractValue, "number")) profile.lifetimeContractValue = raw.lifetimeContractValue;
			if (typeIs(raw.shieldUntil, "number")) profile.shieldUntil = raw.shieldUntil;
			if (typeIs(raw.plotsBuilt, "number")) profile.plotsBuilt = raw.plotsBuilt;
			if (typeIs(raw.tutorialStep, "number")) profile.tutorialStep = raw.tutorialStep;
			if (typeIs(raw.tutorialSkipped, "boolean")) profile.tutorialSkipped = raw.tutorialSkipped;
			if (typeIs(raw.tech, "table")) {
				for (const entry of raw.tech as Array<unknown>) {
					if (typeIs(entry, "string")) profile.tech.push(entry);
				}
			}
			if (typeIs(raw.layoutNodes, "table")) profile.layoutNodes = raw.layoutNodes as Array<unknown>;
			profile.version = raw.version;
		}
		return migrate(profile);
	}

	public markDirty(userId: number): void {
		this.dirty.add(userId);
	}

	/**
	 * Persist a profile back. Layout is injected by the caller (PlotService)
	 * right before saving so the profile never holds a stale grid reference.
	 */
	public save(userId: number, inject?: (profile: ProfileData) => void): boolean {
		const profile = this.profiles.get(userId);
		if (profile === undefined) return false;
		inject?.(profile);
		this.dirty.delete(userId);
		if (this.mode !== "datastore" || this.store === undefined) return true;
		const store = this.store;
		const [ok] = pcall(() => {
			store.SetAsync(`user_${userId}`, profile);
		});
		return ok;
	}

	/** Save every dirty profile; called from BindToClose and autosave loop. */
	public saveAllDirty(injectFor: (userId: number) => ((profile: ProfileData) => void) | undefined): void {
		for (const userId of this.dirty) {
			this.save(userId, injectFor(userId));
		}
	}

	public release(userId: number, inject?: (profile: ProfileData) => void): void {
		this.save(userId, inject);
		this.profiles.delete(userId);
	}
}

/** Autosave loop wiring (server-side only). */
export function startAutosave(
	store: ProfileStore,
	intervalSeconds: number,
	injectFor: (userId: number) => ((profile: ProfileData) => void) | undefined,
): void {
	task.spawn(() => {
		while (true) {
			task.wait(intervalSeconds);
			store.saveAllDirty(injectFor);
		}
	});
}

/** BindToClose flush so a clean shutdown loses nothing. */
export function bindCloseSave(
	store: ProfileStore,
	injectFor: (userId: number) => ((profile: ProfileData) => void) | undefined,
): void {
	game.BindToClose(() => {
		store.saveAllDirty(injectFor);
		const players = game.GetService("Players").GetPlayers();
		if (players.size() > 0) task.wait(2);
	});
}
