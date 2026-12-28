/** What the old goods station looks like. None of it is solid: railLayout decides what stops people. */

import {
	APPROACH,
	BRANCH,
	CABIN,
	CABIN_FLOOR,
	CLERK_LINE,
	DOCK_X,
	EXPRESS_LINE,
	FAST,
	FIRST_SWITCH,
	FREIGHT_LINE,
	GRADE,
	LAST_SWITCH,
	LINE_ONE_Z,
	LINE_TWO_Z,
	PATROL,
	PLATFORM,
	PLATFORM_TOP,
	ROUND,
	RUN,
	SIGNAL_LEVERS,
	STATION,
	TO_ONE,
	TO_TWO,
	TRESTLES,
	WAGON_FROM,
	WAGON_TO,
} from "shared/jobs/railLayout";
import { Way } from "shared/jobs/route";
import { TRAIN_IDS, TrainId } from "shared/jobs/signalRules";
import { Board, YardPaint } from "shared/jobs/yardPaints";
import { Piece, Side, Sketch, Span } from "shared/world/dressingLayout";

const SOUTH = new Vector3(0, 0, 1);
const NORTH = new Vector3(0, 0, -1);
/** Top of the rails above the way itself. */
export const RAIL_TOP = 0.7;
const GAUGE = 2.2;

export const RAIL_PAINTS: ReadonlyMap<string, YardPaint> = new Map<string, YardPaint>([
	["Gravel", "path"],
	["WestWall", "brickSoot"],
	["EastWall", "brickSoot"],
	["SouthWall", "brickSoot"],
	["NorthWall", "brickSoot"],
	["GoodsShed", "brickWine"],
	["CoalStage", "brickWine"],
	["WaterTower", "brickWine"],
	["WaitingRoom", "brickWine"],
	["PatrolHut", "tealDark"],
	["Cabin", "brickWine"],
	["CabinStep", "steel"],
	["Trestle", "rust"],
	["Bank", "stone"],
	["Platform", "concrete"],
	["LitPlatform", "concrete"],
]);

// ── Track ──────────────────────────────────────────────────────────────────
/** Fewer, longer pieces than a train follows. Nobody can tell from above. */
function chords(way: Way, longest: number): Way {
	const out = [way[0]];
	const last = way.size() - 1;
	for (let i = 1; i <= last; i++) {
		const from = out[out.size() - 1];
		const [here, ahead] = [way[i], way[i + 1]];
		if (ahead === undefined) {
			out.push(here);
			continue;
		}
		const turned = here.sub(from).Unit.Dot(ahead.sub(here).Unit);
		// Skip every other point of a bend, and none where the slope changes.
		if (here.sub(from).Magnitude < longest && turned > 0.8 && turned < 0.9999) continue;
		out.push(here);
	}
	return out;
}

