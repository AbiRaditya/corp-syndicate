/**
 * What the things look like until somebody has drawn them: a few plain shapes
 * in the right size and color. A finished model always comes first. Every part
 * is measured from the middle of the thing.
 */

import { HeldId } from "shared/props/held";
import { BigId, ThingId } from "shared/props/kinds";

type Three = readonly [number, number, number];

export interface Shape {
	readonly size: Three;
	readonly at: Three;
	readonly color: Three;
	readonly of?: "wood" | "metal" | "cloth" | "glass";
	/** A cylinder lies along x. Turned in degrees, as everything else. */
	readonly round?: boolean;
	readonly turn?: Three;
}

type Borrowed = "hall/chair" | "loot/crate" | "steel/lunch tin" | "street/drum" | "street/hydrant";

/** Something finished that stands in or on it. */
export interface Lent {
	readonly id: Borrowed;
	readonly size: Three;
	readonly at: Three;
	/** Degrees about y. */
	readonly turn?: number;
}

export interface Look {
	/** Something finished that will do until it has a model of its own. */
	readonly borrowed?: Borrowed;
	/** The same, put together from several. Then only the first `frame` of the shapes are drawn as well. */
	readonly lent?: ReadonlyArray<Lent>;
	readonly frame?: number;
	readonly shapes: ReadonlyArray<Shape>;
}

const OAK: Three = [126, 84, 50];
const PINE: Three = [158, 116, 72];
const DARK: Three = [88, 58, 38];
const IRON: Three = [64, 64, 70];
const TIN: Three = [142, 146, 150];
const RED: Three = [146, 48, 40];
const GREEN: Three = [44, 84, 64];
const FLOUR: Three = [226, 216, 194];
const UP: Three = [0, 0, 90];

function legs(w: number, h: number, d: number, thick: number, y: number, color: Three): Array<Shape> {
	const out = new Array<Shape>();
	for (const x of [-1, 1])
		for (const z of [-1, 1])
			out.push({
				size: [thick, h, thick],
				at: [(x * (w - thick)) / 2, y, (z * (d - thick)) / 2],
				color,
				of: "wood",
			});
	return out;
}

/** One crate, with its battens, standing anywhere. */
function crate(size: Three, [x, y, z]: Three): Array<Shape> {
	const [w, h, d] = size;
	const out: Array<Shape> = [{ size: [w - 0.16, h - 0.16, d - 0.16], at: [x, y, z], color: PINE, of: "wood" }];
	for (const up of [-1, 1])
		out.push({ size: [w, 0.34, d], at: [x, y + (up * (h - 0.34)) / 2, z], color: OAK, of: "wood" });
	return out;
}

