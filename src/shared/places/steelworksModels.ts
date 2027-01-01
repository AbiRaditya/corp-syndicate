/** Written by the workshop, together with the models. Do not change it by hand. */

import { PlaceLamp, Standing } from "shared/places/models";

export const STEEL_IDS = [
	"steel/bench",
	"steel/boiler front",
	"steel/boiler room",
	"steel/breaker box",
	"steel/breaker handle",
	"steel/bus stop",
	"steel/cabin",
	"steel/canteen room",
	"steel/canteen",
	"steel/city",
	"steel/coal bunker",
	"steel/coal carts",
	"steel/coal heap",
	"steel/columns",
	"steel/crane hook",
	"steel/crane trolley",
	"steel/crane",
	"steel/dock cases",
	"steel/dock floor",
	"steel/dock gate",
	"steel/dock walls",
	"steel/furnace",
	"steel/gallery",
	"steel/gate leaf",
	"steel/gate",
	"steel/gatehouse",
	"steel/hall east",
	"steel/hall floor",
	"steel/hall front",
	"steel/hall lamps",
	"steel/hall roof",
	"steel/hall walls",
	"steel/hall west",
	"steel/hook trolley",
	"steel/houses",
	"steel/ingots",
	"steel/ladle car",
	"steel/ladle pot",
	"steel/ladle",
	"steel/lever stand",
	"steel/lever",
	"steel/lunch tin",
	"steel/moulds",
	"steel/office",
	"steel/pay case",
	"steel/pot",
	"steel/press ram",
	"steel/press",
	"steel/rail",
	"steel/road",
	"steel/roller",
	"steel/rolling mill",
	"steel/siren",
	"steel/stack",
	"steel/street ends",
	"steel/street wall",
	"steel/switch tongue",
	"steel/table",
	"steel/trusses",
	"steel/valve wheel",
	"steel/walk",
	"steel/water tower",
	"steel/works far",
	"steel/yard floor",
	"steel/yard walls",
] as const;
export type SteelId = (typeof STEEL_IDS)[number];

export const STEEL_MODELS: ReadonlyArray<Standing<SteelId>> = [
	{ id: "steel/bench", mid: [0.0, 1.6, -0.11], at: [[-95, 0, -3.6, 180]] },
	{ id: "steel/boiler front", mid: [-100.05, 24.5, -165.23] },
	{ id: "steel/boiler room", mid: [-98.75, 13.56, -168.0] },
	{
		id: "steel/breaker box",
		mid: [0.0, 0.4, 0.485],
		at: [
			[-36.5, 7, -79.85, 180],
			[-88, 7, -139.85, 180],
		],
	},
	{
		id: "steel/breaker handle",
		mid: [0.0, 0.575, 0.1],
		at: [
			[-37.1, 6.9, -80.8, 180],
			[-88.6, 6.9, -140.8, 180],
		],
	},
	{ id: "steel/bus stop", mid: [-80.715, 7.3, -6.0] },
	{ id: "steel/cabin", mid: [-53.0, 18.685, -138.0] },
	{ id: "steel/canteen room", mid: [-68.0, 6.5, -63.2] },
	{ id: "steel/canteen", mid: [-64.95, 9.9, -61.1] },
	{ id: "steel/city", mid: [21.5, 35.0, -139.0] },
	{ id: "steel/coal bunker", mid: [-120.545, 11.85, -86.175] },
	{ id: "steel/coal carts", mid: [-100.0, 2.95, -66.0] },
	{ id: "steel/coal heap", mid: [-111.815, 8.645, -39.605] },
	{ id: "steel/columns", mid: [-11.5, 21.0, -120.5] },
	{ id: "steel/crane", mid: [89.82, 13.56, -110.25] },
	{ id: "steel/dock cases", mid: [81.805, 4.14, -120.995] },
	{ id: "steel/dock floor", mid: [90.0, 0.095, -102.0] },
	{ id: "steel/dock gate", mid: [90.325, 10.3, -30.99] },
	{ id: "steel/dock walls", mid: [91.2, 11.85, -115.325] },
	{ id: "steel/furnace", mid: [-5.0, 21.25, -183.475] },
	{ id: "steel/gallery", mid: [-23.0, 9.41, -132.225] },
	{
		id: "steel/gate leaf",
		mid: [5.15, 6.75, 0.0],
		at: [
			[-34.5, 0, -34.75, 98],
			[-11.5, 0, -34.75, 86],
		],
	},
	{ id: "steel/gate", mid: [-23.0, 12.35, -30.93] },
	{ id: "steel/gatehouse", mid: [1.29, 9.7, -37.75] },
	{ id: "steel/hall east", mid: [53.46, 22.0, -138.1] },
	{ id: "steel/hall floor", mid: [-10.535, 0.075, -137.915] },
	{ id: "steel/hall front", mid: [-10.0, 28.6, -76.27] },
	{ id: "steel/hall lamps", mid: [-6.0, 30.25, -127.0] },
	{ id: "steel/hall roof", mid: [-9.825, 49.1, -137.915] },
	{ id: "steel/hall walls", mid: [-10.0, 21.0, -138.0] },
	{ id: "steel/hall west", mid: [-10.745, 22.0, -138.225] },
	{ id: "steel/hook trolley", mid: [0.0, -1.83, 0.0], at: [[30, 30, -110, 0]] },
	{ id: "steel/houses", mid: [6.125, 16.45, 0.995] },
	{ id: "steel/ingots", mid: [26.0, 2.5, -56.0] },
	{ id: "steel/ladle car", mid: [50.0, 4.215, -65.98] },
	{ id: "steel/ladle pot", mid: [0.0, -0.1, 0.315], at: [[8.5, 19.6, -167.5, 0]] },
	{ id: "steel/ladle", mid: [0.0, -5.55, 0.0], at: [[8.5, 30, -167.5, 0]] },
	{ id: "steel/lever stand", mid: [0.0, 1.675, 0.17], at: [[-47.6, 16.34, -138, -90]] },
	{
		id: "steel/lunch tin",
		mid: [0.0, 0.795, 0.025],
		at: [
			[-47.2, 5.75, -118.8, 20],
			[-57.7, 18.4, -131.4, 90],
		],
	},
	{ id: "steel/moulds", mid: [-35.0, 2.875, -137.0] },
	{ id: "steel/office", mid: [36.57, 21.98, -90.71] },
	{
		id: "steel/pot",
		mid: [0.0, 1.395, 0.0],
		at: [
			[-81.5, 4.2, -63, 0],
			[-81.5, 4.2, -59.6, 40],
		],
	},
	{ id: "steel/press ram", mid: [0.0, 3.425, 0.0], at: [[19, 7.6, -129.3, 0]] },
	{ id: "steel/press", mid: [23.0, 11.3, -130.94] },
	{ id: "steel/rail", mid: [-10.0, 25.685, -89.3] },
	{ id: "steel/road", mid: [0.0, 0.17, -18.405] },
	{
		id: "steel/roller",
		mid: [0.0, 0.0, 0.0],
		at: [
			[26, 7.25, -151.9, 0],
			[26, 2.95, -151.9, 0],
		],
	},
	{ id: "steel/rolling mill", mid: [25.95, 6.675, -156.0] },
	{
		id: "steel/siren",
		mid: [0.0, 0.325, 0.96],
		at: [
			[-43, 24, -77.6, 0],
			[52.4, 24.4, -107.4, 90],
		],
	},
	{
		id: "steel/stack",
		mid: [0.0, 56.325, 0.315],
		at: [
			[171, -4, -136, 20],
			[195, -12, -122, 70],
		],
	},
	{ id: "steel/street ends", mid: [0.0, 17.945, -18.0] },
	{ id: "steel/street wall", mid: [1.995, 17.0, -30.79] },
	{ id: "steel/switch tongue", mid: [-2.65, 1.125, 0.0], at: [[-12, 30, -110, 0]] },
	{
		id: "steel/table",
		mid: [0.0, 2.16, 0.0],
		at: [
			[-63.5, 0, -73.2, 0],
			[-53.6, 0, -73.2, 180],
			[-67, 0, -52.6, 180],
			[-56.4, 0, -52.6, 0],
		],
	},
	{ id: "steel/trusses", mid: [-10.0, 35.775, -138.0] },
	{
		id: "steel/valve wheel",
		mid: [0.0, 0.0, 0.05],
		at: [
			[54.9, 4.4, -146, 90],
			[54.9, 4.4, -104, 90],
			[65.5, 4.4, -62, -90],
		],
	},
	{ id: "steel/walk", mid: [0.0, 0.185, -18.1] },
	{
		id: "steel/water tower",
		mid: [0.0, 31.2, 0.0],
		at: [
			[148, 0, -36, 0],
			[112, 0, -212, 30],
		],
	},
	{ id: "steel/works far", mid: [-8.0, 39.0, -173.0] },
	{ id: "steel/yard floor", mid: [-29.5, 0.1, -86.5] },
	{ id: "steel/yard walls", mid: [0.0, 11.85, -86.1] },
];

