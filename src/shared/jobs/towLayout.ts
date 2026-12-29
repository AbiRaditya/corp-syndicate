/**
 * The tow yard, as plain data in studs. You start by the office in the south
 * (z near 0) and look down the yard to the main gate. A road runs all the way
 * round behind the fence, and Rosa waits on it, past the gate.
 */

import { Block, Look, Rect, Spot } from "shared/world/districtLayout";
import { Paint, Piece, Sketch, Span } from "shared/world/dressingLayout";

export const YARD_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };
/** Inside the fence. */
export const YARD: Rect = { x0: -60, x1: 60, z0: -130, z1: -6 };
const FENCE: Span = [0, 9];
const EDGE: Span = [0, 16];

const blocks = new Array<Block>();
function solid(name: string, look: Look, x: Span, z: Span, y: Span): Block {
	return { name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] };
}
function add(name: string, look: Look, x: Span, z: Span, y: Span): void {
	blocks.push(solid(name, look, x, z, y));
}

add("Road", "asphalt", [-90, 90], [-220, 0], [-2, 0]);
for (const x of [-90, 88]) add("EdgeWall", "brick", [x, x + 2], [-220, 0], EDGE);
for (const z of [-220, -2]) add("EdgeWall", "brick", [-88, 88], [z, z + 2], EDGE);

// ── The fence and its four ways out ────────────────────────────────────────
export const GATE: Rect = { x0: -11, x1: 11, z0: -132, z1: -130 };
export const BANK_GAP: Rect = { x0: -52, x1: -30, z0: -132, z1: -130 };
export const SHUTTER: Rect = { x0: 60, x1: 62, z0: -101, z1: -81 };
export const SIDE_GATE: Rect = { x0: -62, x1: -60, z0: -64, z1: -44 };
export const SHUTTER_TOP = 12;
add("Fence", "metal", [-62, BANK_GAP.x0], [GATE.z0, GATE.z1], FENCE);
add("Fence", "metal", [BANK_GAP.x1, GATE.x0], [GATE.z0, GATE.z1], FENCE);
add("Fence", "metal", [GATE.x1, 62], [GATE.z0, GATE.z1], FENCE);
add("Fence", "metal", [-62, -60], [GATE.z1, SIDE_GATE.z0], FENCE);
add("Fence", "metal", [-62, -60], [SIDE_GATE.z1, -2], FENCE);
add("Fence", "metal", [60, 62], [GATE.z1, SHUTTER.z0], FENCE);
add("Fence", "metal", [60, 62], [SHUTTER.z1, -2], FENCE);

// ── What stands about in the yard ──────────────────────────────────────────
add("Office", "concrete", [-24, 24], [-14, -2], [0, 12]);
add("Crusher", "metal", [-13, 13], [-88, -66], [0, 10]);
add("ScrapStack", "metal", [-58, -34], [-34, -16], [0, 9]);
add("ScrapStack", "metal", [34, 58], [-40, -16], [0, 9]);
add("ScrapStack", "metal", [32, 52], [-76, -58], [0, 9]);
add("ScrapStack", "metal", [30, 58], [-128, -112], [0, 9]);
add("Shop", "brick", [-60, 60], [-218, -206], EDGE);

export const YARD_BLOCKS: ReadonlyArray<Block> = blocks;
/** What is only there on some nights. */
export const EXTRA = {
	gate: solid("GateShut", "metal", [GATE.x0, GATE.x1], [GATE.z0, GATE.z1], [0, 8]),
	bankShut: solid("Fence", "metal", [BANK_GAP.x0, BANK_GAP.x1], [GATE.z0, GATE.z1], FENCE),
	sideShut: solid("Fence", "metal", [SIDE_GATE.x0, SIDE_GATE.x1], [SIDE_GATE.z0, SIDE_GATE.z1], FENCE),
	shutterShut: solid("Fence", "metal", [SHUTTER.x0, SHUTTER.x1], [SHUTTER.z0, SHUTTER.z1], FENCE),
	/** A line of flat old cars at the end of the bank. Low enough to roll over. */
	scrapLine: solid("ScrapLine", "metal", [BANK_GAP.x0, BANK_GAP.x1], [-119, -109], [0, 4]),
	/** All the way to the fence, so nobody drives round the bank instead of over it. */
	bankSide: [
		solid("BankSide", "concrete", [BANK_GAP.x0 - 1, BANK_GAP.x0], [-130, -92], [0, 5]),
		solid("BankSide", "concrete", [BANK_GAP.x1, BANK_GAP.x1 + 1], [-130, -92], [0, 5]),
	],
	/** Fences the tires in, so they are the only thing between the yard and the gate. */
	funnel: [
		solid("Fence", "metal", [-30, -13], [-111, -109], FENCE),
		solid("Fence", "metal", [13, 30], [-111, -109], FENCE),
		solid("Fence", "metal", [-32, -30], [-130, -109], FENCE),
	],
	tires: solid("Tires", "metal", [-13, 13], [-113, -107], [0, 7]),
};

