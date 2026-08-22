/**
 * Corporate Valuation (GDD §2.4) — the score.
 *
 *   valuation = bankedCredits
 *             + Σ(installed node cost)
 *             + techSpend
 *             + 0.1 × lifetimeContractValue
 *
 * Pure function of auditable state; ValuationService recomputes on economy
 * and build events and pushes to the world leaderboard.
 */

export function computeValuation(parts: {
	banked: number;
	vault?: number; // vault is NOT counted: it is lootable risk, not worth
	installedNodeCosts: number;
	techSpend: number;
	lifetimeContractValue: number;
}): number {
	return (
		math.max(0, math.floor(parts.banked)) +
		math.max(0, math.floor(parts.installedNodeCosts)) +
		math.max(0, math.floor(parts.techSpend)) +
		math.floor(parts.lifetimeContractValue * 0.1)
	);
}
