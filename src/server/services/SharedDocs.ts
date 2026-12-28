/**
 * Small records that every server reads and changes, such as an alliance or
 * this weekend's Motor Show. Where nothing can be saved they live in memory,
 * so everything still works in a test place.
 */

import { savesAreReal } from "server/services/SaveService";
import { SAVE_ROUND } from "shared/family/testRound";

const DataStoreService = game.GetService("DataStoreService");
const TRIES = 3;

/** Roblox also lets the change hand back who the data is about. Nothing here is about one person only. */
interface Updates {
	UpdateAsync(key: string, change: (before: unknown) => unknown): void;
}

export class SharedDocs<T extends object> {
	private readonly here = new Map<string, T>();

	constructor(private readonly name: string) {}

	/** Yields. Undefined when there is none, or when it could not be reached. */
	public read(key: string): T | undefined {
		if (!savesAreReal()) return this.here.get(key);
		for (let i = 0; i < TRIES; i++) {
			const [ok, result] = pcall(() => this.store().GetAsync<T>(key)[0]);
			if (ok) return result as T | undefined;
			warn(`[${this.name}] could not read ${key}: ${result}`);
			task.wait(1 + i);
		}
		return undefined;
	}

	/**
	 * Yields. Change it with whatever is there now. The change may run more than
	 * once, so it must not do anything else. Returning undefined leaves it alone.
	 */
	public change(key: string, change: (before: T | undefined) => T | undefined): T | undefined {
		if (!savesAreReal()) {
			const after = change(this.here.get(key));
			if (after !== undefined) this.here.set(key, after);
			return after;
		}
		for (let i = 0; i < TRIES; i++) {
			let after: T | undefined;
			const [ok, result] = pcall(() =>
				(this.store() as unknown as Updates).UpdateAsync(key, (before) => {
					after = change(before as T | undefined);
					return after;
				}),
			);
			if (ok) return after;
			warn(`[${this.name}] could not change ${key}: ${result}`);
			task.wait(1 + i);
		}
		return undefined;
	}

	private store(): DataStore {
		return DataStoreService.GetDataStore(`${this.name}-${SAVE_ROUND}`);
	}
}