/** A bed, two rails and a few sleepers. Level pieces turn, straight ones may slope. */
function lay(sketch: Sketch, way: Way, bed: YardPaint, tieGap: number, deck = false, longest = 6): void {
	const points = chords(way, longest);
	let sinceTie = tieGap / 2;
	for (let i = 1; i < points.size(); i++) {
		const [from, to] = [points[i - 1], points[i]];
		const leg = to.sub(from);
		const middle = from.add(to).div(2);
		const yaw = math.deg(math.atan2(leg.X, leg.Z));
		const flat = math.sqrt(leg.X * leg.X + leg.Z * leg.Z);
		const pitch = math.deg(math.atan2(leg.Y, flat));
		const bar = (name: string, paint: YardPaint, aside: number, wide: number, y: Span, extra: number) => {
			const across = leg.Unit.Cross(new Vector3(0, 1, 0)).Unit.mul(aside);
			const [x, z, up] = [middle.X + across.X, middle.Z + across.Z, middle.Y];
			const half = (leg.Magnitude + extra) / 2;
			const alongX = math.abs(leg.X) > math.abs(leg.Z) && math.abs(leg.Z) < 0.01;
			// A slope along x tilts about z, and one along z about x, whichever way it runs.
			if (alongX) {
				sketch.put(name, paint, [x - half, x + half], [z - wide / 2, z + wide / 2], [up + y[0], up + y[1]], {
					turn: [0, 0, leg.X > 0 ? pitch : -pitch],
				});
			} else {
				sketch.put(name, paint, [x - wide / 2, x + wide / 2], [z - half, z + half], [up + y[0], up + y[1]], {
					turn: math.abs(leg.X) < 0.01 ? [leg.Z > 0 ? -pitch : pitch, 0, 0] : [0, yaw, 0],
				});
			}
		};
		bar("TrackBed", bed, 0, deck ? 7 : 7.6, deck ? [-0.5, 0.3] : [0.05, 0.26], 1);
		for (const side of [-GAUGE, GAUGE]) bar("Rail", "steel", side, 0.4, [0.26, RAIL_TOP], 0.4);
		let left = tieGap - sinceTie;
		while (left < leg.Magnitude) {
			const at = from.add(leg.Unit.mul(left));
			sketch.put(
				"Sleeper",
				"woodDark",
				[at.X - 3.4, at.X + 3.4],
				[at.Z - 0.6, at.Z + 0.6],
				[at.Y + 0.2, at.Y + 0.42],
				{ turn: [0, yaw, 0] },
			);
			left += tieGap;
		}
		sinceTie = leg.Magnitude - (left - tieGap);
	}
}

/** Stops at the end of a track. */
function buffers(sketch: Sketch, x: number, z: number): void {
	sketch.put("Buffer", "toolRed", [x - 0.6, x + 0.6], [z - 3.4, z + 3.4], [0.2, 0.6]);
}

// ── The station itself ─────────────────────────────────────────────────────
function station(): Sketch {
	const s = new Sketch();
	s.put("Outskirts", "path", [-350, 350], [-460, 240], [-3, -2.1]);
	(
		[
			[-120, -262, 46, 60],
			[-58, -252, 42, 44],
			[4, -266, 48, 72],
			[66, -250, 42, 50],
			[124, -254, 44, 62],
			[136, -150, 38, 48],
			[134, -50, 36, 58],
			[-138, -150, 40, 52],
			[-136, -40, 38, 60],
		] as ReadonlyArray<readonly [number, number, number, number]>
	).forEach(([x, z, width, height], index) => {
		const paint = index % 2 === 0 ? "tower" : "towerFar";
		s.put("Skyline", paint, [x - width / 2, x + width / 2], [z - 14, z + 14], [-2, height]);
	});
	for (let i = 0; i < 5; i++) {
		const z = -36 - i * 38;
		for (const side of ["W", "E"] as const) {
			const face: Side = side === "W" ? "E" : "W";
			const x = side === "W" ? STATION.x0 : STATION.x1;
			const lit = (i + (side === "W" ? 0 : 1)) % 3 === 0;
			s.panel("ArchWindow", lit ? "litWarm" : "glassDark", face, x, [z - 5, z + 5], [8, 16], 0.3);
			s.panel("ArchSill", "concrete", face, x, [z - 6, z + 6], [7, 8], 0.6);
		}
	}
	for (let i = 0; i < 4; i++) {
		const x = -54 + i * 36;
		s.panel("ArchWindow", i % 2 === 0 ? "litDim" : "glassDark", "S", STATION.z0, [x - 5, x + 5], [8, 16], 0.3);
	}
	for (const [x0, x1, z0, z1] of [
		[-90.4, -85.6, -220.4, 0.4],
		[85.6, 90.4, -220.4, 0.4],
		[-86, 86, -220.4, -215.6],
	]) {
		s.put("WallCap", "concrete", [x0, x1], [z0, z1], [22, 23]);
	}
	return s;
}

function wallLamp(s: Sketch, face: Side, at: number, along: number, y: number, range = 50): void {
	s.panel("WallLamp", "neonAmber", face, at, [along - 3, along + 3], [y, y + 1], 1, {
		light: { range, brightness: 1.8 },
	});
}