/** The dirt bank: where it starts, where it ends, and how high. */
export const BANK = { x: [BANK_GAP.x0, BANK_GAP.x1] as Span, from: -84, lip: -109, height: 7 };
/** It gets steeper on the way up, so a quick car flies on along the last of it, over the scrap and through the fence. */
export const BANK_SLOPES: ReadonlyArray<{ readonly run: number; readonly rise: number }> = [
	{ run: 9, rise: 1.1 },
	{ run: 8.5, rise: 2.3 },
	{ run: 7.5, rise: 3.6 },
];

export const START: Spot = { x: 0, z: -24 };
export const CAR_AT: Spot = { x: 0, z: -34 };
export const AHEAD: Spot = { x: 0, z: -1 };
export const ROSA: Spot = { x: 5, z: -186 };
/** Where the car stops beside her. */
export const MEET: Spot = { x: 0, z: -178 };
export const GIVE_UP: Spot = { x: -20, z: -20 };
export const WINCH: Spot = { x: 55, z: -76 };
export const WINCH_REACH = 8;
export const SHUTTER_SPOT: Spot = { x: 54, z: -91 };
/** The long way: through the left fence and round the outside to Rosa. */
export const SERVICE_ROAD: Spot = { x: -61, z: -54 };

/** Past the fence, wherever that was. */
export function isOut({ x, z }: Spot): boolean {
	return z < GATE.z0 - 3 || x < -66 || x > 66;
}

export function inRect(rect: Rect, { x, z }: Spot, by = 0): boolean {
	return x > rect.x0 - by && x < rect.x1 + by && z > rect.z0 - by && z < rect.z1 + by;
}

