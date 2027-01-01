/**
 * Everything in a room that a fight can use. What can be picked up is in
 * held.ts. The rest stays where it is: it is pushed, flipped, slammed or
 * turned, warns first, and then goes off in one direction.
 */

import { HELD, HeldId, isHeld, Stuff } from "shared/props/held";
import { NoiseKind } from "shared/watch/senses";
import { High } from "shared/places/place";
import { Spot } from "shared/world/districtLayout";

export type BigId =
	| "table"
	| "barrel"
	| "stack"
	| "shelf"
	| "door"
	| "hydrant"
	| "switch"
	| "valve"
	| "hanging"
	| "window"
	| "planks";
export type ThingId = HeldId | BigId;

/** What it does once somebody has set it off. */
export type Act = "flip" | "roll" | "tip" | "slam" | "spray" | "dark" | "blow" | "swing" | "none";

export interface Big {
	/** On the action button. Nothing for what only breaks. */
	readonly label: string;
	readonly act: Act;
	readonly stuff: Stuff;
	/** Width, height and depth in studs. */
	readonly size: readonly [number, number, number];
	/** Seconds in which everybody can see and hear it coming. */
	readonly warns: number;
	readonly hurts: number;
	/** Seconds it holds somebody up, and how far it pushes them. */
	readonly holds: number;
	readonly shoves: number;
	/** Head over heels. */
	readonly tumbles?: boolean;
	/** Seconds until it can be used again. Without it, once is enough. */
	readonly again?: number;
	/** Stops people and bullets. */
	readonly solid: boolean;
	readonly noise: NoiseKind;
	/** Blows until it is in pieces. Without it nothing breaks it. */
	readonly tough?: number;
	/** What is left of it can be picked up. */
	readonly leaves?: ReadonlyArray<HeldId>;
}

export const BIG: Record<BigId, Big> = {
	table: {
		label: "Flip the table",
		act: "flip",
		stuff: "wood",
		size: [6, 2.7, 3.4],
		warns: 0.32,
		hurts: 12,
		holds: 0.45,
		shoves: 4,
		solid: true,
		noise: "break",
		tough: 4,
	},
	barrel: {
		label: "Roll the barrel",
		act: "roll",
		stuff: "iron",
		size: [2.3, 3.4, 2.3],
		warns: 0.5,
		hurts: 24,
		holds: 0.9,
		shoves: 3,
		tumbles: true,
		again: 0.4,
		solid: true,
		noise: "break",
	},
	stack: {
		label: "Push the crates over",
		act: "tip",
		stuff: "wood",
		size: [3.4, 8.4, 3.2],
		warns: 0.85,
		hurts: 30,
		holds: 0.9,
		shoves: 2,
		tumbles: true,
		solid: true,
		noise: "break",
		leaves: ["crate"],
	},
	shelf: {
		label: "Pull the shelf down",
		act: "tip",
		stuff: "iron",
		size: [6, 7.6, 1.7],
		warns: 0.85,
		hurts: 28,
		holds: 0.9,
		shoves: 2,
		tumbles: true,
		solid: true,
		noise: "break",
		leaves: ["wrench", "lunch tin"],
	},
	door: {
		label: "Slam the door",
		act: "slam",
		stuff: "iron",
		size: [3.4, 4, 0.35],
		warns: 0.22,
		hurts: 18,
		holds: 0.65,
		shoves: 4.5,
		again: 3,
		solid: false,
		noise: "door",
	},
	hydrant: {
		label: "Open the hydrant",
		act: "spray",
		stuff: "iron",
		size: [1.3, 2.3, 1.3],
		warns: 0.45,
		hurts: 0,
		holds: 0.3,
		shoves: 0,
		again: 14,
		solid: true,
		noise: "hiss",
	},
	switch: {
		label: "Pull the switch",
		act: "dark",
		stuff: "iron",
		size: [1.5, 2.2, 0.7],
		warns: 0.25,
		hurts: 0,
		holds: 0,
		shoves: 0,
		again: 20,
		solid: false,
		noise: "door",
	},
	valve: {
		label: "Turn the valve",
		act: "blow",
		stuff: "iron",
		size: [2.64, 2.64, 0.7],
		warns: 0,
		hurts: 0,
		holds: 0,
		shoves: 0,
		again: 9,
		solid: false,
		noise: "hiss",
	},
	hanging: {
		label: "Shove the hook",
		act: "swing",
		stuff: "iron",
		size: [2, 2.6, 2],
		warns: 0.35,
		hurts: 24,
		holds: 0.85,
		shoves: 5,
		tumbles: true,
		again: 6,
		solid: false,
		noise: "door",
	},
	window: {
		label: "",
		act: "none",
		stuff: "glass",
		size: [5, 5, 0.3],
		warns: 0,
		hurts: 0,
		holds: 0,
		shoves: 0,
		solid: false,
		noise: "break",
		tough: 1,
	},
	planks: {
		label: "",
		act: "none",
		stuff: "wood",
		size: [5, 4.4, 0.8],
		warns: 0,
		hurts: 0,
		holds: 0,
		shoves: 0,
		solid: false,
		noise: "break",
		tough: 1,
	},
};

/** Width, height and depth of what can be picked up, lying or standing there. */
export const SIZES: Record<HeldId, readonly [number, number, number]> = {
	chair: [1.9, 4, 2],
	crate: [2.4, 2.2, 2.4],
	toolbox: [2.3, 1.3, 1.1],
	wrench: [0.7, 0.24, 2.4],
	bucket: [1.6, 1.6, 1.6],
	"lunch tin": [1.54, 1.58, 0.95],
	flour: [2, 1.2, 2.6],
	pan: [1.6, 0.35, 3],
	newspaper: [0.5, 0.5, 1.9],
	lid: [2.3, 0.45, 2.3],
};

export function sizeOf(id: ThingId): readonly [number, number, number] {
	return isHeld(id) ? SIZES[id] : BIG[id].size;
}

export function stuffOf(id: ThingId): Stuff {
	return isHeld(id) ? HELD[id].stuff : BIG[id].stuff;
}

/** On the button: short, and it says what happens. */
export function labelOf(id: ThingId): string {
	return isHeld(id) ? `Grab the ${HELD[id].label.lower()}` : BIG[id].label;
}

/** People on watch hear a wrench as well as a falling shelf. */
export function noiseOf(id: ThingId): NoiseKind {
	if (!isHeld(id)) return BIG[id].noise;
	const { stuff } = HELD[id];
	return stuff === "cloth" || stuff === "paper" ? "swing" : stuff === "wood" ? "break" : "toss";
}

/** What may come close to what, in studs from the middle of somebody. */
export const TOUCHES = 3.4;

/**
 * One thing in a place, in the place's own studs. This line is all a job has to
 * write to have it.
 */
export interface Placed extends High {
	readonly id: ThingId;
	/** Degrees. 0 looks towards smaller z, as seen from the street. */
	readonly turn?: number;
	/** It is part of the place already, and only has to work. */
	readonly there?: boolean;
	/** The only way it goes: for what stands against a wall, and for a valve where the steam comes out. */
	readonly way?: Spot;
	/** A switch: everything this near goes dark. */
	readonly reach?: number;
	/** A hook or a lamp: how far below `y` it hangs. */
	readonly hangs?: number;
	/** A valve: which of the pipes the job has given it belongs to. */
	readonly works?: number;
	/** In the color of whatever it belongs to. */
	readonly paint?: readonly [number, number, number];
	/** Another word for the button. */
	readonly label?: string;
}