function platformRoof(s: Sketch): void {
	const { x0, x1, z0, z1 } = PLATFORM;
	s.put("PlatformEdge", "roadPaint", [x0, x1], [z1 - 1, z1 - 0.4], [PLATFORM_TOP, PLATFORM_TOP + 0.1]);
	s.put("PlatformEdge", "roadPaint", [x0, x1], [z0 + 0.4, z0 + 1], [PLATFORM_TOP, PLATFORM_TOP + 0.1]);
	s.put("PlatformRoof", "tealDark", [-52, 4], [z0 + 2, z1 - 2], [13, 13.8]);
	s.panel("WaitingWindow", "litWarm", "S", -171.5, [-47, -37], [4, 9], 0.3);
	s.panel("WaitingDoor", "toolRed", "E", -34, [-178, -174], [PLATFORM_TOP, 9.4], 0.3);
}

// ── Change the line ────────────────────────────────────────────────────────
const l = station();
platformRoof(l);
lay(l, APPROACH, "stone", 14);
lay(l, FAST, "stone", 14);
lay(l, BRANCH, "stone", 14);
lay(l, RUN, "stone", 14);
lay(l, TO_ONE, "stone", 16);
lay(l, TO_TWO, "stone", 16);
lay(l, ROUND, "stone", 18);
l.put("WagonTrack", "stone", [WAGON_FROM.x - 3, WAGON_FROM.x + 3], [WAGON_TO.z - 7, WAGON_FROM.z + 7], [0.05, 0.2]);
for (const side of [-GAUGE, GAUGE]) {
	const x = WAGON_FROM.x + side;
	l.put("Rail", "steel", [x - 0.2, x + 0.2], [WAGON_TO.z - 7, WAGON_FROM.z + 7], [0.2, RAIL_TOP]);
}
wallLamp(l, "N", STATION.z1, -44, 14);
wallLamp(l, "W", STATION.x1, -60, 16);
wallLamp(l, "E", -24, -100, 10);
wallLamp(l, "N", -70, 24, 7.4, 40);
l.panel("ShedWindow", "litDim", "S", -38, [14, 34], [3.4, 6.6], 0.3);
l.panel("CoalSign", "black", "E", -24, [-116, -84], [6, 9], 0.3);
l.panel("PatrolWindow", "litWarm", "W", 76, [-93, -87], [4, 8], 0.3);
l.put("PatrolStep", "hazard", [PATROL.x - 4, PATROL.x + 4], [PATROL.z - 4, PATROL.z + 4], [0.1, 0.5]);

/** Where the plan of the tracks hangs, across from the start. One stud on it is ten on the ground. */
export const PLAN_AT = new Vector3(-46, 5, -40);
const PLAN_SCALE = 0.1;
export function onPlan({ x, z }: { readonly x: number; readonly z: number }): Vector3 {
	return PLAN_AT.add(new Vector3(x * PLAN_SCALE, -z * PLAN_SCALE, 0.5));
}
function drawPlan(sketch: Sketch): void {
	const { X: x, Y: y, Z: z } = PLAN_AT;
	sketch.put("PlanBoard", "black", [x - 10, x + 9], [z - 0.4, z + 0.2], [y, y + 21]);
	for (const px of [x - 10, x + 9])
		sketch.put("PlanPost", "iron", [px - 0.5, px + 0.5], [z - 0.6, z + 0.4], [0, y + 21.4]);
	const line = (paint: YardPaint, ...spots: ReadonlyArray<readonly [number, number]>) => {
		for (let i = 1; i < spots.size(); i++) {
			const [from, to] = [
				onPlan({ x: spots[i - 1][0], z: spots[i - 1][1] }),
				onPlan({ x: spots[i][0], z: spots[i][1] }),
			];
			const [x0, x1] = [math.min(from.X, to.X) - 0.2, math.max(from.X, to.X) + 0.2];
			const [y0, y1] = [math.min(from.Y, to.Y) - 0.2, math.max(from.Y, to.Y) + 0.2];
			sketch.put("PlanLine", paint, [x0, x1], [z + 0.2, z + 0.4], [y0, y1]);
		}
	};
	line("ivory", [-56, -24], [-14, -24]);
	line("neonRed", [-14, -24], [-2, -24], [-2, -82], [52, -82]);
	line("neonTeal", [-14, -24], [52, -24], [52, -96]);
	line("ivory", [52, -96], [52, LINE_TWO_Z], [-79, LINE_TWO_Z], [-79, LINE_ONE_Z], [52, LINE_ONE_Z]);
	const car = onPlan({ x: 67, z: -44 });
	sketch.put("PlanWagon", "neonAmber", [car.X - 0.5, car.X + 0.5], [z + 0.2, z + 0.5], [car.Y - 0.9, car.Y + 0.9]);
}
drawPlan(l);
export const LINE_SCENERY: ReadonlyArray<Piece> = l.pieces;
export const LINE_BOARDS: ReadonlyArray<Board> = [
	{ text: "RED: FAST LINE. TEAL: BRANCH", at: PLAN_AT.add(new Vector3(-0.5, 23, 0)), facing: SOUTH, width: 24 },
	{ text: "GOODS STATION", at: new Vector3(20, 18, -2.4), facing: NORTH, width: 28 },
	{ text: "COAL", at: new Vector3(-23.4, 10.6, -100), facing: new Vector3(1, 0, 0), width: 12 },
	{ text: "LINE ONE", at: new Vector3(-6, 16, PLATFORM.z1), facing: SOUTH, width: 14 },
	{ text: "LINE TWO", at: new Vector3(-6, 16, PLATFORM.z0), facing: NORTH, width: 14 },
];

