/**
 * Short Weight, "Balance the books": three pallets with a weight on the tag,
 * and one of them has a false bottom. A counterweight slides along a beam.
 * When the beam hangs level, the notch says what the pallet really weighs.
 */

import { distance } from "shared/carry/carryRules";
import { Blocks, FREIGHT_BLOCKS } from "shared/jobs/freightLayout";
import { Rng } from "shared/rng";
import { Block, Spot } from "shared/world/districtLayout";

// ── Where it all stands ────────────────────────────────────────────────────
/** What the beam turns about. */
export const PIVOT = new Vector3(-4, 17, -78);
/** Studs from one notch to the next, out along the west arm. */
export const NOTCH_GAP = 6;
export const NOTCHES = 6;
/** Out along the east arm. */
export const PAN_ARM = 20;
/** The pan hangs this far below the beam. */
export const PAN_DROP = 13.2;
export const WEIGHT_DROP = 9;
export const PAN: Spot = { x: PIVOT.X + PAN_ARM, z: PIVOT.Z };
export const RACK_Z = -58;
export const RACK_X: ReadonlyArray<number> = [4, 18, 32];
export const RACK_TOP = 2;
export const BOOK_PAD: Spot = { x: 44, z: PIVOT.Z };
export const PALLET_HALF = 3.5;
/** Honest pallets roll on to here, one behind the other. */
export const HONEST_Z: ReadonlyArray<number> = [-98, -108];

export const NAMES = ["A", "B", "C"] as const;
export const RACKS: ReadonlyArray<Spot> = RACK_X.map((x) => ({ x, z: RACK_Z }));
/** In front of the pan, where it is tipped or sent back. */
export const LATCH: Spot = { x: 16, z: -68 };
export const BOOK_EXIT: Spot = { x: 21, z: -67 };
/** From the middle of a rack, so either side will do. */
export const RACK_REACH = 9.5;
export const LATCH_REACH = 6;
export const WEIGHT_REACH = 10;

const b = new Blocks();
b.add("ScaleTower", "metal", [-6, -2], [-80, -76], [0, 17]);
b.add("PanGuard", "metal", [10, 22], [-84, -72], [0, 12]);
b.add("PadGuard", "metal", [22, 51], [-85, -71], [0, 12]);
b.add("HonestGuard", "metal", [38, 50], [-114, -85], [0, 12]);
for (const x of RACK_X) {
	b.add("Rack", "metal", [x - 4, x + 4], [RACK_Z - 4, RACK_Z + 4], [0, RACK_TOP]);
	b.add("RackGuard", "metal", [x - 4, x + 4], [RACK_Z - 4, RACK_Z + 4], [RACK_TOP, 12]);
}
export const BALANCE_BLOCKS: ReadonlyArray<Block> = [...FREIGHT_BLOCKS, ...b.all];
export const BALANCE_UNSEEN: ReadonlyArray<string> = ["PanGuard", "PadGuard", "HonestGuard", "RackGuard"];

export function weightSpot(notch: number): Spot {
	return { x: PIVOT.X - notch * NOTCH_GAP, z: PIVOT.Z };
}

// ── What weighs what ───────────────────────────────────────────────────────
export interface Pallet {
	/** In hundreds of pounds, like the notches. */
	readonly tag: number;
	readonly real: number;
}

export interface BalancePlan {
	readonly pallets: ReadonlyArray<Pallet>;
	/** The one with a false bottom. */
	readonly hollow: number;
}

export function planBalance(rng: Rng): BalancePlan {
	const tags = [3, 4, 5, 6];
	tags.remove(rng.nextInteger(0, 3));
	for (let i = 2; i > 0; i--) {
		const j = rng.nextInteger(0, i);
		[tags[i], tags[j]] = [tags[j], tags[i]];
	}
	const hollow = rng.nextInteger(0, 2);
	const missing = rng.nextInteger(1, 2);
	return { hollow, pallets: tags.map((tag, i) => ({ tag, real: i === hollow ? tag - missing : tag })) };
}

export function inPounds(notch: number): string {
	return `${notch}00 lb`;
}

const DEGREES = 4.5;
const MOST_TILT = 9;
/** How far the pan rises: above 0 when the weight pulls harder than the pallet. */
export function tiltOf(notch: number, load: number): number {
	return math.clamp((notch - load) * DEGREES, -MOST_TILT, MOST_TILT);
}

/** Where a point along the beam is, `along` studs east of the pivot. */
export function onBeam(degrees: number, along: number): Vector3 {
	const angle = math.rad(degrees);
	return PIVOT.add(new Vector3(math.cos(angle) * along, math.sin(angle) * along, 0));
}

