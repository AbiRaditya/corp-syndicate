/**
 * The Night Whistle, "Signal box": three trains, three crossings and one green
 * light. Whoever has it moves, and everyone else stands where they are. A
 * train that finds a crossing taken brakes by itself.
 */

import { CLERK_LINE, EXPRESS_LINE, FREIGHT_LINE } from "shared/jobs/railLayout";
import { between, reversed, Way } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

export type TrainId = "clerk" | "express" | "freight";
export const TRAIN_IDS: ReadonlyArray<TrainId> = ["clerk", "express", "freight"];

/** Studs along a way to the point nearest this spot. */
function along(way: Way, { x, z }: Spot): number {
	const spot = new Vector3(x, 0, z);
	let [best, nearest, total] = [0, math.huge, 0];
	for (let i = 1; i < way.size(); i++) {
		const leg = way[i].sub(way[i - 1]);
		const on = math.clamp(spot.sub(way[i - 1]).Dot(leg.Unit), 0, leg.Magnitude);
		const gap = way[i - 1].add(leg.Unit.mul(on)).sub(spot).Magnitude;
		if (gap < nearest) {
			nearest = gap;
			best = total + on;
		}
		total += leg.Magnitude;
	}
	return best;
}

interface TrainInfo {
	readonly name: string;
	readonly way: Way;
	readonly length: number;
	readonly speed: number;
	/** Middles of its cars, from the middle of the train. */
	readonly cars: ReadonlyArray<number>;
}
export const CAR_GAP = 14.5;
export const TRAINS: Record<TrainId, TrainInfo> = {
	clerk: { name: "clerk's car", way: CLERK_LINE, length: lengthOf(CLERK_LINE), speed: 11, cars: [0] },
	express: {
		name: "express",
		way: EXPRESS_LINE,
		length: lengthOf(EXPRESS_LINE),
		speed: 12,
		cars: [-CAR_GAP, 0, CAR_GAP],
	},
	freight: {
		name: "freight",
		way: FREIGHT_LINE,
		length: lengthOf(FREIGHT_LINE),
		speed: 9,
		cars: [-CAR_GAP * 1.5, -CAR_GAP * 0.5, CAR_GAP * 0.5, CAR_GAP * 1.5],
	},
};
/** From the middle of a car to its buffers. */
export const CAR_HALF = 6.5;

export function halfOf(id: TrainId): number {
	const { cars } = TRAINS[id];
	return cars[cars.size() - 1] + CAR_HALF;
}

// ── Crossings ──────────────────────────────────────────────────────────────
interface Crossing {
	readonly spot: Spot;
	readonly on: Partial<Record<TrainId, number>>;
}
function crossing(spot: Spot, a: TrainId, b: TrainId): Crossing {
	return { spot, on: { [a]: along(TRAINS[a].way, spot), [b]: along(TRAINS[b].way, spot) } };
}
export const CROSSINGS: ReadonlyArray<Crossing> = [
	crossing({ x: -10, z: -62 }, "clerk", "express"),
	crossing({ x: -10, z: -100 }, "clerk", "freight"),
	crossing({ x: 54, z: -62 }, "express", "freight"),
];
/** A car this near the middle of a crossing is in the way. */
const TAKEN = 5.5;
/** Trains stop this far short of one. */
const SHORT_OF = 8.5;

export interface TrainState {
	/** The middle of the train, along its way. */
	at: number;
	way: 1 | -1;
}

export type StopReason = "end" | "blocked";
export interface Stretch {
	readonly studs: number;
	readonly why: StopReason;
	readonly by?: TrainId;
}

export class SignalYard {
	public green: TrainId | undefined;
	public nearMisses = 0;
	public pulls = 0;
	public docked = false;

	constructor(public readonly trains: Record<TrainId, TrainState>) {}

	public occupies(id: TrainId, { on }: Crossing): boolean {
		const at = on[id];
		return at !== undefined && math.abs(this.trains[id].at - at) < halfOf(id) + TAKEN;
	}

	/** How far this train can go while everyone else stands still, and what stops it there. */
	public ahead(id: TrainId): Stretch {
		const { at, way } = this.trains[id];
		const half = halfOf(id);
		const { length } = TRAINS[id];
		const last = id === "clerk" ? length : length - half;
		let best: Stretch = { studs: math.max(0, way === 1 ? last - at : at - half), why: "end" };
		for (const each of CROSSINGS) {
			const middle = each.on[id];
			if (middle === undefined || this.occupies(id, each)) continue;
			const gap = (middle - at) * way;
			if (gap < 0) continue;
			const by = TRAIN_IDS.find((other) => other !== id && this.occupies(other, each));
			const studs = math.max(0, gap - half - SHORT_OF);
			if (by !== undefined && studs < best.studs) best = { studs, why: "blocked", by };
		}
		return best;
	}

	public grant(id: TrainId): boolean {
		if (this.docked || this.green === id) return false;
		this.green = id;
		this.pulls += 1;
		return true;
	}

	/** The train with the green light has gone this far. */
	public moved(studs: number): void {
		const { green } = this;
		if (green === undefined) return;
		const { studs: most } = this.ahead(green);
		const train = this.trains[green];
		train.at += math.clamp(studs, 0, most) * train.way;
	}

	/** It has come to the end of its stretch. */
	public stopped(why: StopReason): void {
		const { green } = this;
		if (green === undefined) return;
		if (why === "blocked") {
			this.nearMisses += 1;
			this.green = undefined;
		} else if (green === "clerk") {
			this.docked = true;
			this.green = undefined;
		} else this.trains[green].way = this.trains[green].way === 1 ? -1 : 1;
	}

	/** What is in the clerk's way, nearest first. */
	public inTheWay(): TrainId | undefined {
		const { by } = this.ahead("clerk");
		return by;
	}

	public task(): string {
		if (this.docked) return "Take the freight book from the clerk";
		const by = this.inTheWay();
		if (this.green === "clerk") return "The clerk is rolling. Keep his track clear";
		if (by === undefined) return "The way is clear! Give the clerk the green";
		if (this.green === by) return `Wait until the ${TRAINS[by].name} is off the crossing`;
		return `The ${TRAINS[by].name} blocks him. Give it the green`;
	}
}

/** The way one car of a train takes over this many studs. */
export function stretchOf(id: TrainId, car: number, state: TrainState, studs: number): Way {
	const from = state.at + car;
	if (state.way === 1) return between(TRAINS[id].way, from, from + studs);
	return reversed(between(TRAINS[id].way, from - studs, from));
}

/** The express is running when everyone arrives. Both trains start somewhere on their lines, with at least one of them across the clerk's. */
export function planSignals(rng: Rng): SignalYard {
	const way = (): 1 | -1 => (rng.nextInteger(0, 1) === 0 ? 1 : -1);
	const [byExpress, byFreight, shared] = CROSSINGS;
	const nudge = () => rng.nextInteger(-10, 10);
	const pattern = rng.nextInteger(0, 2);
	const express = { at: byExpress.on.express! + nudge(), way: way() };
	const freight = { at: byFreight.on.freight! + nudge(), way: way() };
	// Sometimes one of them stands across the other's line instead, and has to go first.
	if (pattern === 1) express.at = shared.on.express! - 4;
	if (pattern === 2) freight.at = shared.on.freight! + rng.nextInteger(-6, 0);
	return new SignalYard({ clerk: { at: CAR_HALF, way: 1 }, express, freight });
}