// ── Loose caboose ──────────────────────────────────────────────────────────
const g = station();
platformRoof(g);
lay(g, GRADE, "woodDark", 22, true, 4);
for (const { X: x, Y: y, Z: z } of TRESTLES) {
	const wide = math.abs(z + 18) < 4;
	g.put(
		"TrestleHead",
		"rust",
		wide ? [x - 0.8, x + 0.8] : [x - 4.4, x + 4.4],
		wide ? [z - 4.4, z + 4.4] : [z - 0.8, z + 0.8],
		[y - 1.4, y - 0.5],
	);
}
/** Lamps beside the platform show how much room there is to stop in. */
for (const dx of [-13, 13]) {
	g.put("ZoneLine", "neonTeal", [DOCK_X + dx - 0.4, DOCK_X + dx + 0.4], [LINE_ONE_Z - 5, LINE_ONE_Z + 5], [0.3, 0.6]);
}
g.put("ZoneBed", "neonTeal", [DOCK_X - 13, DOCK_X + 13], [LINE_ONE_Z + 4.4, LINE_ONE_Z + 5], [0.2, 0.5]);
wallLamp(g, "N", STATION.z1, -10, 16);
wallLamp(g, "W", STATION.x1, -70, 18);
wallLamp(g, "S", -60, 0, 8.6, 44);
wallLamp(g, "E", STATION.x0, -176, 14);
for (const x of [-26, 0, 26]) g.panel("ShedDoor", "steel", "S", -60, [x - 6, x + 6], [0, 8], 0.3);
for (const x of [-26, 0, 26]) g.panel("ShedWindow", "litDim", "N", -120, [x - 6, x + 6], [4, 8], 0.3);
g.put("BrakeMark", "hazard", [30, 31], [LINE_ONE_Z - 3.5, LINE_ONE_Z + 3.5], [2.1, 2.5]);
export const GRADE_SCENERY: ReadonlyArray<Piece> = g.pieces;
export const GRADE_BOARDS: ReadonlyArray<Board> = [
	{ text: "PLATFORM", at: new Vector3(DOCK_X, 16, PLATFORM.z1), facing: SOUTH, width: 20 },
	{ text: "BRAKE NOW", at: new Vector3(84.6, 13, -128), facing: new Vector3(-1, 0, 0), width: 18 },
	{ text: "GOODS STATION", at: new Vector3(0, 13, -59.4), facing: SOUTH, width: 30 },
];