const HELD_LOOKS: Record<HeldId, Look> = {
	chair: {
		borrowed: "hall/chair",
		shapes: [
			{ size: [1.9, 0.22, 1.8], at: [0, -0.1, 0], color: OAK, of: "wood" },
			...legs(1.8, 1.9, 1.7, 0.22, -1.1, DARK),
			{ size: [0.22, 2.1, 0.22], at: [-0.8, 1, -0.8], color: DARK, of: "wood" },
			{ size: [0.22, 2.1, 0.22], at: [0.8, 1, -0.8], color: DARK, of: "wood" },
			{ size: [1.5, 0.44, 0.16], at: [0, 1.66, -0.8], color: OAK, of: "wood" },
			{ size: [1.5, 0.3, 0.16], at: [0, 0.8, -0.8], color: OAK, of: "wood" },
		],
	},
	crate: { borrowed: "loot/crate", shapes: crate([2.4, 2.2, 2.4], [0, 0, 0]) },
	toolbox: {
		shapes: [
			{ size: [2.3, 0.8, 1.1], at: [0, -0.25, 0], color: RED, of: "metal" },
			{ size: [2.34, 0.16, 1.14], at: [0, 0.18, 0], color: IRON, of: "metal" },
			{ size: [1.2, 0.14, 0.16], at: [0, 0.58, 0], color: IRON, of: "metal" },
			{ size: [0.14, 0.4, 0.16], at: [-0.55, 0.42, 0], color: IRON, of: "metal" },
			{ size: [0.14, 0.4, 0.16], at: [0.55, 0.42, 0], color: IRON, of: "metal" },
		],
	},
	wrench: {
		shapes: [
			{ size: [0.28, 0.2, 1.7], at: [0, 0, 0.3], color: IRON, of: "metal" },
			{ size: [0.7, 0.24, 0.34], at: [0, 0, -0.62], color: TIN, of: "metal" },
			{ size: [0.2, 0.24, 0.44], at: [-0.25, 0, -0.98], color: TIN, of: "metal" },
			{ size: [0.2, 0.24, 0.44], at: [0.25, 0, -0.98], color: TIN, of: "metal" },
		],
	},
	bucket: {
		shapes: [
			{ size: [1.44, 1.4, 1.4], at: [0, -0.06, 0], color: TIN, of: "metal", round: true, turn: UP },
			{ size: [0.14, 1.6, 1.6], at: [0, 0.66, 0], color: IRON, of: "metal", round: true, turn: UP },
			{ size: [0.05, 1.36, 1.36], at: [0, 0.72, 0], color: [38, 36, 38], of: "metal", round: true, turn: UP },
		],
	},
	"lunch tin": {
		borrowed: "steel/lunch tin",
		shapes: [
			{ size: [1.54, 1, 0.95], at: [0, -0.28, 0], color: GREEN, of: "metal" },
			{ size: [0.9, 0.12, 0.12], at: [0, 0.5, 0], color: IRON, of: "metal" },
		],
	},
	flour: {
		shapes: [
			{ size: [2, 1.1, 2.2], at: [0, -0.05, 0.1], color: FLOUR, of: "cloth" },
			{ size: [1, 0.7, 0.5], at: [0, 0.1, -1.1], color: [206, 194, 168], of: "cloth" },
			{ size: [1.1, 0.06, 1.1], at: [0, 0.53, 0.2], color: RED, of: "cloth" },
		],
	},
	pan: {
		shapes: [
			{ size: [0.3, 1.6, 1.6], at: [0, 0, -0.7], color: [44, 42, 46], of: "metal", round: true, turn: UP },
			{ size: [0.24, 0.16, 1.5], at: [0, 0.05, 0.8], color: [58, 54, 56], of: "metal" },
		],
	},
	newspaper: {
		shapes: [
			{
				size: [1.9, 0.46, 0.46],
				at: [0, 0, 0],
				color: [224, 216, 198],
				of: "cloth",
				round: true,
				turn: [0, 90, 0],
			},
			{ size: [0.3, 0.49, 0.49], at: [0, 0, 0], color: [60, 56, 54], of: "cloth", round: true, turn: [0, 90, 0] },
		],
	},
	lid: {
		shapes: [
			{ size: [0.16, 2.3, 2.3], at: [0, -0.1, 0], color: TIN, of: "metal", round: true, turn: UP },
			{ size: [0.14, 1.7, 1.7], at: [0, 0.02, 0], color: [122, 126, 130], of: "metal", round: true, turn: UP },
			{ size: [0.8, 0.14, 0.2], at: [0, 0.18, 0], color: IRON, of: "metal" },
		],
	},
};

