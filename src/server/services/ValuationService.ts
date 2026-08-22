/**
 * ValuationService: recomputes corporate valuation on economy/build/tech
 * events and maintains the world leaderboard (GDD M3).
 *
 * Leaderboard: OrderedDataStore when API access is on; otherwise an
 * in-server fallback board so the plaza still renders in Studio testing.
 * Remote writes throttled to one per player per 60 s.
 */

import { computeValuation } from "shared/valuation";

export interface BoardEntry {
	readonly key: string;
	readonly valuation: number;
}

interface PlayerValuationParts {
	bankedOf: (userId: number) => number;
	installedCostOf: (userId: number) => number;
	techSpendOf: (userId: number) => number;
	lifetimeContractsOf: (userId: number) => number;
}

const WRITE_THROTTLE = 60;

export class ValuationService {
	private readonly cached = new Map<number, number>();
	private readonly lastWrite = new Map<number, number>();
	private mode: "datastore" | "memory" = "memory";
	private board: OrderedDataStore | undefined;

	constructor(
		private readonly parts: PlayerValuationParts,
	) {}

	public init(): void {
		try {
			const service = game.GetService("DataStoreService");
			this.board = service.GetOrderedDataStore("corp_syndicate_valuation_v1");
			this.board.GetSortedAsync(false, 1);
			this.mode = "datastore";
			print("[Valuation] leaderboard DataStore mode");
		} catch {
			this.mode = "memory";
			this.board = undefined;
			warn("[Valuation] leaderboard memory mode (Studio API Access off)");
		}
	}

	public currentMode(): "datastore" | "memory" {
		return this.mode;
	}

	public valuationOf(userId: number): number {
		const value = computeValuation({
			banked: this.parts.bankedOf(userId),
			installedNodeCosts: this.parts.installedCostOf(userId),
			techSpend: this.parts.techSpendOf(userId),
			lifetimeContractValue: this.parts.lifetimeContractsOf(userId),
		});
		this.cached.set(userId, value);
		this.maybeWrite(userId, value);
		return value;
	}

	private maybeWrite(userId: number, value: number): void {
		if (this.mode !== "datastore" || this.board === undefined) return;
		const now = os.clock();
		const last = this.lastWrite.get(userId) ?? -WRITE_THROTTLE;
		if (now - last < WRITE_THROTTLE) return;
		this.lastWrite.set(userId, now);
		task.spawn(() => {
			pcall(() => {
				this.board!.SetAsync(`user_${userId}`, value);
			});
		});
	}

	/** Top entries for the Exchange Plaza board (fallback sorts local cache). */
	public top(limit: number): Array<BoardEntry> {
		const wanted = math.max(1, limit);
		if (this.mode === "datastore" && this.board !== undefined) {
			const [ok, pages] = pcall(() => {
				return this.board!.GetSortedAsync(false, wanted);
			});
			if (ok) {
				const out: Array<BoardEntry> = [];
				for (const entry of pages.GetCurrentPage()) {
					out.push({ key: tostring(entry.key), valuation: tonumber(entry.value) ?? 0 });
				}
				return out;
			}
		}
		const entries: Array<BoardEntry> = [];
		for (const [userId, valuation] of this.cached) {
			entries.push({ key: `user_${userId}`, valuation });
		}
		entries.sort((a, b) => a.valuation > b.valuation);
		const top: Array<BoardEntry> = [];
		for (let i = 0; i < entries.size() && i < wanted; i++) top.push(entries[i]);
		return top;
	}
}
