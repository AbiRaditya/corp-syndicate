/**
 * RemoteGuard: the server-side validation and rate-limiting choke point for
 * every client→server remote.
 *
 * Rules:
 *  - Every payload is type-checked and range-checked BEFORE any state is
 *    touched; malformed input yields `{ ok: false, reason }`, never a
 *    server error, never a partial mutation.
 *  - Each (player, channel) pair has a token bucket; floods are dropped
 *    with a "rate" verdict.
 *  - No code path here may index untrusted tables without guards, call
 *    `error()`, or trust the client's plot/node claims.
 */

import { plotIndexOf, worldToLocal } from "shared/plot";
import { Direction, GridCell, ItemType, NodeConfig, NodeKind, PortSide, SplitterRule } from "shared/types";

export interface GuardedCell {
	readonly plotIndex: number;
	readonly local: GridCell;
}

const BUCKET_CAPACITY = 12;
const BUCKET_REFILL_PER_SECOND = 6;

interface Bucket {
	tokens: number;
	last: number;
}

function nowSec(): number {
	return os.clock();
}

export class RemoteGuard {
	private readonly buckets = new Map<string, Bucket>();

	/** Consume one token from (player, channel); false when rate-limited. */
	public allow(player: Player, channel: string): boolean {
		const key = `${player.UserId}:${channel}`;
		let bucket = this.buckets.get(key);
		const now = nowSec();
		if (bucket === undefined) {
			bucket = { tokens: BUCKET_CAPACITY, last: now };
			this.buckets.set(key, bucket);
		}
		bucket.tokens = math.min(BUCKET_CAPACITY, bucket.tokens + (now - bucket.last) * BUCKET_REFILL_PER_SECOND);
		bucket.last = now;
		if (bucket.tokens < 1) return false;
		bucket.tokens -= 1;
		return true;
	}

	public forget(player: Player): void {
		const prefix = `${player.UserId}:`;
		for (const [key] of this.buckets) {
			if (key.sub(1, prefix.size()) === prefix) this.buckets.delete(key);
		}
	}

	// ── Field validators ───────────────────────────────────────────────

	/**
	 * Strict integer validation: rejects NaN/inf and non-numbers, and
	 * normalizes -0 to 0 so occupancy keys can never fork ("0,z" vs "-0,z").
	 */
	private static int(value: unknown): number | undefined {
		if (!typeIs(value, "number")) return undefined;
		if (value !== value) return undefined; // NaN defeats range checks
		if (value === math.huge || value === -math.huge) return undefined;
		if (value !== math.floor(value)) return undefined; // integers only
		return value === 0 ? 0 : value; // normalize -0 so keys cannot fork
	}

	public cell(value: unknown): GridCell | undefined {
		if (typeIs(value, "table")) {
			const record = value as Record<string, unknown>;
			const x = RemoteGuard.int(record.x);
			const z = RemoteGuard.int(record.z);
			if (x !== undefined && z !== undefined && math.abs(x) <= 1_000_000 && math.abs(z) <= 1_000_000) {
				return { x, z };
			}
		}
		return undefined;
	}

	/** Validate a world cell AND resolve it to (plot, local). */
	public ownedCell(cell: GridCell, ownerPlot: number): GuardedCell | undefined {
		const plotIndex = plotIndexOf(cell);
		if (plotIndex !== ownerPlot) return undefined;
		return { plotIndex, local: worldToLocal(plotIndex, cell) };
	}

	public rotation(value: unknown): Direction | undefined {
		const n = RemoteGuard.int(value);
		if (n !== undefined && n >= 0 && n <= 3) return n as Direction;
		return undefined;
	}

	public kind(value: unknown): NodeKind | undefined {
		const n = RemoteGuard.int(value);
		if (n !== undefined && n >= 0 && n <= 7) return n as NodeKind;
		return undefined;
	}

	public portSide(value: unknown): PortSide | undefined {
		const n = RemoteGuard.int(value);
		if (n !== undefined && n >= 0 && n <= 3) return n as PortSide;
		return undefined;
	}

	/** Deep-validate a splitter rule list from the wire. */
	public rules(value: unknown): Array<SplitterRule> | undefined {
		if (!typeIs(value, "table")) return undefined;
		const arr = value as Array<unknown>;
		if (arr.size() > 16) return undefined;
		const out = new Array<SplitterRule>();
		const seenTypes = new Set<number>();
		for (const entry of arr) {
			if (!typeIs(entry, "table")) return undefined;
			const rec = entry as Record<string, unknown>;
			const itemType = RemoteGuard.int(rec.itemType);
			const sideRaw = rec.side;
			if (itemType === undefined || itemType < 0 || itemType > 63) return undefined;
			if (seenTypes.has(itemType)) return undefined; // duplicate item type
			seenTypes.add(itemType);
			const side = this.portSide(sideRaw);
			if (side === undefined) return undefined;
			out.push({ itemType: itemType as ItemType, side });
		}
		return out;
	}

	/**
	 * Shallow-validate a NodeConfig. Only whitelisted fields are copied —
	 * the wire can never smuggle extra state into a schema.
	 */
	public config(value: unknown): NodeConfig | undefined {
		if (value === undefined) return undefined;
		if (!typeIs(value, "table")) return undefined;
		const rec = value as Record<string, unknown>;
		const out: {
			extractedItem?: ItemType;
			extractInterval?: number;
			speed?: number;
			recipeId?: number;
		} = {};
		if (rec.extractedItem !== undefined) {
			const item = RemoteGuard.int(rec.extractedItem);
			if (item === undefined || item < 0 || item > 63) return undefined;
			out.extractedItem = item as ItemType;
		}
		if (rec.extractInterval !== undefined) {
			const v = rec.extractInterval;
			// NaN defeats range comparisons on both sides — test it first.
			if (!typeIs(v, "number") || v !== v || v === math.huge || v === -math.huge || v <= 0 || v > 3600) {
				return undefined;
			}
			out.extractInterval = v;
		}
		if (rec.speed !== undefined) {
			const v = rec.speed;
			if (!typeIs(v, "number") || v !== v || v === math.huge || v === -math.huge || v <= 0 || v > 20) {
				return undefined;
			}
			out.speed = v;
		}
		if (rec.recipeId !== undefined) {
			const id = RemoteGuard.int(rec.recipeId);
			if (id === undefined || id < 0 || id > 255) return undefined;
			out.recipeId = id;
		}
		return out;
	}
}