const BIG_LOOKS: Record<BigId, Look> = {
	table: {
		shapes: [
			{ size: [6, 0.24, 3.4], at: [0, 1.23, 0], color: OAK, of: "wood" },
			...legs(5.6, 2.46, 3, 0.34, -0.12, DARK),
			{ size: [5.2, 0.3, 0.16], at: [0, 0.9, 1.3], color: DARK, of: "wood" },
			{ size: [5.2, 0.3, 0.16], at: [0, 0.9, -1.3], color: DARK, of: "wood" },
		],
	},
	barrel: {
		borrowed: "street/drum",
		shapes: [
			{ size: [3.4, 2.1, 2.1], at: [0, 0, 0], color: [70, 92, 100], of: "metal", round: true, turn: UP },
			{ size: [0.2, 2.3, 2.3], at: [0, 0.7, 0], color: IRON, of: "metal", round: true, turn: UP },
			{ size: [0.2, 2.3, 2.3], at: [0, -0.7, 0], color: IRON, of: "metal", round: true, turn: UP },
		],
	},
	stack: {
		lent: [
			{ id: "loot/crate", size: [3.3, 2.9, 3.2], at: [0, -2.75, 0] },
			{ id: "loot/crate", size: [3, 2.8, 2.9], at: [0.15, 0.1, 0.1], turn: 94 },
			{ id: "loot/crate", size: [2.7, 2.7, 2.6], at: [-0.12, 2.85, -0.05], turn: -6 },
		],
		shapes: [
			...crate([3.4, 2.9, 3.2], [0, -2.75, 0]),
			...crate([3, 2.8, 2.9], [0.15, 0.1, 0.1]),
			...crate([2.7, 2.7, 2.6], [-0.12, 2.85, -0.05]),
		],
	},
	shelf: {
		lent: [
			{ id: "loot/crate", size: [1.5, 1.4, 1.3], at: [-1.6, -2.3, 0] },
			{ id: "steel/lunch tin", size: [1.5, 1.5, 0.9], at: [1.3, -2.25, 0], turn: 12 },
			{ id: "loot/crate", size: [1.8, 1.3, 1.3], at: [0.9, -0.16, 0], turn: 90 },
			{ id: "loot/crate", size: [1.3, 1.2, 1.2], at: [-1.5, 2, 0] },
			{ id: "steel/lunch tin", size: [1.4, 1.4, 0.9], at: [1, 2.1, 0], turn: 200 },
		],
		frame: 6,
		shapes: [
			{ size: [0.24, 7.6, 1.6], at: [-2.88, 0, 0], color: IRON, of: "metal" },
			{ size: [0.24, 7.6, 1.6], at: [2.88, 0, 0], color: IRON, of: "metal" },
			...[-3.1, -0.9, 1.3, 3.4].map(
				(y): Shape => ({ size: [5.6, 0.18, 1.6], at: [0, y, 0], color: DARK, of: "wood" }),
			),
			{ size: [1.5, 1.2, 1.1], at: [-1.8, -2.4, 0], color: RED, of: "metal" },
			{ size: [1.3, 1, 1.1], at: [1.2, -2.5, 0], color: TIN, of: "metal" },
			{ size: [1.9, 0.9, 1.1], at: [0.9, -0.36, 0], color: PINE, of: "wood" },
			{ size: [0.9, 1.3, 0.9], at: [-1.6, 2.04, 0], color: GREEN, of: "metal" },
			{ size: [1.2, 1, 1], at: [0.8, 1.9, 0], color: [150, 110, 52], of: "metal" },
		],
	},
	door: {
		shapes: [
			{ size: [3.4, 4, 0.3], at: [0, 0, 0], color: GREEN, of: "metal" },
			{ size: [2.6, 1.3, 0.34], at: [0, 1.1, 0], color: [30, 60, 46], of: "metal" },
			{ size: [0.4, 0.16, 0.5], at: [1.3, -0.2, 0], color: TIN, of: "metal" },
		],
	},
	hydrant: {
		borrowed: "street/hydrant",
		shapes: [
			{ size: [1.9, 0.9, 0.9], at: [0, -0.1, 0], color: RED, of: "metal", round: true, turn: UP },
			{ size: [0.3, 1.2, 1.2], at: [0, -1, 0], color: RED, of: "metal", round: true, turn: UP },
			{ size: [1.3, 0.5, 0.5], at: [0, 0.3, 0], color: TIN, of: "metal", round: true },
			{ size: [0.3, 0.6, 0.6], at: [0, 0.98, 0], color: TIN, of: "metal", round: true, turn: UP },
		],
	},
	switch: {
		shapes: [
			{ size: [1.5, 2.2, 0.4], at: [0, 0, 0.12], color: IRON, of: "metal" },
			{ size: [0.3, 1, 0.3], at: [0, 0.35, -0.2], color: RED, of: "metal", turn: [30, 0, 0] },
		],
	},
	valve: {
		shapes: [
			{ size: [0.3, 2.6, 2.6], at: [0, 0, 0], color: RED, of: "metal", round: true, turn: [0, 90, 0] },
			{ size: [0.34, 2, 2], at: [0, 0, 0], color: IRON, of: "metal", round: true, turn: [0, 90, 0] },
		],
	},
	hanging: {
		shapes: [
			{ size: [1.5, 1.5, 1.1], at: [0, 0.5, 0], color: [186, 128, 40], of: "metal" },
			{ size: [0.5, 1, 0.5], at: [0, -0.5, 0], color: IRON, of: "metal" },
			{ size: [1.4, 0.42, 0.5], at: [0.2, -1.05, 0], color: IRON, of: "metal" },
			{ size: [0.42, 0.8, 0.5], at: [0.8, -0.7, 0], color: IRON, of: "metal" },
		],
	},
	window: {
		shapes: [
			{ size: [4.7, 4.7, 0.1], at: [0, 0, 0], color: [150, 190, 196], of: "glass" },
			{ size: [0.2, 5, 0.3], at: [-2.4, 0, 0], color: DARK, of: "wood" },
			{ size: [0.2, 5, 0.3], at: [2.4, 0, 0], color: DARK, of: "wood" },
			{ size: [5, 0.2, 0.3], at: [0, 2.4, 0], color: DARK, of: "wood" },
			{ size: [5, 0.2, 0.3], at: [0, -2.4, 0], color: DARK, of: "wood" },
			{ size: [0.14, 4.7, 0.2], at: [0, 0, 0], color: DARK, of: "wood" },
		],
	},
	planks: {
		shapes: [
			{ size: [0.9, 4.4, 0.18], at: [-1.9, 0, 0], color: PINE, of: "wood", turn: [-7, 0, 3] },
			{ size: [0.8, 4.1, 0.18], at: [-0.8, -0.1, 0], color: OAK, of: "wood", turn: [-7, 0, -2] },
			{ size: [0.9, 4.3, 0.18], at: [0.4, 0, 0], color: PINE, of: "wood", turn: [-7, 0, 2] },
			{ size: [0.8, 3.8, 0.18], at: [1.6, -0.2, 0], color: OAK, of: "wood", turn: [-7, 0, -4] },
		],
	},
};