// ── Scenery ────────────────────────────────────────────────────────────────
const s = new Sketch();
const SHELLS: ReadonlyArray<Paint> = ["rust", "teal", "toolRed", "steel", "signBlue", "canvas", "trim"];
/** Old cars piled two high, each a little askew. */
function pile(rect: Rect, seed: number): void {
	let i = seed;
	for (let level = 0; level < 3; level++) {
		for (let z = rect.z0; z < rect.z1 - 3; z += 6) {
			i += 1;
			const inset = 1 + ((i * 5) % 3);
			const y = level * 3;
			s.put(
				"Shell",
				SHELLS[(i * 3) % SHELLS.size()],
				[rect.x0 + inset, rect.x1 - 2],
				[z + 0.3, z + 5.4],
				[y, y + 1.8],
			);
			s.put("ShellRoof", "glassDark", [rect.x0 + inset + 5, rect.x1 - 7], [z + 0.7, z + 5], [y + 1.8, y + 3]);
		}
	}
}
for (const block of blocks) if (block.name === "ScrapStack") pile(block, math.floor(block.x0 + 90));
for (let z = -126; z < -4; z += 12) {
	for (const x of [-60, 60]) s.put("FencePost", "iron", [x - 0.4, x + 0.4], [z, z + 0.8], [0, 10]);
}
for (const x of [-18, 18]) s.panel("OfficeWindow", "litWarm", "N", -14, [x - 4, x + 4], [4, 9], 0.3);
s.put("OfficeSign", "signBlue", [-11, 11], [-14.6, -14], [8.6, 11.6], {
	lettering: { text: "HALE & SONS TOWING", side: "N" },
});
s.put("CrusherJaw", "hazard", [-14, 14], [-89, -87], [7, 10]);
s.put("CrusherArm", "iron", [-2, 2], [-80, -74], [10, 26], { shadow: true });
s.put("CrusherBoom", "hazard", [-2, 2], [-104, -72], [25, 27], { shadow: true });
s.put("CrusherCable", "iron", [-0.2, 0.2], [-102, -101.6], [14, 25]);
s.put("CrusherMagnet", "iron", [-3, 3], [-105, -99], [12, 14]);
for (let i = 0; i < 10; i++) {
	s.put(
		"Track",
		"concreteDark",
		[-0.4 + (i % 2) * 4 - 2, 0.6 + (i % 2) * 4 - 2],
		[-62 - i * 1.4, -61 - i * 1.4],
		[0, 0.1],
	);
}
for (let x = -80; x <= 80; x += 16) s.put("RoadDash", "roadYellow", [x, x + 7], [-171.4, -170.8], [0, 0.14]);
for (const x of [-75.3, 74.7]) {
	for (let z = -150; z < -10; z += 18) s.put("RoadDash", "roadYellow", [x, x + 0.6], [z, z + 7], [0, 0.14]);
}
for (const [x, z] of [
	[-70, -140],
	[24, -140],
	[70, -140],
	[-28, -44],
	[28, -98],
] as ReadonlyArray<Span>) {
	s.post("LampPost", "iron", x, z, 0.6, [0, 15]);
	s.put("LampHead", "litWarm", [x - 1.4, x + 1.4], [z - 0.7, z + 0.7], [14.6, 15.2], {
		light: { range: 46, brightness: 1.7, toward: "down" },
	});
}
for (let i = 0; i < 6; i++) {
	const x = -50 + i * 20;
	s.panel("ShopWindow", i % 2 === 0 ? "litWarm" : "glassDark", "S", -206, [x - 6, x + 6], [3, 9], 0.3);
	s.panel("ShopAwning", i % 2 === 0 ? "toolRed" : "teal", "S", -206, [x - 7, x + 7], [9.4, 10.4], 3);
}
/** Where to stop beside Rosa. */
s.put("StopBox", "neonAmber", [MEET.x - 6, MEET.x + 6], [MEET.z - 8.4, MEET.z - 8], [0, 0.16]);
s.put("StopBox", "neonAmber", [MEET.x - 6, MEET.x + 6], [MEET.z + 8, MEET.z + 8.4], [0, 0.16]);
export const YARD_TRIM: ReadonlyArray<Piece> = s.pieces;

const bank = new Sketch();
for (let i = 0; i < 4; i++) {
	const x = BANK_GAP.x0 + 0.6 + i * 5.4;
	const paint = SHELLS[(i * 2 + 1) % SHELLS.size()];
	bank.put("Flat", paint, [x, x + 4.8], [-118.6, -109.4], [0.6, 2.6]);
	bank.put("FlatRoof", "rust", [x + 0.4, x + 4.4], [-116.6, -111.6], [2.6, 4]);
}
for (const x of [BANK_GAP.x0, BANK_GAP.x1]) {
	bank.put("BankFlag", "neonAmber", [x - 0.3, x + 0.3], [-109.6, -109], [5, 10]);
	bank.put("GapPost", "hazard", [x - 0.6, x + 0.6], [-131.8, -130.2], [0, 12]);
}
export const BANK_TRIM: ReadonlyArray<Piece> = bank.pieces;

const tires = new Sketch();
for (let row = 0; row < 4; row++) {
	for (let i = 0; i < 6; i++) {
		const x = -10.8 + i * 4.3;
		tires.post("Tire", row % 2 === 0 ? "rubber" : "black", x + (row % 2) * 0.5, -110, 4, [
			row * 1.7,
			row * 1.7 + 1.6,
		]);
	}
}
export const TIRE_TRIM: ReadonlyArray<Piece> = tires.pieces;

export const YARD_PAINTS: Partial<Record<string, Paint>> = {
	Road: "asphalt",
	EdgeWall: "brickSoot",
	Fence: "steel",
	Office: "plaster",
	Crusher: "iron",
	Shop: "brickRed",
	BankSide: "woodDark",
	GateShut: "hazard",
};
export const YARD_UNSEEN: ReadonlyArray<string> = ["ScrapStack", "ScrapLine", "Tires"];
