/**
 * Deterministic state hashing.
 *
 * Pure string → hash utilities used by golden tests, raid replays, and
 * settlement verification. Canonicalization rules: fixed field order,
 * explicit separators, no locale/time dependence, iteration over arrays
 * only (never `pairs` on sim state).
 *
 * Implementation notes: Luau numbers are IEEE doubles, exact up to 2^53,
 * so a 32-bit FNV-1a implemented as (h * PRIME) mod 2^32 is exact here.
 */

const FNV_OFFSET_BASIS = 2166136261;
const FNV_PRIME = 16777619;
const U32 = 4294967296;
const SEED_A = 2166136261;
const SEED_B = 2654435769;

/** 32-bit FNV-1a over a string, returned as an unsigned number in [0, 2^32). */
export function fnv1a(text: string, seed?: number): number {
	let hash = (((seed === undefined ? FNV_OFFSET_BASIS : seed) % U32) + U32) % U32;
	for (let i = 1; i <= text.size(); i++) {
		hash = (hash ^ text.byte(i)[0]) % U32;
		hash = (hash * FNV_PRIME) % U32;
	}
	return hash;
}

/** Format a number without locale or exponent noise for hashing. */
export function formatNumber(value: number): string {
	if (value === math.floor(value) && math.abs(value) < U32 / 2) {
		return "%d".format(value);
	}
	// Quantize floats to 1e-6 for stable comparison across platforms.
	return "%.6f".format(value);
}

/** Fold one number into a running hash. */
export function hashNumber(hash: number, value: number): number {
	return fnv1a(formatNumber(value), hash + 1);
}

/** Fold a length-prefixed string field into a running hash. */
export function hashString(hash: number, value: string): number {
	let acc = fnv1a(value, hash + 1);
	acc = fnv1a(formatNumber(value.size()), acc + 1);
	return acc;
}

/** Public "state hash": two independent seeds as fixed-width hex. */
export function stateDigest(text: string): string {
	const hi = fnv1a(text, SEED_A);
	const lo = fnv1a(text, SEED_B);
	return "%08x%08x".format(hi % U32, lo % U32);
}
