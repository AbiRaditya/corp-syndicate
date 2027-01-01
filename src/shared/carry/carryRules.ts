/**
 * Who is holding what: loot, or a teammate who has been knocked down. The
 * server runs this.
 */

import { PICKUP_REACH, VAN_REACH } from "shared/config/balance";

export type LootKind = "cash" | "crate" | "jewel";
export type CarryKind = LootKind | "person";
export type LootState = "home" | "carried" | "dropped" | "delivered";
export type CarryAction = "pickup" | "deliver" | "none";

export interface Point {
	readonly x: number;
	readonly z: number;
	/** How high the floor is there. On the ground when that is missing. */
	readonly y?: number;
}

export interface LootSetup {
	readonly id: number;
	readonly district: number;
	readonly kind: CarryKind;
	readonly home: Point;
	/** The only van, or rescue point, this can be delivered to. */
	van: Point;
	/** Only this side may pick it up. Nobody may while it is "locked". */
	readonly team?: string;
	/** Set for people: the fighter being carried. */
	readonly fighterId?: string;
}

export interface LootItem extends LootSetup {
	team?: string;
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

/** Floors are further apart than this, and steps are not. */
const SAME_FLOOR = 6;

/** Near enough to touch: close by, and not through a ceiling. */
export function inReach(a: Point, b: Point, reach: number): boolean {
	return distance(a, b) <= reach && math.abs((a.y ?? 0) - (b.y ?? 0)) < SAME_FLOOR;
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

	public take(carrier: string, id: number, at: Point, team?: string): ActionResult {
		const item = this.get(id);
		if (item === undefined || !isFree(item) || this.carriedBy(carrier) !== undefined) return NOTHING;
		if (item.team !== undefined && item.team !== team) return NOTHING;
		if (!inReach(at, item.position, PICKUP_REACH)) return NOTHING;
		item.state = "carried";
		item.carrier = carrier;
		return { action: "pickup", item };
	}

	public deliver(carrier: string, at: Point, reach = VAN_REACH): ActionResult {
		const held = this.carriedBy(carrier);
		if (held === undefined || !inReach(at, held.van, reach)) return NOTHING;
		held.state = "delivered";
		held.carrier = undefined;
		held.position = held.van;
		return { action: "deliver", item: held };
	}

	/** Put it down: by choice, or because of a knockdown or leaving. */
	public release(carrier: string, at: Point): LootItem | undefined {
		const held = this.carriedBy(carrier);
		if (held === undefined) return undefined;
		held.state = "dropped";
		held.carrier = undefined;
		held.position = at;
		return held;
	}

	/** Say who may take the loot in this district, or let everyone. People keep their own side. */
	public allow(district: number, team: string | undefined): void {
		for (const item of this.items) if (item.district === district && item.kind !== "person") item.team = team;
	}

	/** Take something back out of the van and leave it on the ground. */
	public unload(id: number, at: Point): LootItem | undefined {
		const item = this.get(id);
		if (item === undefined || item.state !== "delivered") return undefined;
		item.state = "dropped";
		item.position = at;
		return item;
	}

	/** Put dropped loot back where it was taken from. */
	public returnHome(id: number): LootItem | undefined {
		const item = this.get(id);
		if (item === undefined || item.state !== "dropped") return undefined;
		item.state = "home";
		item.position = item.home;
		return item;
	}
}
