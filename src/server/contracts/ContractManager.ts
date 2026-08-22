/**
 * ContractManager: the dynamic objective loop.
 *
 * Generation: every CONTRACT_INTERVAL seconds (and immediately at startup) a
 * production demand is rolled from the deliverable pool — items of tier ≥ 1.
 * Quantity scales with the player's demonstrated throughput (recent IPM), so
 * contracts stay challenging-but-possible: roughly 80% of current yield
 * sustained over the deadline, floored at a per-tier minimum.
 *
 * Evaluation: DeliveryTerminals report every consumed item here. A delivery
 * credits the oldest matching incomplete contract (never double-counted) and
 * always feeds the throughput profiler. Contracts complete the moment their
 * count is reached, and fail when the deadline lapses.
 */

import { CONTRACT_INTERVAL, MAX_ACTIVE_CONTRACTS } from "shared/constants";
import { ITEM_DEFS, itemName } from "shared/items";
import { ContractsUpdate, ContractView, ItemType } from "shared/types";
import { Rng } from "shared/rng";
import { ThroughputProfiler } from "./ThroughputProfiler";

interface Contract {
	readonly id: number;
	readonly itemType: ItemType;
	readonly required: number;
	readonly reward: number;
	delivered: number;
	remaining: number;
}

/** Base demand per minute of deadline, per tier (tier 1, 2, 3...). */
// Index by item tier (0..5). Tier 4/5 flagships roll rarely but big.
const TIER_BASE_PER_MINUTE: ReadonlyArray<number> = [0, 8, 5, 3, 2, 1];
const TIER_DEADLINE_MINUTES: ReadonlyArray<number> = [0, 5, 8, 12, 15, 20];
const REWARD_PER_ITEM_PER_TIER = 25;

export type PayoutHandler = (reward: number, itemType: ItemType, required: number) => void;

export class ContractManager {
	public readonly profiler = new ThroughputProfiler();
	private payoutHandler: PayoutHandler | undefined;
	private completionHandler: (() => void) | undefined;
	private readonly active = new Array<Contract>();
	private readonly rng: Rng;
	private credits = 0;
	private nextContractId = 1;
	private timeUntilNext = 10; // First contract arrives shortly after boot.
	private deliverablePool = new Array<ItemType>();

	constructor(seed?: number) {
		this.rng = seed !== undefined ? new Rng(seed) : new Rng(20260611);
		for (const [itemType, def] of ITEM_DEFS) {
			if (def.tier >= 1) this.deliverablePool.push(itemType);
		}
		// Map iteration order is not stable in Lua; sort for determinism under a fixed seed.
		this.deliverablePool.sort((a, b) => a < b);
	}

	/** Route contract rewards somewhere (the player's vault via the ledger). */
	public setPayoutHandler(handler: PayoutHandler): void {
		this.payoutHandler = handler;
	}

	/** Fired once per completed contract (after payout), for tutorial hooks. */
	public setCompletionHandler(handler: () => void): void {
		this.completionHandler = handler;
	}

	/** Wire this to every DeliveryTerminal. */
	public onDelivery(itemType: ItemType, count: number): void {
		this.profiler.record(itemType, count);
		for (const contract of this.active) {
			if (contract.itemType === itemType && contract.delivered < contract.required) {
				contract.delivered = math.min(contract.delivered + count, contract.required);
				break; // Credit only the oldest incomplete contract.
			}
		}
	}

	/** Call once per simulation tick. */
	public tick(dt: number): void {
		this.profiler.advance(dt);

		// Evaluate completion / failure.
		for (let i = this.active.size() - 1; i >= 0; i--) {
			const contract = this.active[i];
			contract.remaining -= dt;
			if (contract.delivered >= contract.required) {
				this.credits += contract.reward;
				this.payoutHandler?.(contract.reward, contract.itemType, contract.required);
				this.completionHandler?.();
				print(
					`[Contracts] COMPLETED #${contract.id}: ${contract.required}x ${itemName(contract.itemType)} (+${contract.reward} credits)`,
				);
				this.active.remove(i);
			} else if (contract.remaining <= 0) {
				print(
					`[Contracts] FAILED #${contract.id}: ${contract.delivered}/${contract.required} ${itemName(contract.itemType)}`,
				);
				this.active.remove(i);
			}
		}

		// Periodic generation.
		this.timeUntilNext -= dt;
		if (this.timeUntilNext <= 0) {
			this.timeUntilNext = CONTRACT_INTERVAL;
			if (this.active.size() < MAX_ACTIVE_CONTRACTS) {
				this.generate();
			}
		}
	}

	private generate(): void {
		const itemType = this.deliverablePool[this.rng.nextInteger(0, this.deliverablePool.size() - 1)];
		const tier = ITEM_DEFS.get(itemType)!.tier;
		const minutes = TIER_DEADLINE_MINUTES[tier];

		// Demand: 80% of demonstrated yield sustained for the deadline, floored at the tier base.
		const baseQuantity = TIER_BASE_PER_MINUTE[tier] * minutes;
		const scaledQuantity = math.floor(this.profiler.ipm(itemType) * minutes * 0.8);
		const required = math.max(baseQuantity, scaledQuantity);

		const contract: Contract = {
			id: this.nextContractId++,
			itemType,
			required,
			reward: required * tier * REWARD_PER_ITEM_PER_TIER,
			delivered: 0,
			remaining: minutes * 60,
		};
		this.active.push(contract);
		print(`[Contracts] NEW #${contract.id}: Deliver ${required}x ${itemName(itemType)} within ${minutes} minutes`);
	}

	/** Replication payload for client HUDs. */
	public getUpdate(): ContractsUpdate {
		const contracts = new Array<ContractView>();
		for (const c of this.active) {
			contracts.push({
				id: c.id,
				itemType: c.itemType,
				required: c.required,
				delivered: c.delivered,
				remaining: c.remaining,
				reward: c.reward,
			});
		}
		return { contracts, ipm: this.profiler.ipmAll(), credits: this.credits };
	}
}
