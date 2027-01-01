/**
 * Types for the parts of ProfileStore this game uses. The module itself is
 * loleris's original, unchanged: github.com/MadStudioRoblox/ProfileStore
 */

interface Connection {
	Disconnect(): void;
}

interface Signal<T extends Array<unknown> = []> {
	Connect(listener: (...values: T) => void): Connection;
}

declare namespace ProfileStore {
	interface Profile<T extends object> {
		Data: T;
		readonly OnSessionEnd: Signal;
		/** Right before the last save, while changes still reach it. */
		readonly OnLastSave: Signal<[reason: "Manual" | "External" | "Shutdown"]>;
		IsActive(): boolean;
		EndSession(): void;
		AddUserId(userId: number): void;
		Save(): void;
		/** What Roblox has confirmed it stored. */
		readonly LastSavedData: T;
		/** The server that has this family open, if any. */
		readonly Session: { readonly PlaceId: number; readonly JobId: string } | undefined;
		/** Runs for every message left for this family, old and new. Each comes back until processed() is called. */
		MessageHandler(handler: (message: unknown, processed: () => void) => void): void;
	}

	interface Store<T extends object> {
		/** Yields. Undefined when it was cancelled or the server is closing. */
		StartSessionAsync(key: string, params?: { readonly Cancel?: () => boolean }): Profile<T> | undefined;
		/** Yields. A read-only copy, whoever has it open. Undefined when there is no such save. */
		GetAsync(key: string): Profile<T> | undefined;
		/** Yields. Leave a message for a family, whether or not it is open anywhere. */
		MessageAsync(key: string, message: object): boolean;
	}

	/** "Access" means saves are real. In an unpublished place they last until the server closes. */
	const DataStoreState: "NotReady" | "NoInternet" | "NoAccess" | "Access";
	const OnError: Signal<[message: string, storeName: string, profileKey: string]>;
	/** True after several failures in a short time, false once they stop. */
	const OnCriticalToggle: Signal<[isCritical: boolean]>;
	function New<T extends object>(name: string, template: T): Store<T>;
}

export = ProfileStore;