// ── Signal box ─────────────────────────────────────────────────────────────
export const TRAIN_PAINT: Record<TrainId, YardPaint> = { clerk: "neonAmber", express: "neonRed", freight: "neonTeal" };
const b = station();
lay(b, CLERK_LINE, "stone", 16, false, 1);
lay(b, EXPRESS_LINE, "stone", 16, false, 1);
lay(b, FREIGHT_LINE, "stone", 16, false, 1);
for (const [x, z] of [
	[-81, -62],
	[83, -62],
	[-81, -100],
	[83, -40],
]) {
	buffers(b, x, z);
}
for (const id of TRAIN_IDS) {
	const { x } = SIGNAL_LEVERS[id];
	b.put(
		"LeverMat",
		TRAIN_PAINT[id],
		[x - 4, x + 4],
		[CABIN.z0 + 1.4, CABIN.z0 + 5],
		[CABIN_FLOOR, CABIN_FLOOR + 0.12],
	);
}
const sill: Span = [CABIN_FLOOR + 3, CABIN_FLOOR + 3.4];
b.put("CabinBar", "hazard", [CABIN.x0, CABIN.x1], [CABIN.z0 + 0.1, CABIN.z0 + 0.5], sill);
b.put("CabinBar", "hazard", [CABIN.x0 + 0.1, CABIN.x0 + 0.5], [CABIN.z0, CABIN.z1], sill);
b.put("CabinRoof", "tealDark", [CABIN.x0 - 1, CABIN.x1 + 1], [-8, -2], [20, 20.8]);
b.panel("CabinWindow", "litWarm", "N", CABIN.z0, [-17, 21], [3.4, 7], 0.3);
b.put("LitEdge", "neonAmber", [-4, 30], [-21.8, -21.4], [1, PLATFORM_TOP + 0.05]);
wallLamp(b, "N", STATION.z1, 2, 14.4, 36);
wallLamp(b, "N", CABIN.z0, 10, 7.6, 44);
wallLamp(b, "W", STATION.x1, -60, 16);
wallLamp(b, "S", STATION.z0, 0, 17);
wallLamp(b, "E", STATION.x0, -110, 16);
b.panel("ShedWindow", "litDim", "S", -72, [-62, -34], [3.4, 6.6], 0.3);
b.put("TowerTank", "rust", [17, 33], [-93, -75], [12, 18]);
b.put("TowerBand", "hazard", [16.8, 33.2], [-93.2, -74.8], [14.6, 15.2]);
export const SIGNAL_SCENERY: ReadonlyArray<Piece> = b.pieces;
export const SIGNAL_BOARDS: ReadonlyArray<Board> = [
	{ text: "SIGNAL BOX", at: new Vector3(2, 18, -2.4), facing: NORTH, width: 20 },
	{ text: "GOODS STATION", at: new Vector3(0, 18, STATION.z0 + 0.6), facing: SOUTH, width: 30 },
];

/** Beside each switch on the clerk's line. */
export const SWITCH_STANDS: ReadonlyArray<{ readonly x: number; readonly z: number }> = [
	// On the side away from the running board.
	{ x: FIRST_SWITCH.x, z: FIRST_SWITCH.z - 7 },
	{ x: LAST_SWITCH.x - 7, z: LAST_SWITCH.z },
];

// ── Things that roll ───────────────────────────────────────────────────────
const wheels = (sketch: Sketch, half: number) => {
	for (const z of [-half + 2.4, half - 2.4]) {
		sketch.put("Wheels", "black", [-2.8, 2.8], [z - 1.3, z + 1.3], [RAIL_TOP, RAIL_TOP + 1.6]);
	}
};

