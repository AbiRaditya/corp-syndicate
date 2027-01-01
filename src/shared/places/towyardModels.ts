/** Written by the workshop, together with the models. Do not change it by hand. */

import { PlaceLamp, Standing } from "shared/places/models";

export const TOW_IDS = [
	"tow/bank",
	"tow/barrel",
	"tow/beyond ground",
	"tow/beyond houses",
	"tow/block east",
	"tow/block middle",
	"tow/block north",
	"tow/block south",
	"tow/boom",
	"tow/crane base",
	"tow/crane legs",
	"tow/crane",
	"tow/crate",
	"tow/depot door",
	"tow/depot",
	"tow/duchess asleep",
	"tow/duchess body",
	"tow/duchess head",
	"tow/duchess leg",
	"tow/duchess tail",
	"tow/fence east",
	"tow/fence north",
	"tow/fence south",
	"tow/fence west",
	"tow/fruit stand",
	"tow/gate plank 1",
	"tow/gate plank 2",
	"tow/gate plank 3",
	"tow/gate plank 4",
	"tow/gate plank 5",
	"tow/gate",
	"tow/kennel",
	"tow/lever stand drop",
	"tow/lever stand soft",
	"tow/lever",
	"tow/lot walls",
	"tow/lot",
	"tow/magnet",
	"tow/office room",
	"tow/office",
	"tow/plank",
	"tow/press",
	"tow/pump",
	"tow/road",
	"tow/rosas",
	"tow/row east",
	"tow/row north",
	"tow/row south",
	"tow/row west",
	"tow/scaffold",
	"tow/scrap line",
	"tow/shutter",
	"tow/walk",
	"tow/winch crank",
	"tow/winch",
	"tow/wires",
	"tow/workshop front",
	"tow/workshop room",
	"tow/workshop",
	"tow/wreck",
	"tow/wrecks 1",
	"tow/wrecks 2",
	"tow/wrecks 3",
	"tow/wrecks 4",
	"tow/wrecks 5",
	"tow/yard floor",
	"tow/truck",
	"tow/truck boom",
] as const;
export type TowId = (typeof TOW_IDS)[number];

export const TOW_MODELS: ReadonlyArray<Standing<TowId>> = [
	{ id: "tow/bank", mid: [70.0, 5.08, -107.985] },
	{ id: "tow/beyond ground", mid: [0.0, 0.0, -150.0] },
	{ id: "tow/beyond houses", mid: [0.0, 15.405, -150.0] },
	{ id: "tow/block east", mid: [106.4, 16.35, -150.6] },
	{ id: "tow/block middle", mid: [32.48, 16.35, -149.9] },
	{ id: "tow/block north", mid: [-70.0, 16.35, -247.1] },
	{ id: "tow/block south", mid: [-69.3, 15.95, -178.55] },
	{ id: "tow/crane base", mid: [-87.28, 7.7, -106.98] },
	{ id: "tow/crane legs", mid: [0.16, 22.4, 2.585], at: [[-89, 0, -107, 0]] },
	{ id: "tow/depot", mid: [-70.0, 13.9, -215.0] },
	{ id: "tow/fence east", mid: [-13.07, 7.8, -67.0] },
	{ id: "tow/fence north", mid: [-91.0, 7.8, -141.43] },
	{ id: "tow/fence south", mid: [-70.0, 7.79, -28.775] },
	{ id: "tow/fence west", mid: [-126.93, 7.8, -87.25] },
	{ id: "tow/fruit stand", mid: [0.0, 5.8, 1.89], at: [[-70, 0, -144.5, 180]] },
	{ id: "tow/gate", mid: [-41.0, 11.1, -28.7] },
	{ id: "tow/kennel", mid: [-100.115, 3.07, -43.205] },
	{ id: "tow/lever stand drop", mid: [0.0, 1.58, 0.0], at: [[-81, 0, -103.5, 90]] },
	{ id: "tow/lever stand soft", mid: [0.0, 1.58, 0.0], at: [[-81, 0, -110.5, 90]] },
	{ id: "tow/lot walls", mid: [70.0, 13.8, -150.0] },
	{ id: "tow/lot", mid: [70.0, 6.595, -150.0] },
	{ id: "tow/office room", mid: [-70.0, 5.5, -39.08] },
	{ id: "tow/office", mid: [-70.925, 6.125, -41.41] },
	{ id: "tow/press", mid: [-22.39, 9.705, -84.0] },
	{ id: "tow/pump", mid: [-21.96, 4.54, -44.0] },
	{ id: "tow/road", mid: [0.0, 0.16, -150.0] },
	{ id: "tow/rosas", mid: [104.0, 16.345, -34.965] },
	{ id: "tow/row east", mid: [148.63, 15.95, -150.0] },
	{ id: "tow/row north", mid: [0.0, 16.35, -288.63] },
	{ id: "tow/row south", mid: [0.0, 16.35, -11.37] },
	{ id: "tow/row west", mid: [-148.63, 16.35, -150.0] },
	{ id: "tow/scaffold", mid: [-2.24, 7.5, 0.0], at: [[-130, 0, -92, 0]] },
	{ id: "tow/scrap line", mid: [69.97, 1.66, -127.025] },
	{ id: "tow/walk", mid: [0.0, 0.16, -150.0] },
	{ id: "tow/winch", mid: [0.0, 1.705, 0.0], at: [[-14, 0, -109, -90]] },
	{ id: "tow/wires", mid: [-0.1, 29.14, -146.065] },
	{ id: "tow/workshop front", mid: [-8.535, 14.5, -124.2] },
	{ id: "tow/workshop room", mid: [-31.0, 6.995, -124.25] },
	{ id: "tow/workshop", mid: [-33.45, 8.595, -122.085] },
	{ id: "tow/wrecks 1", mid: [-119.0, 5.895, -83.0] },
	{ id: "tow/wrecks 2", mid: [-91.0, 6.185, -79.0] },
	{ id: "tow/wrecks 3", mid: [-64.105, 5.59, -80.98] },
	{ id: "tow/wrecks 4", mid: [-113.0, 5.845, -134.0] },
	{ id: "tow/wrecks 5", mid: [-71.055, 6.07, -134.05] },
	{ id: "tow/yard floor", mid: [-63.97, 0.75, -86.95] },
];

