/**
 * Short Weight, "Rolling stock": loads ride round the yard on a loop of
 * dollies and a weighbridge reads each one in passing. Take the light one with
 * the forklift, and get it across the lanes to the marked scale.
 */

import { distance } from "shared/carry/carryRules";
import { Blocks, FREIGHT_BLOCKS } from "shared/jobs/freightLayout";
import { restOf, Way } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { Block, Spot } from "shared/world/districtLayout";

// ── Where it all stands ────────────────────────────────────────────────────
/** Eastbound past the weighbridge, then back west along the far side. */
export const LANE_Z = -70;
export const RETURN_Z = -96;
const SHED_X = -58;
const BEND_X = 42;
const BEND_STEPS = 12;

function loop(): Way {
	const [middle, radius] = [(LANE_Z + RETURN_Z) / 2, (LANE_Z - RETURN_Z) / 2];
	const out = [new Vector3(SHED_X, 0, LANE_Z)];
	for (let i = 0; i <= BEND_STEPS; i++) {
		const angle = (math.pi * i) / BEND_STEPS;
		out.push(new Vector3(BEND_X + math.sin(angle) * radius, 0, middle + math.cos(angle) * radius));
	}
	out.push(new Vector3(SHED_X, 0, RETURN_Z));
	return out;
}
export const LOOP: Way = loop();
export const LOOP_LENGTH = lengthOf(LOOP);
export const DOLLIES = 8;
export const DOLLY_SPEED = 7;
export const DOLLY_GAP = LOOP_LENGTH / DOLLIES;
export const BRIDGE_X = -36;
/** Studs along the loop to the weighbridge. */
export const BRIDGE_AT = BRIDGE_X - SHED_X;
/** The first dolly is just short of the bridge when everyone arrives. */
const FIRST_AT = BRIDGE_AT - 14;

export function startOf(dolly: number): number {
	return (FIRST_AT - dolly * DOLLY_GAP + LOOP_LENGTH) % LOOP_LENGTH;
}
export function wayFrom(dolly: number): Way {
	return restOf(LOOP, startOf(dolly));
}

export const FORKLIFT: Spot = { x: 6, z: -50 };
export const FORKLIFT_REACH = 8;
/** Between the lanes, where whatever falls off the forks comes to rest. */
export const STRIP_Z = (LANE_Z + RETURN_Z) / 2;
/** Clear of the weighbridge's post at one end and the bend at the other. */
const STRIP_X = { from: -26, to: 36 };
export const MARKED_SCALE: Spot = { x: 6, z: -112 };
export const SCALE_SPOT: Spot = { x: 6, z: -103.5 };
export const SCALE_REACH = 8;
export const STOCK_EXIT: Spot = { x: 13, z: -104 };
/** Along the far wall, where full loads are set aside. */
export function setAside(index: number): Spot {
	return { x: -12 - index * 7.4, z: -116.5 };
}

const b = new Blocks();
b.add("LoopShed", "metal", [-66, -51], [-104, -62], [0, 15]);
b.add("ScaleBed", "metal", [1, 11], [-117, -107], [0, 1.2]);
b.add("AsideGuard", "metal", [-66, -8], [-122, -112], [0, 12]);
b.add("BoardPost", "metal", [BRIDGE_X - 1, BRIDGE_X + 1], [-84, -82], [0, 16]);
export const STOCK_BLOCKS: ReadonlyArray<Block> = [...FREIGHT_BLOCKS, ...b.all];
export const STOCK_UNSEEN: ReadonlyArray<string> = ["AsideGuard"];

// ── Driving ────────────────────────────────────────────────────────────────
/** How near the forklift has to come to a dolly to take its load. */
export const FORK_REACH = 10;
/** A dolly this close knocks the load off the forks. */
export const BUMP = { along: 7, across: 4.5 };
/** After taking a load, before anything can knock it off again. */
export const STEADY_SECONDS = 1.2;

export function bumps(dolly: Spot, here: Spot): boolean {
	return math.abs(dolly.x - here.x) < BUMP.along && math.abs(dolly.z - here.z) < BUMP.across;
}

/** Inside the shed there is nothing to reach or to run into. */
export function inTheOpen(dolly: Spot): boolean {
	return dolly.x > -51;
}

// ── What weighs what ───────────────────────────────────────────────────────
export interface StockPlan {
	/** The number painted on each dolly's load. */
	readonly numbers: ReadonlyArray<number>;
	/** The dolly whose load is short. Never the first to cross the bridge, and never far behind it. */
	readonly light: number;
}

export function planStock(rng: Rng): StockPlan {
	const shift = rng.nextInteger(0, DOLLIES - 1);
	const numbers = new Array<number>();
	for (let i = 0; i < DOLLIES; i++) numbers.push(((i * 3 + shift) % DOLLIES) + 1);
	return { numbers, light: rng.nextInteger(1, 3) };
}

