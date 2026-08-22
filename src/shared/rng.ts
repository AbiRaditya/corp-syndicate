/**
 * Deterministic PRNG for all simulation paths.
 *
 * Replaces Roblox's `Random` global so combat, contracts and raids produce
 * identical sequences on every platform and under the headless runner —
 * the replay/settlement bedrock requires it (GDD §5).
 *
 * Implementation: Numerical Recipes LCG x' = (a*x + c) mod 2^32 with
 * exact 32-bit arithmetic via 16-bit splitting (Luau doubles stay exact).
 */

const MULT_A = 1664525;
const ADD_C = 1013904223;
const U32 = 4294967296;
const U16 = 0x10000;

/** Exact (a * b) mod 2^32 for 32-bit inputs using 16-bit limbs. */
function mulMod32(a: number, b: number): number {
	const aLo = a % U16;
	const aHi = (a - aLo) / U16;
	const bLo = b % U16;
	const bHi = (b - bLo) / U16;
	const ll = aLo * bLo; // < 2^32 — exact
	const lh = aLo * bHi + aHi * bLo; // < 2^49 — exact
	return (ll + (lh % U16) * U16) % U32;
}

export class Rng {
	private state: number;

	constructor(seed: number) {
		// Any finite seed maps into [1, 2^32); never zero-state.
		let s = math.floor(math.abs(seed)) % U32;
		if (s !== s || s === 0) s = 1;
		this.state = s === 0 ? 1 : s;
	}

	/** Uniform float in [0, 1). */
	public nextNumber(): number {
		this.state = (mulMod32(this.state, MULT_A) + ADD_C) % U32;
		return this.state / U32;
	}

	/** Uniform integer in [min, max] inclusive. */
	public nextInteger(min: number, max: number): number {
		if (max <= min) return min;
		const span = max - min + 1;
		return min + (math.floor(this.nextNumber() * span) % span);
	}

	/** Clone for independent streams. */
	public clone(): Rng {
		const copy = new Rng(1);
		copy.state = this.state;
		return copy;
	}
}
