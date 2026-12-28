/**
 * Short Weight, "The crane test": two loads, one short. What each lever does
 * now, what the scale says, and where a load ends up when the magnet lets go.
 */

import { DECK, PAD_SNAP, PAD_X, Side, SIDES, STAND_X } from "shared/jobs/freightLayout";
import { Rng } from "shared/rng";

/** Pounds. */
export const ENGINE = 1200;
export const PAPER = 3 * ENGINE;
export const SHORT = 2 * ENGINE;

export type Lever = Side | "pad";
export type Place = "stand" | "hook" | "deck" | "checked" | "pad";
export type Move = "lift" | "set down" | "swap" | "swing" | "let go";

export interface Offer {
	readonly move: Move;
	readonly load: Side;
	readonly label: string;
}

/** Where on the catch deck the middle of a load can lie: this side of the pad, or just beyond it. */
const DECK_NEAR: readonly [number, number] = [5, 28];
const DECK_FAR = 56;
const LOAD_ROOM = 10;

export function planCrane(rng: Rng): Side {
	return SIDES[rng.nextInteger(0, 1)];
}

export function otherSide(side: Side): Side {
	return side === "left" ? "right" : "left";
}

export class CraneTest {
	public readonly places: Record<Side, Place> = { left: "stand", right: "stand" };
	/** Loads the needle has been read for. */
	public readonly weighed = new Set<Side>();
	/** Where a load on the catch deck lies. */
	public readonly deckX: Record<Side, number> = { left: 0, right: 0 };
	/** The crane is on its way somewhere, and the levers wait. */
	public busy = false;
	public swinging = false;
	/** How often a load missed the pad. */
	public misses = 0;

	constructor(public readonly light: Side) {}

	public weightOf(side: Side): number {
		return side === this.light ? SHORT : PAPER;
	}

	public hanging(): Side | undefined {
		return SIDES.find((side) => this.places[side] === "hook");
	}

	public isDone(): boolean {
		return this.places[this.light] === "pad";
	}

	private liftable(side: Side): boolean {
		return this.places[side] === "stand" || this.places[side] === "deck";
	}

	/** Where a load that can be lifted is, along the crane. */
	public xOf(side: Side): number {
		return this.places[side] === "deck" ? this.deckX[side] : STAND_X[side];
	}

	/** What a lever does now. `x` is where the hook is, which matters while a load swings. */
	public offer(lever: Lever, x: number): Offer | undefined {
		if (this.busy || this.isDone()) return undefined;
		const load = this.hanging();
		if (lever === "pad") {
			if (load !== undefined) {
				if (!this.swinging) return { move: "swing", load, label: "Swing it across to the pad" };
				return x >= DECK[0] ? { move: "let go", load, label: "Let go" } : undefined;
			}
			const fallen = SIDES.find((side) => this.places[side] === "deck");
			return fallen && { move: "lift", load: fallen, label: "Lift it off the deck" };
		}
		if (this.swinging) return undefined;
		if (load === lever) return { move: "set down", load, label: "Set it down" };
		if (!this.liftable(lever)) return undefined;
		return load === undefined
			? { move: "lift", load: lever, label: `Lift the ${lever} load` }
			: { move: "swap", load: lever, label: `Swap it for the ${lever} load` };
	}

	/** The magnet has it and it hangs free. */
	public hung(side: Side): void {
		this.places[side] = "hook";
		this.weighed.add(side);
		this.busy = false;
	}

	/** Back where it came from. */
	public landed(side: Side): void {
		this.places[side] = "stand";
	}

	/** The magnet lets go over `x`. Returns where the load comes down. */
	public drop(x: number): Place {
		const load = this.hanging();
		if (load === undefined) return "stand";
		this.swinging = false;
		if (math.abs(x - PAD_X) <= PAD_SNAP) {
			this.places[load] = load === this.light ? "pad" : "checked";
			return this.places[load];
		}
		this.places[load] = "deck";
		this.deckX[load] = this.roomOnDeck(x, otherSide(load));
		this.misses += 1;
		return "deck";
	}

	/** Clear of the pad, and of the other load if that lies there too. */
	private roomOnDeck(x: number, other: Side): number {
		if (x > PAD_X) return DECK_FAR;
		const at = math.clamp(x, DECK_NEAR[0], DECK_NEAR[1]);
		const taken = this.places[other] === "deck" ? this.deckX[other] : undefined;
		if (taken === undefined || math.abs(at - taken) >= LOAD_ROOM) return at;
		return taken + LOAD_ROOM <= DECK_NEAR[1] ? taken + LOAD_ROOM : taken - LOAD_ROOM;
	}

	public task(): string {
		if (this.isDone()) return "Take Rosa the signed slip";
		const load = this.hanging();
		if (this.swinging) return "Let go over the pad, when it lights up green";
		if (load !== undefined) {
			return this.weightOf(load) < PAPER
				? "Too light! Swing it across to the pad"
				: "All there. Try the other load";
		}
		if (SIDES.some((side) => this.places[side] === "deck")) return "Lift it off the deck and swing again";
		if (this.weighed.size() > 0) return "Swing the short load across to the pad";
		return "Lift a load and watch the needle";
	}
}

// ── The needle ─────────────────────────────────────────────────────────────
const MOST = 4800;
/** Degrees clockwise from straight up. */
export function needleAt(pounds: number): number {
	return -120 + (math.clamp(pounds, 0, MOST) / MOST) * 240;
}

// ── The way a load sways once it leaves the ground ─────────────────────────
/** A light load swings wide. A full one hardly stirs. */
export function swayOf(pounds: number): number {
	return pounds < PAPER ? 5 : 1.4;
}
const HALF_SWINGS = 4;
const STEEPEST = 75;
const PIECES = 3;

/**
 * To and fro along a shallow bowl, less each time, and still again at the end.
 * `share` is 1 at the load and less for the links above it, so the chain leans.
 */
export function swayPath(at: Vector3, width: number, share: number): ReadonlyArray<Vector3> {
	const out = [at];
	for (let half = 0; half < HALF_SWINGS; half++) {
		const radius = width * share * (1 - half / HALF_SWINGS);
		const way = half % 2 === 0 ? 1 : -1;
		for (let step = 1; step <= PIECES * 2; step++) {
			const up = step <= PIECES ? step : PIECES * 2 - step;
			const angle = math.rad((STEEPEST * up) / PIECES);
			out.push(at.add(new Vector3(way * radius * math.sin(angle), radius * (1 - math.cos(angle)), 0)));
		}
	}
	return out;
}