// ── The game ───────────────────────────────────────────────────────────────
export type BookMove =
	| { readonly kind: "slide"; readonly to: number; readonly label: string }
	| { readonly kind: "roll on"; readonly pallet: number; readonly label: string }
	| { readonly kind: "roll back"; readonly pallet: number; readonly label: string }
	| { readonly kind: "tip"; readonly pallet: number; readonly label: string };

export type Reading = "level, honest" | "level, short" | "too light" | "too heavy" | "empty";

export class Balance {
	public notch = 4;
	public onPan: number | undefined;
	public busy = false;
	public readonly places = new Array<"rack" | "pan" | "honest" | "pad">(3, "rack");
	/** Weighed or tipped, and as heavy as its tag. */
	public readonly cleared = new Set<number>();
	public exposed = false;

	constructor(public readonly plan: BalancePlan) {}

	public isDone(): boolean {
		return this.places[this.plan.hollow] === "pad";
	}

	public load(): number {
		return this.onPan !== undefined ? this.plan.pallets[this.onPan].real : 0;
	}

	public tilt(): number {
		return tiltOf(this.notch, this.load());
	}

	public reading(): Reading {
		if (this.onPan === undefined) return "empty";
		const { real, tag } = this.plan.pallets[this.onPan];
		if (this.notch === real) return real === tag ? "level, honest" : "level, short";
		return this.notch > real ? "too light" : "too heavy";
	}

	/** Everything somebody standing here can do. The nearest thing wins. */
	public offer(here: Spot): BookMove | undefined {
		if (this.busy || this.isDone()) return undefined;
		const { onPan } = this;
		const weight = weightSpot(this.notch);
		if (distance(here, weight) <= WEIGHT_REACH) {
			// Pushed away from whoever pushes, unless it is at the end of the beam.
			const out = here.x > weight.x;
			let to = this.notch + (out ? 1 : -1);
			if (to < 1 || to > NOTCHES) to = this.notch - (out ? 1 : -1);
			return { kind: "slide", to, label: `Slide it ${to > this.notch ? "out" : "in"} to ${inPounds(to)}` };
		}
		if (onPan !== undefined && distance(here, LATCH) <= LATCH_REACH) {
			return this.tilt() > 0
				? { kind: "tip", pallet: onPan, label: `Tip ${NAMES[onPan]} onto the pad` }
				: { kind: "roll back", pallet: onPan, label: `Roll ${NAMES[onPan]} back` };
		}
		const pallet = RACKS.findIndex((spot) => distance(here, spot) <= RACK_REACH);
		if (pallet === -1 || this.places[pallet] !== "rack") return undefined;
		return { kind: "roll on", pallet, label: `Roll ${NAMES[pallet]} onto the scale` };
	}

	public slide(to: number): void {
		this.notch = math.clamp(to, 1, NOTCHES);
		this.look();
	}

	public rollBack(): void {
		if (this.onPan !== undefined) this.places[this.onPan] = "rack";
		this.onPan = undefined;
	}

	public rollOn(pallet: number): void {
		this.places[pallet] = "pan";
		this.onPan = pallet;
		this.look();
	}

	/** Returns whether it was the one with the false bottom. */
	public tip(): boolean {
		const { onPan } = this;
		if (onPan === undefined) return false;
		this.onPan = undefined;
		const right = onPan === this.plan.hollow;
		this.places[onPan] = right ? "pad" : "honest";
		if (!right) this.cleared.add(onPan);
		return right;
	}

	private look(): void {
		const reading = this.reading();
		if (reading === "level, honest") this.cleared.add(this.onPan!);
		if (reading === "level, short") this.exposed = true;
	}

	public task(): string {
		if (this.isDone()) return "Take Rosa the signed slip";
		const { onPan } = this;
		if (onPan === undefined) return "Roll a pallet onto the scale";
		const reading = this.reading();
		const { tag } = this.plan.pallets[onPan];
		if (reading === "level, honest") return `${NAMES[onPan]} is honest. Weigh another pallet`;
		if (reading === "level, short") return "False bottom! Slide the weight out and tip it";
		// Lighter than its own tag is all anyone has to know.
		if (this.notch <= tag && reading === "too light")
			return `Lighter than its tag! Tip ${NAMES[onPan]} onto the pad`;
		return reading === "too light" ? "Pan's up: too light. Slide the weight in" : "Pan's down: heavy. Slide it out";
	}
}
