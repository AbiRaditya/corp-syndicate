/**
 * Everything around the districts, in world studs: the expressway over the
 * Strip, the rooftops in between, and what stands on the horizon. All of it is
 * out of reach, flat on the ground or overhead, so none of it can be taken for
 * cover.
 */

import { Paint, Piece, Side, Sketch, Span } from "shared/world/dressingLayout";
import { PLACEMENTS, STRIP, stripBlocks } from "shared/world/worldMap";

const s = new Sketch();
const FAR = 700;
/** Players must be able to walk and see under everything that crosses the Strip. */
export const DECK_CLEARANCE = 28;

// Ground beyond the walls, so nobody on a lookout post sees the world end.
s.put("Outskirts", "asphalt", [-1000, 1000], [-1000, 1000], [-3, -2.2]);

// ── Expressway ─────────────────────────────────────────────────────────────
s.put("Deck", "concrete", [-FAR, FAR], [-17, 17], [36, 38], { shadow: true });
for (const z of [-11, 0, 11]) s.put("DeckGirder", "concreteDark", [-FAR, FAR], [z - 1.5, z + 1.5], [33, 36]);
for (const z of [-17, 16]) s.put("DeckRail", "concrete", [-FAR, FAR], [z, z + 1], [38, 40]);
// The columns stand behind the walls, in the gaps between districts. The gaps
// on the two sides do not line up, so the crossbeams run at a slant.
for (const [north, south] of [
	[-385, -392],
	[-107.5, -142.5],
	[142.5, 107.5],
	[392, 385],
] as ReadonlyArray<Span>) {
	const reach = 44;
	const run = south - north;
	const length = math.sqrt(run * run + 4 * reach * reach);
	const middle = (north + south) / 2;
	const slant = math.deg(math.atan2(run, 2 * reach));
	s.put("Crossbeam", "concrete", [middle - 2.5, middle + 2.5], [-length / 2, length / 2], [DECK_CLEARANCE, 33], {
		turn: [0, slant, 0],
		shadow: true,
	});
	s.put("Column", "concrete", [north - 3, north + 3], [-reach - 3, -reach + 3], [-2, DECK_CLEARANCE]);
	s.put("Column", "concrete", [south - 3, south + 3], [reach - 3, reach + 3], [-2, DECK_CLEARANCE]);
}
for (let i = 0; i < 8; i++) {
	const x = -350 + i * 100;
	s.put("DeckLampPost", "iron", [x - 0.4, x + 0.4], [-17, -16.2], [40, 54]);
	s.put("DeckLamp", "neonAmber", [x - 1, x + 1], [-16.2, -11], [53.4, 54]);
	s.put("UnderLamp", "neonAmber", [x + 40, x + 52], [-6.4, -5.6], [35.4, 35.9], {
		light: i % 2 === 0 ? { range: 70, brightness: 4, toward: "down" } : undefined,
	});
	s.put("UnderLamp", "litCool", [x + 40, x + 52], [5.6, 6.4], [35.4, 35.9]);
}
// Evening traffic, nose to tail in one direction.
const TRAFFIC: ReadonlyArray<readonly [number, number, Paint]> = [
	[-330, 5, "car"],
	[-296, 5, "shade"],
	[-190, 7, "accent"],
	[-150, 5, "ivory"],
	[-60, 5, "car"],
	[-22, 9, "steel"],
	[60, 5, "shade"],
	[98, 5, "toolRed"],
	[190, 5, "ivory"],
	[232, 9, "accent"],
	[320, 5, "car"],
];
for (const [x, height, paint] of TRAFFIC) {
	const long = height > 6 ? 26 : 17;
	const top = 38 + height;
	s.put("Traffic", paint, [x, x + long], [7, 14], [38.8, height > 6 ? top : 41.6]);
	if (height <= 6) s.put("TrafficCabin", "glassDark", [x + 4, x + 12], [7.6, 13.4], [41.6, 43.4]);
	s.put("TrafficBrakes", "brake", [x - 0.2, x], [7.4, 13.6], [40.4, 41.2]);
}
const EXITS = ["FOUNDRY ROW", "IRONVALE CENTRAL", "HARBOR GATE"];
EXITS.forEach((text, index) => {
	const x = (index - 1) * 250;
	const letters = (side: Side) => ({ lettering: { text, side, color: "ivory" as Paint } });
	s.put("ExitSign", "signBlue", [x - 16, x + 16], [-18, -17.4], [33.5, 41], letters("N"));
	s.put("ExitSign", "signBlue", [x - 16, x + 16], [17.4, 18], [33.5, 41], letters("S"));
});