/** What the job moves itself: where its middle is from the point it turns or hangs about, and where it starts. */
export const TOW_MOVERS: ReadonlyArray<Standing<TowId>> = [
	{
		id: "tow/barrel",
		mid: [0.0, 0.0, 0.0],
		at: [
			[7.4, 1.5, -94.6, 10],
			[7.4, 1.5, -92, 80],
			[7.4, 1.5, -89.4, 200],
			[133, 1.5, -152.6, 0],
			[133, 1.5, -150, 40],
			[133, 1.5, -147.4, 90],
		],
	},
	{ id: "tow/boom", mid: [0.0, -2.01, -10.765], at: [[-89, 44, -107, -118]] },
	{ id: "tow/crane", mid: [0.0, 26.975, 1.015], at: [[-89, 14, -107, -118]] },
	{
		id: "tow/crate",
		mid: [0.0, 0.075, 0.0],
		at: [
			[-72.6, 1.1, -146.6, 0],
			[-70, 1.1, -146.6, 90],
			[-67.4, 1.1, -146.6, 180],
			[-72.6, 3.3, -146.6, 90],
			[-70, 3.3, -146.6, 0],
			[-67.4, 3.3, -146.6, 0],
		],
	},
	{
		id: "tow/depot door",
		mid: [0.0, 0.0, 0.0],
		at: [
			[-129.25, 19.5, -215, 0],
			[-10.75, 19.5, -215, 180],
		],
	},
	{ id: "tow/duchess asleep", mid: [0.06, 0.735, 0.03], at: [[-100, 0.16, -47.9, 25]] },
	{ id: "tow/duchess body", mid: [0.0, 0.05, 0.0] },
	{ id: "tow/duchess head", mid: [0.0, 0.005, -0.42] },
	{ id: "tow/duchess leg", mid: [0.0, 0.0, -0.055] },
	{ id: "tow/duchess tail", mid: [0.01, 0.05, 0.02] },
	{
		id: "tow/gate plank 1",
		mid: [0.0, -0.05, 0.0],
		at: [
			[-50.9, 6, -31, 0],
			[-31.1, 6, -31, 180],
		],
	},
	{
		id: "tow/gate plank 2",
		mid: [0.0, -0.05, 0.0],
		at: [
			[-48.7, 6, -31, 0],
			[-33.3, 6, -31, 180],
		],
	},
	{
		id: "tow/gate plank 3",
		mid: [0.0, -0.05, 0.0],
		at: [
			[-46.5, 6, -31, 0],
			[-35.5, 6, -31, 180],
		],
	},
	{
		id: "tow/gate plank 4",
		mid: [0.0, -0.05, 0.0],
		at: [
			[-44.3, 6, -31, 0],
			[-37.7, 6, -31, 180],
		],
	},
	{
		id: "tow/gate plank 5",
		mid: [0.0, -0.05, 0.0],
		at: [
			[-42.1, 6, -31, 0],
			[-39.9, 6, -31, 180],
		],
	},
	{
		id: "tow/lever",
		mid: [0.0, 1.18, 0.0],
		at: [
			[-81, 2.9, -110.5, 90],
			[-81, 2.9, -103.5, 90],
		],
	},
	{ id: "tow/magnet", mid: [0.0, -2.15, 0.0], at: [[-71.3, 36.6, -97.6, -118]] },
	{
		id: "tow/plank",
		mid: [0.0, 0.0, 0.0],
		at: [
			[-132.0, 8.3, -92.0, 0],
			[-132.85, 8.3, -91.7, 0],
			[-133.7, 8.3, -91.4, 0],
			[-72.0, 0.3, -271.0, 90],
			[-71.7, 0.82, -271.0, 90],
			[-71.4, 1.34, -271.0, 90],
		],
	},
	{ id: "tow/shutter", mid: [0.0, 0.0, 0.0], at: [[-11, 6, -120, 0]] },
	{ id: "tow/winch crank", mid: [0.0, 0.625, 0.63], at: [[-14.9, 2.6, -109, -90]] },
	{ id: "tow/wreck", mid: [0.03, 2.53, -0.005], at: [[-71.3, 26.6, -97.6, 35]] },
	{ id: "tow/truck", mid: [0.0, 4.471, 0.076] },
	{ id: "tow/truck boom", mid: [0.0, 3.381, -3.926] },
];

