/** What two families can do for each other on one job. */

import { across, Dock, DOCKS, Lane, LANES, ROWS } from "shared/jobs/basinLayout";
import { Rng } from "shared/rng";

export const CASES = 2;
/** One case for each family to start beside. */
export type CaseId = Dock;

export type CaseState =
	/** Lying somewhere, or in somebody's hands. */
	| "loose"
	/** On the cart, on this side of the water. */
	| "on cart"
	| "crossing"
	| "secured";

// ── Across the gap ─────────────────────────────────────────────────────────
export const CROSS_SECONDS = 2.8;
/** Standing this near the rails stops a cart. */
export const CATCH_REACH = 10;

export class Gap {
	/** Which way the bridge leans, and so which way a cart rolls. */
	public leans: Dock;
	public readonly state: Record<CaseId, CaseState> = { west: "loose", east: "loose" };
	/** Which side of the water each case is on. */
	public readonly side: Record<CaseId, Dock> = { west: "west", east: "east" };

	constructor(rng: Rng) {
		this.leans = DOCKS[rng.nextInteger(0, 1)];
	}

	/** Every case belongs on the other family's side. */
	public target(id: CaseId): Dock {
		return across(id);
	}

	public turn(): boolean {
		if (DOCKS.some((id) => this.state[id] === "crossing")) return false;
		this.leans = across(this.leans);
		return true;
	}

	public onCart(dock: Dock): CaseId | undefined {
		return DOCKS.find((id) => this.state[id] === "on cart" && this.side[id] === dock);
	}

	public load(id: CaseId): boolean {
		if (this.state[id] !== "loose" || this.onCart(this.side[id]) !== undefined) return false;
		this.state[id] = "on cart";
		return true;
	}

	public canSend(dock: Dock): boolean {
		return this.onCart(dock) !== undefined && this.leans === across(dock);
	}

	public send(dock: Dock): CaseId | undefined {
		const id = this.onCart(dock);
		if (id === undefined || !this.canSend(dock)) return undefined;
		this.state[id] = "crossing";
		return id;
	}

	public arrive(id: CaseId): void {
		if (this.state[id] !== "crossing") return;
		this.state[id] = "loose";
		this.side[id] = across(this.side[id]);
	}

	/** Carried round on foot, which always works too. */
	public carriedTo(id: CaseId, dock: Dock): void {
		if (this.state[id] === "loose") this.side[id] = dock;
	}

	public secure(id: CaseId): boolean {
		if (this.state[id] !== "loose" || this.side[id] !== this.target(id)) return false;
		this.state[id] = "secured";
		return true;
	}

	public secured(): number {
		return DOCKS.filter((id) => this.state[id] === "secured").size();
	}

	/** What the family on this dock could do next. */
	public task(dock: Dock): string {
		if (this.secured() === CASES) return "Both cases are in! Meet at the cars";
		const own = this.state[dock];
		const theirs = across(dock);
		if (own === "crossing") return "It's rolling! Now help them with theirs";
		if (own === "on cart") return this.leans === theirs ? "Send your cart across" : "Turn the bridge their way";
		if (own === "loose" && this.side[dock] === dock) return "Put your case on the cart by the bridge";
		if (this.state[theirs] === "crossing") return "Here it comes! Stand by the rails and stop it";
		if (this.state[theirs] === "loose" && this.side[theirs] === dock) return "Take their case to your hatch";
		if (this.state[theirs] === "secured") return "Yours is over there. They have it from here";
		return this.leans === dock ? "Their cart rolls to you next. Be there" : "Turn the bridge so theirs can come";
	}
}

// ── The relay ──────────────────────────────────────────────────────────────
export function planRelay(rng: Rng): Dock {
	return DOCKS[rng.nextInteger(0, 1)];
}

export class Relay {
	public readonly state: Record<CaseId, CaseState> = { west: "loose", east: "loose" };
	public passed = false;
	public gateOpen = false;

	/** `stuck` is the family whose gate only opens from outside. */
	constructor(public readonly stuck: Dock) {}

	public pass(): boolean {
		if (this.passed || this.state[this.stuck] !== "loose") return false;
		this.passed = true;
		this.state[this.stuck] = "crossing";
		return true;
	}

	public land(): void {
		if (this.state[this.stuck] === "crossing") this.state[this.stuck] = "loose";
	}

	public secured(): number {
		return DOCKS.filter((id) => this.state[id] === "secured").size();
	}

	public task(dock: Dock): string {
		const all = this.secured() === CASES;
		if (dock === this.stuck) {
			if (this.gateOpen) return all ? "Meet at the cars" : "Your gate is open! Help carry";
			return this.passed ? "They have to open your gate from outside" : "Slide your case through the hatch";
		}
		if (!all) return this.passed ? "Run both cases to the cars" : "Take your case. Theirs comes by the hatch";
		return this.gateOpen ? "Meet at the cars" : "Open their gate. Nobody goes home alone";
	}
}

// ── The convoy ─────────────────────────────────────────────────────────────
/** In each wall one way is blocked for good. The other only needs a push. */
export function planConvoy(rng: Rng): ReadonlyArray<Lane> {
	return ROWS.map(() => LANES[rng.nextInteger(0, 1)]);
}
export const PUSH_SPEED = 7;
export const PUSH_NEAR = 8.5;
