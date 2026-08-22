/**
 * PlayerContext: everything keyed to one player's corporation, assembled at
 * join: their contract pipeline and valuation inputs.
 *
 * Contracts run PER PLOT so each player's deliveries credit their own vault.
 */

import { ContractManager } from "../contracts/ContractManager";
import type { EconomyService } from "./EconomyService";

export class PlayerContext {
	public readonly contracts: ContractManager;
	/** Lifetime spend on tech, for valuation. */
	public techSpend = 0;

	constructor(
		public readonly userId: number,
		public readonly plotIndex: number,
		private readonly economy: EconomyService,
	) {
		this.contracts = new ContractManager(20260611 + plotIndex * 7919);
		this.contracts.setPayoutHandler((reward) => {
			this.economy.credit(userId, reward, "contract");
		});
	}

	public notifyTechPurchased(cost: number): void {
		this.techSpend += cost;
	}
}
