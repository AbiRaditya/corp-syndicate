/**
 * EconomyService: the single ledger every credit movement must flow through.
 *
 * Invariants (all enforced here, all tested):
 *  - banked can never go negative; a charge that would overdraw fails whole.
 *  - vault is capped at VAULT_CAP (uncollected pool is raid-lootable later).
 *  - conservation: sum of credits only changes through explicit credit/charge
 *    calls, each recorded in a capped audit ring with reason codes.
 *
 * Luau is single-threaded per server, so ledger operations are naturally
 * serialized; no locking is needed or allowed to be assumed elsewhere.
 */

import { LedgerReason, STARTING_BANKED, VAULT_CAP } from "shared/economy";

export interface Balance {
	banked: number;
	vault: number;
}

export interface AuditEntry {
	readonly userId: number;
	readonly reason: LedgerReason;
	readonly amount: number;
	readonly bankedAfter: number;
	readonly vaultAfter: number;
}

const AUDIT_CAP = 500;

export class EconomyService {
	private readonly balances = new Map<number, Balance>();
	private readonly audit = new Array<AuditEntry>();
	private lifetimeContractValue = new Map<number, number>();

	public openAccount(userId: number): void {
		if (!this.balances.has(userId)) {
			this.balances.set(userId, { banked: STARTING_BANKED, vault: 0 });
		}
	}

	public closeAccount(userId: number): Balance | undefined {
		const balance = this.balances.get(userId);
		this.balances.delete(userId);
		return balance;
	}

	public balanceOf(userId: number): Balance {
		const existing = this.balances.get(userId);
		if (existing !== undefined) return { banked: existing.banked, vault: existing.vault };
		// Un-opened accounts read as zero-balance but hold no funds.
		return { banked: 0, vault: 0 };
	}

	/** Remove credits from BANKED. Fails whole when insufficient. */
	public charge(userId: number, amount: number, reason: LedgerReason): boolean {
		if (amount === undefined || typeIs(amount, "number") === false || amount <= 0 || amount % 1 !== 0) return false;
		const account = this.balances.get(userId);
		if (account === undefined || account.banked < amount) return false;
		account.banked -= amount;
		this.record(userId, reason, -amount, account);
		return true;
	}

	/** Add credits to the VAULT (default) or BANKED. Amounts floored to integers. */
	public credit(userId: number, amount: number, reason: LedgerReason, toBanked = false): boolean {
		if (typeIs(amount, "number") === false || amount <= 0) return false;
		const whole = math.floor(amount);
		let account = this.balances.get(userId);
		if (account === undefined && toBanked && reason === "onboarding") {
			this.openAccount(userId);
			account = this.balances.get(userId)!;
		}
		if (account === undefined) return false;
		if (toBanked) {
			account.banked += whole;
			this.record(userId, reason, whole, account);
		} else {
			const beforeVault = account.vault;
			account.vault = math.min(VAULT_CAP, beforeVault + whole);
			// Record the APPLIED delta — caps must never make the audit lie.
			this.record(userId, reason, account.vault - beforeVault, account);
		}
		if (reason === "contract") {
			this.lifetimeContractValue.set(userId, (this.lifetimeContractValue.get(userId) ?? 0) + whole);
		}
		return true;
	}

	/** Remove credits from VAULT (raid loot). Fails when insufficient. */
	public pullVault(userId: number, amount: number): boolean {
		if (typeIs(amount, "number") === false || amount <= 0) return false;
		const whole = math.floor(amount);
		const account = this.balances.get(userId);
		if (account === undefined || account.vault < whole) return false;
		account.vault -= whole;
		this.record(userId, "raid_loot", 0, account); // external outflow recorded at raider credit
		return true;
	}

	/** Move the whole vault into banked. Returns the collected amount. */
	public collect(userId: number): number {
		const account = this.balances.get(userId);
		if (account === undefined || account.vault === 0) return 0;
		const moved = account.vault;
		account.vault = 0;
		account.banked += moved;
		// Internal transfer: zero NET flow (banked +vault→banked), still audited.
		this.record(userId, "vault_collect", 0, account);
		return moved;
	}

	public lifetimeContracts(userId: number): number {
		return this.lifetimeContractValue.get(userId) ?? 0;
	}

	public auditTrail(): ReadonlyArray<AuditEntry> {
		return this.audit;
	}

	private record(userId: number, reason: LedgerReason, signedAmount: number, account: Balance): void {
		this.audit.push({
			userId,
			reason,
			amount: signedAmount,
			bankedAfter: account.banked,
			vaultAfter: account.vault,
		});
		if (this.audit.size() > AUDIT_CAP) this.audit.shift();
	}
}
