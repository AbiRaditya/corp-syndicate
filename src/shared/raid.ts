/**
 * Raid math & plan validation (GDD §2.6).
 *
 * Pure helpers for the raid pipeline: the matchmaking band, AI-fortress
 * previews, loot caps, turret ammo pools, tick-day buckets and attacker
 * plan validation. No Roblox globals — shared verbatim by RaidService,
 * the raid terminal and the headless test runner.
 */

import { UNIT_DEFS, type UnitDef, type UnitId } from "shared/combat-defs";
import { PLOT_SIZE } from "shared/plot";
import type { RaidTargetPreview } from "shared/types";

// ── Tuning constants (GDD §2.6 — raid economy & protections) ───────────────

/** Matchmaking band: targets within ±25% of the attacker's valuation. */
export const RAID_BAND_MIN = 0.75;
export const RAID_BAND_MAX = 1.25;

/** Targets per scout board. */
export const SCOUT_TARGET_COUNT = 3;

/** First synthetic id when padding thin boards with AI fortresses. */
export const AI_FORTRESS_BASE_ID = 9001;

/** Max outgoing raids per attacker per tick day. */
export const DAILY_RAID_LIMIT = 3;

/** Daily-limit bucket length in seconds (rolling by tick day). */
export const TICK_DAY_SECONDS = 86400;

/** Shield granted to any raided target (12h). */
export const SHIELD_AFTER_RAID_SECONDS = 43200;

/** Defender turret rounds modeled from the snapshot: floor(vault / 10). */
export const VAULT_CREDITS_PER_ROUND = 10;

/** Loot = min(LOOT_SHARE × vault, LOOT_CAP), doubled when the HQ falls. */
export const LOOT_SHARE = 0.2;
export const LOOT_CAP = 5000;

/** Fixed ingress gates (plot-local edge midpoints); attacker picks an index. */
export const RAID_GATES: ReadonlyArray<{ x: number; z: number }> = [
	{ x: math.floor(PLOT_SIZE / 2), z: 0 },
	{ x: math.floor(PLOT_SIZE / 2), z: PLOT_SIZE - 1 },
	{ x: 0, z: math.floor(PLOT_SIZE / 2) },
	{ x: PLOT_SIZE - 1, z: math.floor(PLOT_SIZE / 2) },
];

/** Fixed-step raid pacing (matches the audit-wave driver). */
export const RAID_TICK_DT = 0.1;
export const RAID_MAX_STEPS = 3600;

/** Hard cap on total units in one plan (hostile-input guard). */
export const MAX_PLAN_UNITS = 100;

// ── Bucketing, band & pools ────────────────────────────────────────────────

/** Rolling tick-day bucket used by the daily raid limit. */
export function tickDay(nowSec: number): number {
	return math.floor(nowSec / TICK_DAY_SECONDS);
}

/** True when `value` sits inside the ±25% band around `reference`. */
export function inValuationBand(value: number, reference: number): boolean {
	return value >= reference * RAID_BAND_MIN && value <= reference * RAID_BAND_MAX;
}

/** Defender turret rounds the snapshot models: floor(vault / 10). */
export function turretRoundsForVault(vault: number): number {
	return math.floor(math.max(0, vault) / VAULT_CREDITS_PER_ROUND);
}

/**
 * Loot payout: 20% of the vault hard-capped at LOOT_CAP; the capped figure
 * (not the cap) is doubled when the HQ was destroyed.
 */
export function lootFor(vault: number, hqDestroyed: boolean): number {
	if (vault !== vault) return 0; // NaN guard
	const base = math.min(math.floor(math.max(0, vault) * LOOT_SHARE), LOOT_CAP);
	return hqDestroyed ? base * 2 : base;
}

/** Settlement idempotency key: `seed..targetId`. */
export function raidKeyFor(seed: number, targetUserId: number): string {
	return `${seed}..${targetUserId}`;
}

/**
 * Deterministic AI fortress preview for padding thin matchmaking boards.
 * `slot` (0-based) scales the synthetic stats inside the attacker's band.
 */
export function aiFortressPreview(id: number, slot: number, referenceValuation: number): RaidTargetPreview {
	const valuation = math.max(1, math.floor(referenceValuation * (0.85 + 0.075 * slot)));
	return {
		userId: id,
		name: `AI Fortress #${id}`,
		valuation,
		defenseEstimate: math.floor(valuation * 0.35),
		vaultEstimate: math.floor(valuation * 0.25),
		hasIntel: false,
	};
}

// ── Plan validation ────────────────────────────────────────────────────────

export interface PlanCompositionEntry {
	readonly unitId: UnitId;
	readonly count: number;
}

export type PlanCheck = { ok: true; cost: number; totalUnits: number } | { ok: false; reason: string };

/**
 * Validate an attacker plan: non-empty composition of known units with
 * positive integer counts, sane total size, and an in-range ingress gate
 * index. Returns the upfront credit cost on success.
 */
export function validatePlan(
	composition: ReadonlyArray<PlanCompositionEntry> | undefined,
	gateIndex: number,
): PlanCheck {
	if (composition === undefined) return { ok: false, reason: "bad_plan" };
	let cost = 0;
	let totalUnits = 0;
	for (const entry of composition) {
		const def: UnitDef | undefined = UNIT_DEFS[entry.unitId];
		if (def === undefined) return { ok: false, reason: "bad_plan" };
		const count = entry.count;
		if (count !== count || count !== math.floor(count) || count < 1) return { ok: false, reason: "bad_plan" };
		cost += def.creditCost * count;
		totalUnits += count;
	}
	if (totalUnits < 1 || totalUnits > MAX_PLAN_UNITS) return { ok: false, reason: "bad_plan" };
	if (gateIndex !== gateIndex || gateIndex !== math.floor(gateIndex)) return { ok: false, reason: "bad_plan" };
	if (gateIndex < 0 || gateIndex >= RAID_GATES.size()) return { ok: false, reason: "bad_plan" };
	return { ok: true, cost, totalUnits };
}
