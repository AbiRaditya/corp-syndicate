/**
 * ThroughputProfiler: tracks items-per-minute per item type using a ring of
 * one-second buckets over a sliding IPM_WINDOW_SECONDS window. Deliveries are
 * recorded into the current bucket; IPM is the sum across the ring. O(1) per
 * record, O(window) per query, no allocation churn.
 */

import { IPM_WINDOW_SECONDS } from "shared/constants";
import { ItemType } from "shared/types";

export class ThroughputProfiler {
	private readonly buckets = new Map<ItemType, Array<number>>();
	private cursor = 0;
	private secondAccumulator = 0;
	/** Lifetime delivery totals, used by contract scaling and stats. */
	private readonly totals = new Map<ItemType, number>();

	private bucketsFor(itemType: ItemType): Array<number> {
		let ring = this.buckets.get(itemType);
		if (ring === undefined) {
			ring = new Array<number>(IPM_WINDOW_SECONDS, 0);
			this.buckets.set(itemType, ring);
		}
		return ring;
	}

	public record(itemType: ItemType, count: number): void {
		const ring = this.bucketsFor(itemType);
		ring[this.cursor] += count;
		this.totals.set(itemType, (this.totals.get(itemType) ?? 0) + count);
	}

	/** Advance the window clock. Call once per simulation tick. */
	public advance(dt: number): void {
		this.secondAccumulator += dt;
		while (this.secondAccumulator >= 1) {
			this.secondAccumulator -= 1;
			this.cursor = (this.cursor + 1) % IPM_WINDOW_SECONDS;
			// Entering a new second: zero the bucket being reused in every ring.
			for (const [, ring] of this.buckets) {
				ring[this.cursor] = 0;
			}
		}
	}

	/** Items per minute over the sliding window. */
	public ipm(itemType: ItemType): number {
		const ring = this.buckets.get(itemType);
		if (ring === undefined) return 0;
		let sum = 0;
		for (const value of ring) {
			sum += value;
		}
		return sum * (60 / IPM_WINDOW_SECONDS);
	}

	public total(itemType: ItemType): number {
		return this.totals.get(itemType) ?? 0;
	}

	/** Snapshot of IPM for every item type seen so far. */
	public ipmAll(): Map<ItemType, number> {
		const out = new Map<ItemType, number>();
		for (const [itemType] of this.buckets) {
			out.set(itemType, this.ipm(itemType));
		}
		return out;
	}
}