export type LoadPlace = "line" | "forks" | "strip" | "aside" | "scale";
export type StockMove =
	| { readonly kind: "climb on"; readonly label: string }
	| { readonly kind: "fork"; readonly load: number; readonly dolly: number; readonly label: string }
	| { readonly kind: "pick up"; readonly load: number; readonly label: string }
	| { readonly kind: "weigh"; readonly load: number; readonly label: string };

export class Stock {
	public driving = false;
	/** Loads are known by the dolly they started on. */
	public readonly places = new Array<LoadPlace>(DOLLIES, "line");
	/** Which load rides on each dolly now. */
	public readonly riding = new Array<number>();
	public readonly spilledAt = new Map<number, number>();
	public lastRead: number | undefined;
	/** How often the light load has crossed the bridge. */
	public sightings = 0;
	public spills = 0;

	constructor(public readonly plan: StockPlan) {
		for (let i = 0; i < DOLLIES; i++) this.riding.push(i);
	}

	public nameOf(load: number): string {
		return `load ${this.plan.numbers[load]}`;
	}

	public poundsOf(load: number): string {
		return load === this.plan.light ? "2,400 lb" : "3,600 lb";
	}

	public carried(): number | undefined {
		const load = this.places.indexOf("forks");
		return load !== -1 ? load : undefined;
	}

	public isDone(): boolean {
		return this.places[this.plan.light] === "scale";
	}

	public asideCount(): number {
		return this.places.filter((place) => place === "aside").size();
	}

	/** A dolly's wheels touch the bridge. */
	public read(dolly: number): number | undefined {
		const load = this.riding[dolly];
		if (load === -1) return undefined;
		this.lastRead = load;
		if (load === this.plan.light) this.sightings += 1;
		return load;
	}

	/** `dollies` is where each dolly is now, or undefined while it is in the shed. */
	public offer(here: Spot, dollies: ReadonlyArray<Spot | false>): StockMove | undefined {
		if (this.isDone()) return undefined;
		if (!this.driving) {
			if (distance(here, FORKLIFT) > FORKLIFT_REACH) return undefined;
			return { kind: "climb on", label: "Climb on the forklift" };
		}
		const carried = this.carried();
		if (carried !== undefined && distance(here, SCALE_SPOT) <= SCALE_REACH) {
			return { kind: "weigh", load: carried, label: "Set it on the marked scale" };
		}
		let best: StockMove | undefined;
		let gap = FORK_REACH;
		if (carried === undefined) {
			for (const [load, x] of this.spilledAt) {
				const away = distance(here, { x, z: STRIP_Z });
				if (away > gap) continue;
				best = { kind: "pick up", load, label: `Pick up ${this.nameOf(load)} again` };
				gap = away;
			}
		}
		dollies.forEach((at, dolly) => {
			const load = this.riding[dolly];
			if (at === false || load === -1) return;
			const away = distance(here, at);
			if (away > gap) return;
			const name = this.nameOf(load);
			const label = carried === undefined ? `Block ${name} with the forks` : `Swap it for ${name}`;
			best = { kind: "fork", load, dolly, label };
			gap = away;
		});
		return best;
	}

	/** Take a load off its dolly. One already on the forks takes its place. */
	public fork(dolly: number): void {
		const load = this.riding[dolly];
		if (load === -1) return;
		const carried = this.carried();
		this.riding[dolly] = carried ?? -1;
		if (carried !== undefined) this.places[carried] = "line";
		this.places[load] = "forks";
	}

	public pickUp(load: number): void {
		if (!this.spilledAt.has(load) || this.carried() !== undefined) return;
		this.spilledAt.delete(load);
		this.places[load] = "forks";
	}

	/** Knocked off. Returns where along the strip it comes to rest, clear of anything already there. */
	public spill(x: number): number | undefined {
		const load = this.carried();
		if (load === undefined) return undefined;
		this.spills += 1;
		this.places[load] = "strip";
		let at = math.clamp(x, STRIP_X.from, STRIP_X.to);
		const taken = (spot: number) => {
			for (const [, other] of this.spilledAt) if (math.abs(other - spot) < 8) return true;
			return false;
		};
		const way = at > 0 ? -1 : 1;
		while (taken(at)) at += way * 4;
		this.spilledAt.set(load, at);
		return at;
	}

	/** Returns whether it was the short one. */
	public weigh(): boolean {
		const load = this.carried();
		if (load === undefined) return false;
		const right = load === this.plan.light;
		this.places[load] = right ? "scale" : "aside";
		return right;
	}

	public task(): string {
		if (this.isDone()) return "Take Rosa the signed slip";
		if (!this.driving) return "Climb on the forklift";
		if (this.carried() !== undefined) return "Cross the lanes to the marked scale";
		if (this.places[this.plan.light] === "strip") return "It fell between the lanes. Pick it up again";
		if (this.lastRead === undefined) return "Watch the weighbridge for a light load";
		return `Load ${this.plan.numbers[this.lastRead]} weighs ${this.poundsOf(this.lastRead)}. Should be 3,600`;
	}
}
