/**
 * Who is holding what: loot, or a teammate who has been knocked down. The
 * server runs this; the client only uses resolveAction to label its button.
 */

import { PICKUP_REACH, VAN_REACH } from "shared/config/balance";

export type LootKind = "cash" | "crate";
export type CarryKind = LootKind | "person";
export type LootState = "home" | "carried" | "dropped" | "delivered";
export type CarryAction = "pickup" | "drop" | "deliver" | "none";

export interface Point {
	readonly x: number;
	readonly z: number;
}

export interface LootSetup {
	readonly id: number;
	readonly district: number;
	readonly kind: CarryKind;
	readonly home: Point;
	/** The only van, or rescue point, this can be delivered to. */
	readonly van: Point;
	/** Set for people: only their own side may lift them. */
	readonly team?: string;
	/** Set for people: the fighter being carried. */
	readonly fighterId?: string;
}

export interface LootItem extends LootSetup {
	state: LootState;
	position: Point;
	carrier: string | undefined;
}

export interface ActionResult {
	readonly action: CarryAction;
	readonly item: LootItem | undefined;
}

export function distance(a: Point, b: Point): number {
	return math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

/** What the single action button does right now. */
export function resolveAction(carrying: boolean, vanDistance: number, itemDistance: number | undefined): CarryAction {
	if (carrying) return vanDistance <= VAN_REACH ? "deliver" : "drop";
	return itemDistance !== undefined && itemDistance <= PICKUP_REACH ? "pickup" : "none";
}

function isFree(item: LootItem): boolean {
	return item.state === "home" || item.state === "dropped";
}

const NOTHING: ActionResult = { action: "none", item: undefined };

export class LootBoard {
	private items: Array<LootItem>;

	constructor(setups: ReadonlyArray<LootSetup>) {
		this.items = [];
		for (const setup of setups) this.add(setup);
	}

	public add(setup: LootSetup): LootItem {
		const item: LootItem = { ...setup, state: "home", position: setup.home, carrier: undefined };
		this.items.push(item);
		return item;
	}

	public remove(id: number): void {
		this.items = this.items.filter((item) => item.id !== id);
	}

	public all(): ReadonlyArray<LootItem> {
		return this.items;
	}

	public get(id: number): LootItem | undefined {
		return this.items.find((item) => item.id === id);
	}

	public carriedBy(carrier: string): LootItem | undefined {
		return this.items.find((item) => item.carrier === carrier);
	}

	/** Do whatever the action button means for this carrier at this position. */
	public act(carrier: string, at: Point, team?: string): ActionResult {
		const held = this.carriedBy(carrier);
		if (held !== undefined) {
			if (resolveAction(true, distance(at, held.van), undefined) === "deliver") return this.deliver(carrier, at);
			return { action: "drop", item: this.release(carrier, at) };
		}
		const nearest = this.nearestFree(at, team);
		return nearest === undefined ? NOTHING : this.take(carrier, nearest.id, at, team);
	}

	public take(carrier: string, id: number, at: Point, team?: string): ActionResult {
		const item = this.get(id);
		if (item === undefined || !isFree(item) || this.carriedBy(carrier) !== undefined) return NOTHING;
		if (item.team !== undefined && item.team !== team) return NOTHING;
		if (resolveAction(false, math.huge, distance(at, item.position)) !== "pickup") return NOTHING;
		item.state = "carried";
		item.carrier = carrier;
		return { action: "pickup", item };
	}

	public deliver(carrier: string, at: Point): ActionResult {
		const held = this.carriedBy(carrier);
		if (held === undefined || distance(at, held.van) > VAN_REACH) return NOTHING;
		held.state = "delivered";
		held.carrier = undefined;
		held.position = held.van;
		return { action: "deliver", item: held };
	}

	/** Put it down: by choice, or because of a shove, a knockdown or leaving. */
	public release(carrier: string, at: Point): LootItem | undefined {
		const held = this.carriedBy(carrier);
		if (held === undefined) return undefined;
		held.state = "dropped";
		held.carrier = undefined;
		held.position = at;
		return held;
	}

	/** People do not count: a round is about the loot. */
	public allDelivered(district: number): boolean {
		return this.items.every(
			(item) => item.district !== district || item.kind === "person" || item.state === "delivered",
		);
	}

	public resetDistrict(district: number): Array<LootItem> {
		this.items = this.items.filter((item) => item.district !== district || item.kind !== "person");
		const reset = this.items.filter((item) => item.district === district);
		for (const item of reset) {
			item.state = "home";
			item.carrier = undefined;
			item.position = item.home;
		}
		return reset;
	}

	private nearestFree(at: Point, team?: string): LootItem | undefined {
		let best: LootItem | undefined;
		for (const item of this.items) {
			if (!isFree(item) || (item.team !== undefined && item.team !== team)) continue;
			if (best === undefined || distance(at, item.position) < distance(at, best.position)) best = item;
		}
		return best;
	}
}