export const LOOKS: Record<ThingId, Look> = { ...HELD_LOOKS, ...BIG_LOOKS };

/**
 * How it sits in the right hand: where its middle is from the grip, and how it
 * is turned, in degrees. With the forearm held level, y is up and -z is ahead.
 * A bat points along y, and the barrel of a gun along -z.
 */
export const GRIPS: Record<HeldId, { readonly at: Three; readonly turn: Three }> = {
	// Legs first, like somebody with a lion.
	chair: { at: [-0.95, 0.35, -1.3], turn: [90, 0, 0] },
	crate: { at: [-1.1, 0.35, -1], turn: [0, 0, 0] },
	toolbox: { at: [0, 0.75, 0], turn: [180, 0, 0] },
	wrench: { at: [0, 0.75, 0], turn: [90, 0, 0] },
	bucket: { at: [0, 0.95, 0], turn: [180, 0, 0] },
	"lunch tin": { at: [0, 0.85, 0], turn: [180, 0, 0] },
	flour: { at: [-1.05, 0.25, -0.8], turn: [0, 0, 0] },
	pan: { at: [0, 1.15, 0], turn: [90, 0, 0] },
	newspaper: { at: [0, 0.75, 0], turn: [90, 0, 0] },
	lid: { at: [0, 0, -0.4], turn: [90, 0, 0] },
};