/** The clerk's little open railcar. Heads towards its own -z, with a running board on its right. */
export function railcarPieces(): ReadonlyArray<Piece> {
	const car = new Sketch();
	wheels(car, 7);
	car.put("CarDeck", "wood", [-3.6, 3.6], [-7, 7], [2.3, 2.9]);
	car.put("CarFrame", "tealDark", [-3.7, 3.7], [-7.2, 7.2], [1.7, 2.3]);
	car.put("CarNose", "tealDark", [-3.6, 3.6], [-7.2, -5.8], [2.9, 5.4]);
	car.put("CarEngine", "toolRed", [-2.6, 2.6], [2.6, 6.4], [2.9, 6]);
	car.put("CarLamp", "neonAmber", [-1, 1], [-7.6, -7.2], [4, 5.4], { light: { range: 30, brightness: 1.8 } });
	car.put("RunningBoard", "hazard", [3.6, 6.2], [-4, 4], [1.8, 2.2]);
	for (const z of [-3.6, 3.6]) car.put("GrabRail", "iron", [3.5, 3.8], [z - 0.15, z + 0.15], [2.9, 6.6]);
	car.put("GrabBar", "iron", [3.5, 3.8], [-3.6, 3.6], [6.3, 6.6]);
	return car.pieces;
}

/** Tall enough to hide a railcar behind. The same from both ends. */
export function wagonPieces(paint: YardPaint, height = 9): ReadonlyArray<Piece> {
	const wagon = new Sketch();
	wheels(wagon, 6.2);
	wagon.put("WagonBox", paint, [-3.8, 3.8], [-6.4, 6.4], [2, height], { shadow: true });
	wagon.put("WagonRoof", "iron", [-4, 4], [-6.5, 6.5], [height, height + 0.6]);
	wagon.put("WagonDoor", "woodDark", [-3.9, 3.9], [-1.8, 1.8], [2.6, height - 1]);
	return wagon.pieces;
}

/** An engine that looks the same whichever way it goes. */
export function enginePieces(paint: YardPaint, glow: YardPaint): ReadonlyArray<Piece> {
	const engine = new Sketch();
	wheels(engine, 6.2);
	engine.put("EngineBody", paint, [-3.6, 3.6], [-6.4, 6.4], [2, 7], { shadow: true });
	engine.put("EngineCab", paint, [-3.6, 3.6], [-2.4, 2.4], [7, 10.4]);
	engine.put("EngineGlass", "glassDark", [-3.7, 3.7], [-1.8, 1.8], [7.8, 9.6]);
	engine.put("EngineStripe", glow, [-3.7, 3.7], [-6.5, 6.5], [4, 4.8]);
	return engine.pieces;
}

/** The top of the caboose, where the brake wheel is. */
export const CABOOSE_ROOF = 9.4;
/** A guard's van, driven from its roof so nothing is in the way of the view. Heads towards its own -z. */
export function caboosePieces(): ReadonlyArray<Piece> {
	const van = new Sketch();
	const roof = CABOOSE_ROOF;
	wheels(van, 8);
	van.put("CabooseDeck", "wood", [-3.8, 3.8], [-8, 8], [2.2, 2.8]);
	van.put("CabooseBody", "toolRed", [-3.6, 3.6], [-6, 6], [2.8, roof - 0.6], { shadow: true });
	van.put("CabooseRoof", "iron", [-4.2, 4.2], [-7.4, 7.4], [roof - 0.6, roof]);
	van.put("CabooseWalk", "wood", [-1.6, 1.6], [-7.2, 7.2], [roof, roof + 0.15]);
	for (const z of [-3, 3]) van.put("CabooseWindow", "litWarm", [-3.7, 3.7], [z - 1.4, z + 1.4], [5, 7.4]);
	for (const z of [-7.8, 7.6]) van.put("CabooseRail", "hazard", [-3.6, 3.6], [z, z + 0.3], [5, 5.4]);
	van.put("CabooseChimney", "iron", [1.6, 2.8], [4.6, 5.8], [roof, roof + 1.8]);
	van.put("BrakeGlow", "neonRed", [-3.7, 3.7], [-8.2, -8], [1.2, 2]);
	van.put("BrakeStand", "iron", [-0.2, 0.2], [-5.2, -4.8], [roof, roof + 2.6]);
	van.put("BrakeWheel", "hazard", [-1.1, 1.1], [-6.1, -3.9], [roof + 2.6, roof + 2.9], { shape: "tubeY" });
	return van.pieces;
}
