/**
 * What the Strip looks like, in world studs: the car meet, the buildings round
 * it, the expressway overhead and the landmarks beyond. None of it is solid.
 * stripLayout decides what stops people.
 */

import { Lettering, Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";
import {
	BAY_WIDTH,
	BAYS,
	CAR_SIZE,
	COLUMN_Z,
	DECK,
	DECK_CLEARANCE,
	DINER_X,
	GARAGE_X,
	GATE_X,
	NORTH_HOUSES,
	POOL_HALL,
	POOL_HALL_HEIGHT,
	SOUTH_HOUSE_X,
	TOWER,
} from "shared/world/stripLayout";

const s = new Sketch();
const FLAT: Span = [0, 0.16];

/** A cheap repeatable shuffle, so no two rows of windows are lit alike. */
function pick(seed: number, step: number, count: number): number {
	return (seed * 7 + step * 5) % count;
}

function sign(text: string, side: Side, color: Paint = "ivory"): { lettering: Lettering } {
	return { lettering: { text, side, color } };
}

// ── Ground ─────────────────────────────────────────────────────────────────
s.put("Outskirts", "asphalt", [-1000, 1000], [-1000, 1000], [-3, -2.2]);
for (const { car, nose } of BAYS) {
	const [z0, z1] = [car.z - 11, car.z + 11];
	for (const x of [car.x - BAY_WIDTH / 2, car.x + BAY_WIDTH / 2]) {
		s.put("BayLine", "roadPaint", [x - 0.2, x + 0.2], [z0, z1], FLAT);
	}
	const back = car.z - (nose * (CAR_SIZE.length + 3)) / 2;
	s.put("BayStop", "hazard", [car.x - 3, car.x + 3], [back - 0.3, back + 0.3], [0, 0.35]);
}
for (let i = 0; i < 9; i++) {
	const x = -92 + i * 26;
	s.put("LaneDash", "roadYellow", [x, x + 12], [62.7, 63.3], FLAT);
	if (i < 6) s.put("LaneDash", "roadYellow", [x, x + 12], [-76.3, -75.7], FLAT);
}
for (let i = 0; i < 5; i++) s.put("LaneDash", "roadYellow", [-113.3, -112.7], [-54 + i * 21, -44 + i * 21], FLAT);
for (let i = 0; i < 7; i++) {
	s.put("Crossing", "roadPaint", [-60 + i * 4, -58 + i * 4], [50, 76], FLAT);
	s.put("Crossing", "roadPaint", [76 + i * 4, 78 + i * 4], [50, 76], FLAT);
}
for (const [x, z, width] of [
	[-40, -12, 15],
	[-31, -6, 9],
	[12, -16, 13],
	[48, -8, 11],
	[-112, 20, 12],
	[-30, 66, 14],
	[34, 58, 10],
	[58, -76, 13],
	[84, 40, 9],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.post("Puddle", "puddle", x, z, width, [0, 0.18]);
}

// ── Pool hall: the brightest thing on the Strip ────────────────────────────
const hall = POOL_HALL;
s.put(
	"HallCap",
	"concrete",
	[hall.x0 - 0.6, hall.x1],
	[hall.z0 - 0.6, hall.z1 + 0.6],
	[POOL_HALL_HEIGHT, POOL_HALL_HEIGHT + 1.4],
	{ shadow: true },
);
s.panel("HallSign", "black", "W", hall.x0, [-34, 14], [14.6, 21.4], 0.5, sign("THE LONG GAME", "W", "neonRed"));
s.panel("HallNeon", "neonRed", "W", hall.x0, [-35, 15], [14, 14.4], 0.7, { light: { range: 46, brightness: 2.6 } });
s.panel("HallNeon", "neonRed", "W", hall.x0, [-35, 15], [21.6, 22], 0.7);
for (const z of [-50, -32, 2]) {
	s.window("W", hall.x0, [z, z + 12], [2.6, 11.4], "litWarm", true);
	s.panel("TableLamp", "neonTeal", "W", hall.x0, [z + 3.5, z + 8.5], [8.2, 9.2], 0.5);
}
s.panel("HallDoorFrame", "woodDark", "W", hall.x0, [-15.4, -4.6], [0, 11.6], 0.4);
for (const z of [-14.6, -9.8]) s.panel("HallDoor", "toolRed", "W", hall.x0, [z, z + 4.4], [0.2, 10.8], 0.6);
s.panel("HallDoorGlass", "litWarm", "W", hall.x0, [-13.6, -6.4], [5.6, 9.6], 0.7);
s.window("S", hall.z1, [98, 112], [4, 12], "litDim", true);
s.window("S", hall.z1, [122, 136], [4, 12], "litDim", true);

// ── South side: the car shop, Sal's diner and the gate to your own district ─
const SOUTH = 88;
s.panel("ShopDoor", "steel", "N", SOUTH, [-60, -36], [0, 14], 0.3);
for (const y of [3, 6.4, 9.8]) s.panel("ShopSlat", "iron", "N", SOUTH, [-60, -36], [y, y + 0.4], 0.5);
s.panel("ShopFrame", "hazard", "N", SOUTH, [-61.4, -60], [0, 14.6], 0.6);
s.panel("ShopFrame", "hazard", "N", SOUTH, [-36, -34.6], [0, 14.6], 0.6);
s.panel("ShopSign", "tealDark", "N", SOUTH, [-62, -34], [15.2, 19.2], 0.5, sign("ALL NIGHT AUTO", "N", "ivory"));
s.panel("ShopLight", "litWarm", "N", SOUTH, [-60, -36], [14.4, 14.9], 0.8, { light: { range: 34, brightness: 2 } });
s.put("ShopCap", "concrete", GARAGE_X, [87.4, 140], [20, 21]);

s.window("N", SOUTH, [-18, 2], [3, 10.6], "litWarm", true);
s.window("N", SOUTH, [16, 36], [3, 10.6], "litWarm", true);
s.panel("DinerDoor", "toolRed", "N", SOUTH, [5.5, 12.5], [0.2, 10], 0.5);
s.panel("DinerDoorGlass", "litWarm", "N", SOUTH, [6.8, 11.2], [4.4, 9], 0.6);
s.panel("DinerAwning", "toolRed", "N", SOUTH, [-20, 38], [11.2, 12.4], 0.9);
s.panel("DinerSign", "black", "N", SOUTH, [-10, 28], [12.8, 15.8], 0.6, {
	...sign("SAL'S DINER", "N", "neonTeal"),
	light: { range: 32, brightness: 1.8 },
});
s.put("DinerCap", "tealDark", DINER_X, [87.4, 140], [16, 17]);

const GATE = 104;
for (const y of [2, 6, 10, 14]) s.panel("GateBand", "hazard", "N", GATE, GATE_X, [y, y + 0.8], 0.3);
s.put("GateArch", "iron", GATE_X, [90, 92], [15, 21], { ...sign("YOUR DISTRICT", "N", "neonAmber"), shadow: true });
s.put("GateGlow", "neonAmber", [GATE_X[0] + 2, GATE_X[1] - 2], [92.2, 92.8], [14.4, 14.9], {
	light: { range: 34, brightness: 2.4, toward: "down" },
});

// ── Houses, with windows on the sides people can see ───────────────────────
const BRICKS: ReadonlyArray<Paint> = ["brickWine", "brickRed", "brickSoot", "brickTan"];
/** Facades are thin and lie on the solid walls behind them. */
function facade(x: Span, side: "N" | "S", at: number, height: number, seed: number, skip: Span = [0, 0]): void {
	s.panel("Facade", BRICKS[seed % BRICKS.size()], side, at, x, [0, height], 0.12);
	const deep: Span = side === "S" ? [at - 44, at + 0.8] : [at - 0.8, at + 52];
	s.put("HouseCap", "concrete", [x[0], x[1]], deep, [height, height + 1.2]);
	const columns = math.floor((x[1] - x[0]) / 11);
	const step = (x[1] - x[0]) / columns;
	for (let row = 0; row < math.floor((height - 4) / 10); row++) {
		for (let column = 0; column < columns; column++) {
			const from = x[0] + step * column + step / 2 - 2;
			if (row === 0 && from + 4 > skip[0] && from < skip[1]) continue;
			const chance = pick(seed + column * 3, row + 1, 5);
			const pane: Paint = chance === 0 ? "litCool" : chance < 3 ? "litDim" : "glassDark";
			s.window(side, at, [from, from + 4], [4 + row * 10, 9.6 + row * 10], pane);
		}
	}
}
NORTH_HOUSES.forEach(({ x, height }, index) => facade(x, "S", -96, height, index));
SOUTH_HOUSE_X.forEach((x, index) => facade(x, "N", SOUTH, 28, index + 2));

// Roads that end where Ironvale is being dug up.
for (const [z0, z1] of [[48, 78]] as ReadonlyArray<Span>) {
	s.panel("Closed", "steel", "W", 150, [z0, z1], [0, 11], 0.3);
	for (const y of [2, 6]) s.panel("ClosedBand", "hazard", "W", 150, [z0, z1], [y, y + 1.2], 0.5);
	s.panel("ClosedSign", "black", "W", 150, [z0 + 5, z1 - 5], [11.4, 13.8], 0.5, sign("ROAD CLOSED", "W", "neonRed"));
}
for (const z of [-76, 63]) {
	s.panel("Advert", z < 0 ? "tealDark" : "toolRed", "E", -136, [z - 12, z + 12], [3, 12], 0.3, {
		...sign(z < 0 ? "RIVET CITY RADIO 98.4" : "PIER NINE NOODLES", "E"),
	});
}

// ── Expressway ─────────────────────────────────────────────────────────────
const deck: Span = [DECK.x0, DECK.x1];
const length: Span = [DECK.z0, DECK.z1];
const middle = (DECK.x0 + DECK.x1) / 2;
s.put("Deck", "concrete", deck, length, [36, 38], { shadow: true });
for (const x of [-11, 0, 11]) {
	s.put("DeckGirder", "concreteDark", [middle + x - 1.5, middle + x + 1.5], length, [33, 36]);
}
for (const x of [DECK.x0, DECK.x1 - 1]) s.put("DeckRail", "concrete", [x, x + 1], length, [38, 40]);
for (const z of COLUMN_Z) {
	s.put("Crossbeam", "concrete", [DECK.x0 - 2, DECK.x1 + 2], [z - 2.5, z + 2.5], [DECK_CLEARANCE, 33]);
	for (const x of [-131, -101]) s.put("ColumnBand", "hazard", [x - 0.1, x + 6.1], [z - 3.1, z + 3.1], [2, 3.4]);
}
for (let i = 0; i < 6; i++) {
	const z = -150 + i * 60;
	s.put("DeckLampPost", "iron", [DECK.x1 - 1, DECK.x1 - 0.2], [z - 0.4, z + 0.4], [40, 54]);
	s.put("DeckLamp", "neonAmber", [DECK.x1 - 6, DECK.x1 - 0.8], [z - 1, z + 1], [53.4, 54]);
}
for (const z of [-60, 0, 60]) {
	s.put("UnderLamp", "neonAmber", [middle - 0.4, middle + 0.4], [z - 6, z + 6], [32.4, 33], {
		light: { range: 60, brightness: 3, toward: "down" },
	});
}
// Evening traffic, nose to tail in one direction.
const TRAFFIC: ReadonlyArray<readonly [number, number, Paint]> = [
	[-240, 5, "car"],
	[-190, 7, "accent"],
	[-120, 5, "ivory"],
	[-60, 5, "car"],
	[-18, 9, "steel"],
	[60, 5, "toolRed"],
	[104, 5, "shade"],
	[190, 5, "ivory"],
];
for (const [z, height, paint] of TRAFFIC) {
	const long = height > 6 ? 26 : 17;
	s.put("Traffic", paint, [middle + 6, middle + 13], [z, z + long], [38.8, height > 6 ? 38 + height : 41.6]);
	if (height <= 6) s.put("TrafficCabin", "glassDark", [middle + 6.6, middle + 12.4], [z + 4, z + 12], [41.6, 43.4]);
	s.put("TrafficBrakes", "brake", [middle + 6.4, middle + 12.6], [z - 0.2, z], [40.4, 41.2]);
}

// ── Water tower: the mark of the Strip ─────────────────────────────────────
for (const y of [24, 42]) {
	for (const z of [TOWER.z - 9, TOWER.z + 9]) {
		s.put("TowerBrace", "rust", [TOWER.x - 9, TOWER.x + 9], [z - 0.5, z + 0.5], [y, y + 1]);
		for (const lean of [40, -40]) {
			s.put("TowerBrace", "rust", [TOWER.x - 12, TOWER.x + 12], [z - 0.3, z + 0.3], [y - 9, y - 8.4], {
				turn: [0, 0, lean],
			});
		}
	}
}
s.post("TowerWalk", "iron", TOWER.x, TOWER.z, 32, [55, 56.2]);
s.post("TowerTank", "rust", TOWER.x, TOWER.z, 27, [56, 77], { shadow: true });
for (const y of [59, 74]) s.post("TowerHoop", "iron", TOWER.x, TOWER.z, 27.6, [y, y + 0.9]);
for (const [width, y] of [
	[28, 77],
	[21, 79.2],
	[13, 81.4],
	[6, 83.6],
] as ReadonlyArray<Span>) {
	s.post("TowerRoof", "iron", TOWER.x, TOWER.z, width, [y, y + 2.2]);
}
s.put("TowerName", "ivory", [TOWER.x - 14.4, TOWER.x - 11], [TOWER.z - 9, TOWER.z + 9], [63.5, 70.5], {
	...sign("IRONVALE", "W", "rust"),
});
s.ball("TowerBeacon", "neonRed", TOWER.x, 87, TOWER.z, 2.2);

// ── West: the factory with its twin stacks, then the freight yard ──────────
s.put("WorksHall", "brickSoot", [-300, -150], [-190, -30], [-2, 40]);
for (let i = 0; i < 5; i++) {
	const z = -190 + i * 32;
	s.put("WorksTooth", "shade", [-300, -150], [z, z + 32], [40, 55], { shape: "wedgeS" });
	s.panel("WorksWindow", "litDim", "E", -150, [z + 5, z + 27], [20, 33], 0.3);
}
for (const z of [-140, -88]) {
	s.post("Stack", "brickRed", -218, z, 18, [40, 150], { shadow: true });
	for (const y of [112, 132]) s.post("StackBand", "concrete", -218, z, 18.6, [y, y + 5]);
	s.post("StackLip", "shade", -218, z, 20, [150, 153]);
	s.ball("StackBeacon", "neonRed", -218, 156, z, 3.4);
}
for (let i = 0; i < 9; i++) {
	const z = 6 + i * 10;
	s.put("FencePost", "iron", [-137.4, -136.6], [z - 0.3, z + 0.3], [0, 14]);
}
for (const y of [1, 7, 13.4]) s.put("FenceRail", "iron", [-137.2, -136.8], [4, 88], [y, y + 0.4]);
for (let row = 0; row < 3; row++) {
	const x = -162 - row * 24;
	s.put("Rails", "rust", [x - 3.6, x + 3.6], [-20, 260], [-2.2, -1.9]);
	for (let i = 0; i < 4; i++) {
		const z = -6 + i * 46 + row * 9;
		const paint = (["rust", "brickWine", "toolRed", "tealDark"] as ReadonlyArray<Paint>)[(row + i) % 4];
		s.put("Boxcar", paint, [x - 5, x + 5], [z, z + 40], [0, 13]);
		s.put("BoxcarDoor", "shade", [x + 5, x + 5.2], [z + 14, z + 26], [1, 11.4]);
	}
}
for (const z of [52, 74]) {
	for (const x of [-228, -146]) s.put("CraneLeg", "roadYellow", [x, x + 4], [z, z + 4], [-2, 44]);
	s.put("CraneBeam", "roadYellow", [-232, -138], [z, z + 4], [44, 50]);
}
s.put("CraneCab", "roadYellow", [-184, -172], [50, 80], [50, 60], { shadow: true });
s.put("CraneHook", "iron", [-178.4, -177.6], [64.6, 65.4], [22, 50]);

// ── East: the spiral parking garage ────────────────────────────────────────
for (let floor = 0; floor < 5; floor++) {
	const y = 14 + floor * 12;
	s.put("DeckPark", "concrete", [196, 300], [-120, -10], [y, y + 2.4]);
	s.put("DeckParkWall", "concreteDark", [195.4, 196], [-120, -10], [y, y + 5]);
	s.put("DeckParkGlow", "litWarm", [195.8, 196.2], [-112, -20], [y - 2, y - 1.4]);
	s.post("Spiral", "concrete", 196, -14, 46, [y - 6, y - 3]);
	s.post("SpiralRail", "concreteDark", 196, -14, 47, [y - 3, y - 1.6]);
}
for (const z of [-116, -84, -52]) s.put("ParkColumn", "concreteDark", [198, 204], [z, z + 6], [-2, 62]);
s.post("SpiralCore", "concreteDark", 196, -14, 14, [-2, 70]);
s.put("ParkSign", "signBlue", [194.6, 195.4], [-92, -62], [66, 76], sign("PARK", "W"));

// ── Downtown on the horizon, and rooftops to hide the edges ────────────────
function block(paint: Paint, x: Span, z: Span, height: number, sides: ReadonlyArray<Side>, rows: number, seed: number) {
	s.put("Rooftop", paint, x, z, [-2, height]);
	for (const side of sides) {
		const across = side === "N" || side === "S" ? x : z;
		const at = side === "N" ? z[0] : side === "S" ? z[1] : side === "W" ? x[0] : x[1];
		const width = across[1] - across[0];
		for (let row = 0; row < rows; row++) {
			const chance = pick(seed, row, 11);
			const from = across[0] + width * (0.08 + chance * 0.04);
			const y = height - 5 - row * math.max(6, height / (rows + 2));
			const lit: Paint = chance % 4 === 0 ? "litCool" : "litDim";
			s.panel("LitRow", lit, side, at, [from, from + width * (0.2 + (chance % 5) * 0.06)], [y, y + 2.4], 0.3);
		}
	}
}
for (let i = 0; i < 7; i++) {
	const x = -330 + i * 100;
	block(i % 2 === 0 ? "brickSoot" : "brickWine", [x, x + 80], [-250, -190], 32 + pick(i, 1, 4) * 8, ["S"], 2, i);
	block(i % 2 === 0 ? "brickWine" : "brickSoot", [x, x + 80], [170, 230], 34 + pick(i, 2, 4) * 7, ["N"], 2, i + 3);
}
for (let i = 0; i < 9; i++) {
	const x = -340 + i * 84 + pick(i, 1, 4) * 6;
	const tallest = i === 4;
	const height = tallest ? 240 : 100 + pick(i, 3, 7) * 17;
	block(i % 2 === 0 ? "tower" : "towerFar", [x, x + 46], [-470, -420], height, ["S"], 4, i);
	if (tallest) s.put("Spire", "towerFar", [x + 20, x + 26], [-448, -442], [height, height + 46]);
}
for (let i = 0; i < 4; i++) {
	block("brickSoot", [330, 380], [-160 + i * 90, -90 + i * 90], 48 + pick(i, 2, 4) * 9, ["W"], 2, i + 5);
}

export const CITY_DRESSING: ReadonlyArray<Piece> = s.pieces;