/** Chimneys and water towers of Ironvale Steel, seen over the roofs. */
export const TOW_FAR: ReadonlyArray<Standing<"steel/stack" | "steel/water tower">> = [
	{
		id: "steel/stack",
		mid: [0.0, 56.325, 0.315],
		at: [
			[-118, -4, -352, 20],
			[-92, -10, -372, 70],
		],
	},
	{
		id: "steel/water tower",
		mid: [0.0, 31.2, 0.0],
		at: [
			[-36, 0, -330, 0],
			[188, 0, -210, 30],
		],
	},
];

export const TOW_LAMPS: ReadonlyArray<PlaceLamp> = [
	// Gate sign.
	{ at: [-41, 22.4, -24.6], to: [-41, 12, -32], angle: 125, range: 40, color: [255, 207, 168], brightness: 1.06 },
	// Office window.
	{ at: [-73, 7.6, -27.2], to: [-73, 0, -22], angle: 130, range: 24, color: [255, 191, 150], brightness: 0.49 },
	// Office.
	{ at: [-71, 9.2, -41], range: 24, color: [255, 191, 150], brightness: 0.46 },
	// Loose boards.
	{ at: [-120.2, 10.5, -36], to: [-120.2, 0, -29], angle: 110, range: 26, color: [255, 207, 168], brightness: 0.51 },
	// Crane.
	{ at: [-87, 23.2, -100], to: [-78, 0, -86], angle: 120, range: 56, color: [255, 207, 168], brightness: 1.19 },
	// Workshop front.
	{ at: [-32, 15.5, -100], to: [-34, 0, -88], angle: 130, range: 46, color: [255, 207, 168], brightness: 0.82 },
	// Workshop.
	{ at: [-31, 11.5, -122], range: 42, color: [255, 191, 150], brightness: 0.68 },
	// Middle street, by the shutter.
	{ at: [-6.2, 23, -127], to: [-1, 0, -120], angle: 130, range: 44, color: [255, 207, 168], brightness: 1.06 },
	// Depot.
	{ at: [-70, 11.8, -215], range: 52, color: [255, 191, 150], brightness: 0.68 },
	// Corner south west.
	{ at: [-144.8, 13.9, -20], to: [-138, 0, -24], angle: 130, range: 44, color: [255, 207, 168], brightness: 1.06 },
	// Corner north west.
	{ at: [-144.8, 13.9, -280], to: [-138, 0, -276], angle: 130, range: 44, color: [255, 207, 168], brightness: 1.06 },
	// Corner north east.
	{ at: [144.8, 13.9, -280], to: [138, 0, -276], angle: 130, range: 44, color: [255, 207, 168], brightness: 1.06 },
	// Bank.
	{ at: [65.7, 12.9, -104], to: [70, 3, -114], angle: 130, range: 46, color: [255, 207, 168], brightness: 1.06 },
	// Rosa's.
	{ at: [112, 10.6, -36], to: [112, 0, -24], angle: 150, range: 52, color: [255, 191, 150], brightness: 1.4 },
];