// ── The Strip itself: paint, water and drains, all flat ─────────────────────
for (const z of [-0.9, 0.5]) s.put("CentreLine", "roadYellow", [-398, 398], [z, z + 0.4], [0, 0.12]);
for (let i = 0; i < 13; i++) {
	const x = -390 + i * 62;
	for (const z of [-13, 13]) s.put("LaneDash", "roadPaint", [x, x + 14], [z - 0.25, z + 0.25], [0, 0.12]);
}
const mouths = PLACEMENTS.filter((placement) => !placement.turned).map((placement) => placement.originX);
for (const x of mouths) {
	for (let i = 0; i < 9; i++) {
		s.put("Crossing", "roadPaint", [x - 18 + i * 4, x - 16 + i * 4], [22, 32], [0, 0.12]);
		s.put("Crossing", "roadPaint", [x - 18 + i * 4, x - 16 + i * 4], [-32, -22], [0, 0.12]);
	}
}
const kerbs: ReadonlyArray<Span> = [
	[STRIP.x0, -270],
	[-230, -20],
	[20, 230],
	[270, STRIP.x1],
];
for (const span of kerbs) {
	s.put("StripKerb", "concrete", span, [-35.5, -34.5], [0, 0.35]);
	s.put("StripKerb", "concrete", span, [34.5, 35.5], [0, 0.35]);
}
for (const [x, z, width] of [
	[-300, 9, 14],
	[-292, 14, 9],
	[-210, -18, 12],
	[-130, 20, 11],
	[-60, -8, 15],
	[-50, -13, 9],
	[40, 16, 13],
	[118, -20, 10],
	[205, 7, 14],
	[214, 2, 9],
	[330, -12, 12],
] as ReadonlyArray<readonly [number, number, number]>) {
	s.post("StripPuddle", "puddle", x, z, width, [0, 0.14]);
}

// ── Walls at both ends and beside the districts ────────────────────────────
for (const [at, side] of [
	[STRIP.x0, "E"],
	[STRIP.x1, "W"],
] as ReadonlyArray<readonly [number, Side]>) {
	s.panel("Shutter", "steel", side, at, [-28, 28], [0, 13], 0.4);
	for (const y of [1, 5, 9]) s.panel("ShutterBand", "hazard", side, at, [-28, 28], [y, y + 1.2], 0.5);
	const lettering = { text: "ROAD CLOSED", side, color: "neonRed" as Paint };
	s.panel("ClosedSign", "black", side, at, [-13, 13], [14.5, 18.5], 0.6, { lettering });
}
const ADVERTS = [
	"IRONVALE TRANSIT",
	"NIGHT MARKET\nEVERY SATURDAY",
	"RIVET CITY RADIO 98.4",
	"TOOL & DIE HIRING",
	"KEEP IRONVALE MOVING",
	"PIER NINE NOODLES",
	"SPARE PARTS CHEAP",
	"LATE TRAMS UNTIL 2",
];
stripBlocks()
	.filter((block) => block.name === "StripGap")
	.forEach((block, index) => {
		const north = block.z1 <= 0;
		const face = north ? block.z1 : block.z0;
		const side: Side = north ? "S" : "N";
		const middle = (block.x0 + block.x1) / 2;
		const half = math.min((block.x1 - block.x0) / 2 - 1, 13);
		s.put("GapCap", "concrete", [block.x0, block.x1], [block.z0 - 0.3, block.z1 + 0.3], [14, 14.7]);
		const lettering = { text: ADVERTS[index % ADVERTS.size()], side, color: "ivory" as Paint };
		const paint: Paint = index % 2 === 0 ? "toolRed" : "tealDark";
		s.panel("Advert", paint, side, face, [middle - half, middle + half], [4, 11.5], 0.3, { lettering });
		s.panel("AdvertLight", "litWarm", side, face, [middle - half, middle + half], [12, 12.4], 0.8);
	});

