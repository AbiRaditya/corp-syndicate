/** Written by the workshop, together with the models. Do not change it by hand. */

import { PlaceLamp, Standing } from "shared/places/models";

export const CROWN_IDS = [
	"crown/backs",
	"crown/barrier arm",
	"crown/bench",
	"crown/booth",
	"crown/cart",
	"crown/ceiling",
	"crown/columns",
	"crown/deck lamp",
	"crown/deck",
	"crown/far",
	"crown/floor",
	"crown/front east",
	"crown/front west",
	"crown/houses",
	"crown/inner walls",
	"crown/lamps",
	"crown/letters",
	"crown/lift frame",
	"crown/lift house",
	"crown/lift plate",
	"crown/neon",
	"crown/parapet",
	"crown/rails",
	"crown/ramp",
	"crown/sign",
	"crown/staff door",
	"crown/stairs",
	"crown/street lamp",
	"crown/street",
	"crown/switch handle",
	"crown/tyres",
] as const;
export type CrownId = (typeof CROWN_IDS)[number];

export const CROWN_MODELS: ReadonlyArray<Standing<CrownId | "steel/stack" | "roof/tank">> = [
	{ id: "crown/backs", mid: [0.0, 25.5, -102.95] },
	{ id: "crown/bench", mid: [-24.3, 6.645, -144.84] },
	{ id: "crown/booth", mid: [-11.465, 5.25, -37.81] },
	{ id: "crown/cart", mid: [0.04, 1.93, 0.0], at: [[64.5, 0, -31.5, 0]] },
	{ id: "crown/ceiling", mid: [0.0, 16.385, -90.0] },
	{ id: "crown/columns", mid: [0.0, 8.49, -92.0] },
	{
		id: "crown/deck lamp",
		mid: [0.0, 7.835, -3.095],
		at: [
			[-30, 18, -33, 0],
			[34, 18, -33, 0],
		],
	},
	{ id: "crown/deck", mid: [0.0, 18.315, -90.0] },
	{ id: "crown/far", mid: [-7.945, 58.0, -85.275] },
	{ id: "crown/floor", mid: [0.0, 0.155, -89.15] },
	{ id: "crown/front east", mid: [31.02, 11.9, -28.5] },
	{ id: "crown/front west", mid: [-48.18, 11.925, -29.51] },
	{ id: "crown/houses", mid: [0.0, 25.0, -16.0] },
	{ id: "crown/inner walls", mid: [0.0, 9.04, -89.0] },
	{ id: "crown/lamps", mid: [12.5, 14.59, -94.5] },
	{ id: "crown/letters", mid: [-12.555, 16.615, -26.74] },
	{ id: "crown/lift frame", mid: [0.295, 15.2, -104.0] },
	{ id: "crown/lift house", mid: [0.0, 25.33, -120.77] },
	{ id: "crown/parapet", mid: [0.0, 21.9, -91.22] },
	{ id: "crown/rails", mid: [0.0, 19.8, -84.38] },
	{ id: "crown/ramp", mid: [-69.9, 9.255, -83.35] },
	{ id: "crown/sign", mid: [1.625, 31.255, -34.59] },
	{ id: "crown/staff door", mid: [2.635, 4.35, 0.18], at: [[74.25, 0.1, -27.55, -3]] },
	{ id: "crown/stairs", mid: [72.925, 10.775, -57.47] },
	{
		id: "crown/street lamp",
		mid: [0.0, 8.335, 2.37],
		at: [
			[-50, 0, -20, 0],
			[30, 0, -20, 0],
		],
	},
	{ id: "crown/street", mid: [0.0, 0.19, -16.2] },
	{ id: "crown/tyres", mid: [-0.065, 2.045, 0.0], at: [[73.7, 0, -145.9, 0]] },
	{
		id: "steel/stack",
		mid: [0.0, 56.325, 0.315],
		at: [
			[-106, -14, -196, 0],
			[-82, -22, -210, 40],
			[104, -12, 56, 20],
			[82, -22, 72, 70],
		],
	},
	{
		id: "roof/tank",
		mid: [0.0, 12.55, 0.0],
		at: [
			[52, 36, -169, 0],
			[-64, 35, 9, 0],
		],
	},
];

/** What the job moves or switches off itself. */
export const CROWN_MOVERS: ReadonlyArray<Standing<CrownId>> = [
	{ id: "crown/barrier arm", mid: [-9.905, -0.725, 0.0], at: [[-17.15, 3.55, -31.4, 0]] },
	{ id: "crown/lift plate", mid: [0.0, 0.0, 0.0], at: [[0, 0.42, -104, 0]] },
	{ id: "crown/neon", mid: [0.0, 34.32, -33.97] },
	{ id: "crown/switch handle", mid: [0.0, 0.465, -0.07], at: [[18, 21.4, -32.95, 0]] },
];

/** The first 2 of them go out with the crown. */
export const CROWN_LAMPS: ReadonlyArray<PlaceLamp> = [
	// Crown over the street.
	{ at: [0, 34, -25], to: [0, 4, -14], angle: 115, range: 50, color: [255, 51, 33], brightness: 0.79 },
	// Crown over the deck.
	{ at: [0, 33, -40], to: [0, 18, -50], angle: 130, range: 44, color: [255, 51, 33], brightness: 0.57 },
	// Street lamp west.
	{ at: [-50, 13.4, -16.6], to: [-49, 0, -18], angle: 130, range: 40, color: [255, 207, 168], brightness: 0.79 },
	// Street lamp at the trunk.
	{ at: [30, 13.4, -16.6], to: [36, 0, -17], angle: 130, range: 42, color: [255, 207, 168], brightness: 0.79 },
	// Back door.
	{ at: [71, 11.2, -24.6], to: [71, 0, -26.5], angle: 120, range: 26, color: [255, 207, 168], brightness: 0.66 },
	// Booth.
	{ at: [-18.6, 8.6, -37], range: 26, color: [255, 207, 168], brightness: 0.6 },
	// Lift control.
	{ at: [15.2, 8, -94], range: 34, color: [255, 207, 168], brightness: 0.68 },
	// Light well.
	{ at: [36, 27, -92], to: [36, 0, -92], angle: 62, range: 44, color: [189, 207, 255], brightness: 0.91 },
	// Foot of the ramp.
	{ at: [-56, 12.5, -46], range: 34, color: [255, 207, 168], brightness: 0.61 },
	// Back stairs.
	{ at: [66.4, 13, -52], range: 32, color: [255, 207, 168], brightness: 0.64 },
	// Workbench.
	{ at: [5, 10.5, -141.5], range: 32, color: [255, 207, 168], brightness: 0.64 },
	// Deck lamp west.
	{ at: [-30, 30.6, -38.2], to: [-22, 18, -46], angle: 130, range: 48, color: [255, 207, 168], brightness: 0.85 },
	// Deck lamp east.
	{ at: [34, 30.6, -38.2], to: [25, 18, -46], angle: 130, range: 48, color: [255, 207, 168], brightness: 0.85 },
	// Lift house.
	{ at: [-6, 26.4, -114], to: [-6, 18, -108], angle: 130, range: 36, color: [255, 207, 168], brightness: 0.66 },
];