export const STEEL_LAMPS: ReadonlyArray<PlaceLamp> = [
	// Gate sign.
	{ at: [-23, 20.5, -23.5], to: [-23, 8, -34], angle: 125, range: 44, color: [255, 184, 107], brightness: 1.74 },
	// Gatehouse window.
	{ at: [4, 8.2, -28.6], range: 22, color: [255, 184, 107], brightness: 0.83 },
	// Hall door.
	{ at: [-22, 25, -72], to: [-22, 0, -66], angle: 110, range: 44, color: [255, 184, 107], brightness: 1.34 },
	// Furnace mouth.
	{ at: [-5, 7.5, -164], range: 60, color: [255, 128, 46], brightness: 2.4 },
	// Hall middle.
	{ at: [-12, 22.5, -112], range: 60, color: [255, 184, 107], brightness: 2.17 },
	// Hall west, stairs.
	{ at: [-46, 23, -104], range: 46, color: [255, 184, 107], brightness: 1.6 },
	// Hall east, machines.
	{ at: [31, 23, -134], range: 48, color: [255, 184, 107], brightness: 1.74 },
	// Switch cabin.
	{ at: [-55, 24, -138], range: 20, color: [255, 184, 107], brightness: 0.73 },
	// Pay office.
	{ at: [35, 24.4, -90], range: 24, color: [255, 204, 133], brightness: 0.81 },
	// Dock door.
	{ at: [57.5, 18.5, -120], to: [66, 0, -120], angle: 125, range: 48, color: [255, 184, 107], brightness: 1.81 },
	// Crane lamp.
	{ at: [98, 21, -96], to: [92, 0, -100], angle: 130, range: 56, color: [255, 184, 107], brightness: 1.89 },
	// Canteen.
	{ at: [-64, 9.8, -61], range: 32, color: [255, 184, 107], brightness: 1.11 },
	// Boiler grates.
	{ at: [-108, 6.5, -162], range: 40, color: [255, 128, 46], brightness: 1.06 },
	// Boiler house sign.
	{ at: [-109, 19.5, -133], to: [-110, 0, -118], angle: 125, range: 48, color: [255, 184, 107], brightness: 1.67 },
];