// ── Rooftops between and behind the districts ──────────────────────────────
/** A building with a cap and rows of lit windows on the sides people can see. */
function building(
	paint: Paint,
	x: Span,
	z: Span,
	height: number,
	sides: ReadonlyArray<Side>,
	rows: number,
	seed: number,
): void {
	s.put("Rooftop", paint, x, z, [-2, height], { shadow: false });
	s.put("RooftopCap", "shade", [x[0] - 0.8, x[1] + 0.8], [z[0] - 0.8, z[1] + 0.8], [height, height + 1.6]);
	for (const side of sides) {
		const across = side === "N" || side === "S" ? x : z;
		const at = side === "N" ? z[0] : side === "S" ? z[1] : side === "W" ? x[0] : x[1];
		const width = across[1] - across[0];
		for (let row = 0; row < rows; row++) {
			// A cheap repeatable shuffle, so no two rows are lit alike.
			const pick = (seed * 7 + row * 5) % 11;
			const from = across[0] + width * (0.08 + pick * 0.04);
			const y = height - 5 - row * math.max(6, height / (rows + 2));
			const lit: Paint = pick % 4 === 0 ? "litCool" : "litDim";
			s.panel("LitRow", lit, side, at, [from, from + width * (0.2 + (pick % 5) * 0.06)], [y, y + 2.4], 0.3);
		}
	}
}
// Fill the gaps, behind the expressway columns.
const gaps: ReadonlyArray<readonly [Span, boolean]> = [
	[[-399, -352], false],
	[[-113.5, -101.5], false],
	[[136.5, 148.5], false],
	[[386.5, 399], false],
	[[-399, -386.5], true],
	[[-148.5, -136.5], true],
	[[101.5, 113.5], true],
	[[352, 399], true],
];
gaps.forEach(([x, turned], index) => {
	const near: Span = turned ? [52, 160] : [-160, -52];
	const far: Span = turned ? [164, 270] : [-270, -164];
	building("brickSoot", x, near, 20 + (index % 3) * 4, ["E", "W"], 1, index);
	building("brickWine", x, far, 26 + (index % 2) * 5, ["E", "W"], 1, index + 4);
});
for (const turned of [false, true]) {
	const depth = (from: number, to: number): Span => (turned ? [from, to] : [-to, -from]);
	const face: Side = turned ? "N" : "S";
	for (let i = 0; i < 9; i++) {
		// Leave a hole behind the middle district where the water tower stands.
		if (!turned && (i === 3 || i === 4)) continue;
		const x = -400 + i * 90;
		const paint: Paint = i % 3 === 0 ? "brickSoot" : i % 3 === 1 ? "concreteDark" : "brickWine";
		building(paint, [x, x + 74], depth(286, 330), 30 + ((i * 7) % 5) * 5, [face], 2, i + 3);
	}
	for (let i = 0; i < 8; i++) {
		const x = -330 + i * 92 + ((i * 5) % 4) * 6;
		const height = 95 + ((i * 11 + (turned ? 4 : 0)) % 7) * 17;
		const paint: Paint = i % 2 === 0 ? "tower" : "towerFar";
		building(paint, [x, x + 40 + (i % 3) * 8], depth(430 + (i % 2) * 50, 480 + (i % 2) * 50), height, [face], 4, i);
	}
}

// ── Water tower ────────────────────────────────────────────────────────────
const TOWER = { x: -92, z: -302 };
for (const dx of [-10, 10]) {
	for (const dz of [-10, 10]) {
		s.post("TowerLeg", "rust", TOWER.x + dx, TOWER.z + dz, 2, [-2, 56], { shadow: true });
	}
}
for (const y of [22, 40]) {
	s.put("TowerBrace", "rust", [TOWER.x - 10, TOWER.x + 10], [TOWER.z + 9.5, TOWER.z + 10.5], [y, y + 1]);
	s.put("TowerBrace", "rust", [TOWER.x - 14, TOWER.x + 14], [TOWER.z + 9.7, TOWER.z + 10.3], [y - 9, y - 8.4], {
		turn: [0, 0, 40],
	});
	s.put("TowerBrace", "rust", [TOWER.x - 14, TOWER.x + 14], [TOWER.z + 9.7, TOWER.z + 10.3], [y - 9, y - 8.4], {
		turn: [0, 0, -40],
	});
}
s.post("TowerPipe", "rust", TOWER.x, TOWER.z, 3, [-2, 56]);
s.post("TowerWalk", "iron", TOWER.x, TOWER.z, 34, [55, 56.2]);
s.post("TowerTank", "rust", TOWER.x, TOWER.z, 29, [56, 77], { shadow: true });
for (const y of [59, 74]) s.post("TowerHoop", "iron", TOWER.x, TOWER.z, 29.6, [y, y + 0.9]);
for (const [width, y] of [
	[30, 77],
	[22, 79.2],
	[14, 81.4],
	[6, 83.6],
] as ReadonlyArray<Span>) {
	s.post("TowerRoof", "iron", TOWER.x, TOWER.z, width, [y, y + 2.2]);
}
s.put("TowerName", "ivory", [TOWER.x - 9, TOWER.x + 9], [TOWER.z + 11.4, TOWER.z + 14.8], [63.5, 70.5], {
	lettering: { text: "IRONVALE", side: "S", color: "rust" },
});
s.ball("TowerBeacon", "neonRed", TOWER.x, 87, TOWER.z, 2.2);

// ── The old works to the west: twin stacks ─────────────────────────────────
for (const z of [-96, -56]) {
	s.post("Stack", "concreteDark", -540, z, 17, [-2, 150], { shadow: true });
	for (const y of [118, 134]) s.post("StackBand", "toolRed", -540, z, 17.5, [y, y + 7]);
	s.post("StackLip", "shade", -540, z, 19, [150, 153]);
	s.ball("StackBeacon", "neonRed", -540, 156, z, 3.4);
}
s.put("WorksHall", "brickSoot", [-520, -430], [-140, -20], [-2, 42]);
for (let i = 0; i < 5; i++) {
	const z = -140 + i * 24;
	s.put("WorksTooth", "shade", [-520, -430], [z, z + 24], [42, 56], { shape: "wedgeS" });
	s.panel("WorksLight", "litDim", "E", -430, [z + 4, z + 18], [28, 33], 0.3);
}

export const CITY_DRESSING: ReadonlyArray<Piece> = s.pieces;
