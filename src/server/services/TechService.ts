/**
 * TechService: unlock graph ownership + purchase flow.
 *
 * Gates BuildService placements (via the `canPlaceKind` hook) and recipe
 * usability. Purchases charge banked credits through EconomyService — the
 * ledger is the only money path, never this service.
 */

import { nodeCost, REFUND_RATE } from "shared/economy";
import { NodeKind } from "shared/types";
import { requirementsMet, techById, TECH_TREE, unlockedKinds } from "shared/tech";
import type { EconomyService } from "./EconomyService";

export class TechService {
	private readonly owned = new Map<number, Set<string>>();

	constructor(private readonly economy: EconomyService) {}

	/** Seed a player's account (new players start with nothing unlocked beyond base). */
	public ensurePlayer(userId: number): void {
		if (!this.owned.has(userId)) this.owned.set(userId, new Set<string>());
		this.economy.openAccount(userId);
	}

	public releasePlayer(userId: number): void {
		this.owned.delete(userId);
	}

	public ownedTechs(userId: number): ReadonlySet<string> {
		return this.owned.get(userId) ?? new Set<string>();
	}

	/** Restore a persisted unlock (profile load). */
	public restoreOwned(userId: number, techId: string): void {
		this.ensurePlayer(userId);
		const set = this.owned.get(userId)!;
		if (techById(techId) !== undefined && !set.has(techId)) set.add(techId);
	}

	/** BuildService hook: returns true or an error-string reason. */
	public canPlaceKind = (kind: NodeKind, userId: number): true | string => {
		this.ensurePlayer(userId);
		const kinds = unlockedKinds(this.ownedTechs(userId));
		if (kinds.has(kind)) return true;
		return "locked_tech";
	};

	public canUseRecipe(userId: number, recipeId: number): boolean {
		for (const def of TECH_TREE) {
			if (def.unlocksRecipes !== undefined && this.owned.get(userId)?.has(def.id)) {
				if (def.unlocksRecipes.indexOf(recipeId as never) >= 0) return true;
			}
		}
		return false;
	}

	/** Attempt purchase; charges via ledger on success only. */
	public purchase(userId: number, techId: string): { ok: boolean; reason?: string } {
		this.ensurePlayer(userId);
		const def = techById(techId);
		if (def === undefined) return { ok: false, reason: "unknown_tech" };
		const set = this.owned.get(userId)!;
		if (set.has(techId)) return { ok: false, reason: "already_owned" };
		if (!requirementsMet(techId, set)) return { ok: false, reason: "requirements" };
		if (!this.economy.charge(userId, def.cost, "tech")) return { ok: false, reason: "insufficient_credits" };
		set.add(techId);
		return { ok: true };
	}

	/** Cost preview for UI: what placing `kind` would charge (build path uses ledger too). */
	public placePrice(kind: NodeKind): number {
		return math.floor(nodeCost(kind));
	}

	public refundEstimate(kind: NodeKind): number {
		return math.floor(nodeCost(kind) * REFUND_RATE);
	}
}
