/** Sal's map of the room, the pins and threads on it, and what the pie cabinet's glass shows. */

import { finishOf, shine, writeOn } from "server/jobs/setDressing";
import { box, group } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import { DINER_BLOCKS } from "shared/jobs/dinerLayout";
import {
	GLASS,
	Landmark,
	LANDMARKS,
	onMap,
	PLACES,
	ROOMS,
	SEAT_NUMBERS,
	SEATS_AT,
	sees,
	sizeOnMap,
	TABLE,
} from "shared/jobs/regularsLayout";
import { Witness } from "shared/jobs/regularsRules";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
const PAPER = Color3.fromRGB(236, 226, 196);
const WOOD = Color3.fromRGB(96, 66, 46);
const DARK = Color3.fromRGB(28, 26, 28);
const GOLD = Color3.fromRGB(255, 214, 120);
export const PLACE_COLORS: Record<Landmark, Color3> = {
	jukebox: Color3.fromRGB(60, 200, 186),
	door: Color3.fromRGB(226, 66, 58),
	hatch: Color3.fromRGB(255, 170, 54),
	phone: Color3.fromRGB(74, 132, 240),
};
const PIN_COLORS: Record<Witness, Color3> = {
	dot: Color3.fromRGB(255, 122, 30),
	walt: Color3.fromRGB(196, 96, 255),
};
const TITLES: Record<Landmark, string> = { jukebox: "JUKEBOX", door: "FRONT DOOR", hatch: "HATCH", phone: "PHONE" };
const OUT: Record<Landmark, Vector3> = {
	jukebox: new Vector3(-1, 0, 0),
	door: new Vector3(0, 0, 1),
	hatch: new Vector3(0, 0, -1),
	phone: new Vector3(1, 0, 0),
};
const TOP = TABLE.y1 + 0.1;

function inWorld({ originX, originZ }: Placement, x: number, y: number, z: number): Vector3 {
	return new Vector3(originX + x, y, originZ + z);
}

/** The room in small, the same way round as the room itself. */
export function buildMap(placement: Placement, room: number, parent: Instance): void {
	buildBlock(TABLE, placement, parent).Color = WOOD;
	const [width, depth] = [TABLE.x1 - TABLE.x0, TABLE.z1 - TABLE.z0];
	const [cx, cz] = [(TABLE.x0 + TABLE.x1) / 2, (TABLE.z0 + TABLE.z1) / 2];
	const sheet = inWorld(placement, cx, TABLE.y1 + 0.05, cz);
	box("MapSheet", new Vector3(width, 0.1, depth), sheet, { color: PAPER, material: M.Fabric }, parent);
	const drawn = [
		...DINER_BLOCKS.filter(({ name }) =>
			["Counter", "BoothTable", "BoothBack", "Jukebox", "WallTable"].includes(name),
		),
		...ROOMS[room],
	];
	for (const { name, x0, x1, z0, z1 } of drawn) {
		const screen = name === "Screen";
		const at = onMap({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
		const height = screen ? 0.8 : 0.3;
		const size = new Vector3(math.max(0.2, sizeOnMap(x1 - x0)), height, math.max(0.2, sizeOnMap(z1 - z0)));
		const color = screen ? finishOf("tealDark").color : WOOD;
		box("MapPiece", size, inWorld(placement, at.x, TOP + height / 2, at.z), { color }, parent);
	}
	for (const place of LANDMARKS) {
		const color = PLACE_COLORS[place];
		const at = onMap(PLACES[place]);
		box(
			"MapPlace",
			new Vector3(0.9, 0.16, 0.9),
			inWorld(placement, at.x, TOP + 0.08, at.z),
			{ color, material: M.Neon },
			parent,
		);
		// The edge of the table on that side, with its name for whoever stands there.
		const out = OUT[place];
		const long = out.X !== 0 ? depth : width;
		const edge = inWorld(placement, cx + (out.X * width) / 2, 0, cz + (out.Z * depth) / 2);
		const frame = CFrame.lookAt(
			edge.add(new Vector3(0, 1.7, 0)).add(out.mul(0.1)),
			edge.add(new Vector3(0, 1.7, 0)).add(out),
		);
		const plate = box("MapSide", new Vector3(long - 0.4, 1.5, 0.2), frame, { color: DARK }, parent);
		writeOn(plate, Enum.NormalId.Front, TITLES[place], color);
		const rim = CFrame.lookAt(edge.add(new Vector3(0, TOP, 0)), edge.add(new Vector3(0, TOP, 0)).add(out));
		box("MapRim", new Vector3(long, 0.2, 0.35), rim, { color, material: M.Neon }, parent);
	}
	for (const seat of SEAT_NUMBERS) {
		const at = onMap(SEATS_AT[seat]);
		box(
			"MapSeat",
			new Vector3(0.7, 0.12, 0.7),
			inWorld(placement, at.x, TOP + 0.06, at.z),
			{ color: GOLD },
			parent,
		);
		const flag = box(
			"MapNumber",
			new Vector3(0.7, 0.8, 0.1),
			inWorld(placement, at.x, TOP + 0.55, at.z),
			{ color: DARK },
			parent,
		);
		for (const face of [Enum.NormalId.Front, Enum.NormalId.Back]) {
			(writeOn(flag, face, tostring(seat), GOLD).Parent as SurfaceGui).PixelsPerStud = 90;
		}
	}
}

/** A numbered lantern over every seat, and a sign over every place. */
export function buildNumbers(placement: Placement, parent: Instance): void {
	for (const seat of SEAT_NUMBERS) {
		const { x, z } = SEATS_AT[seat];
		const lantern = box(
			"SeatLantern",
			new Vector3(2.6, 2.6, 2.6),
			inWorld(placement, x, 9, z),
			{ color: DARK },
			parent,
		);
		for (const face of [Enum.NormalId.Front, Enum.NormalId.Back, Enum.NormalId.Left, Enum.NormalId.Right]) {
			writeOn(lantern, face, tostring(seat), GOLD);
		}
	}
	const sign = (place: Landmark, x: number, y: number, z: number) => {
		const label = buildSign(TITLES[place], inWorld(placement, x, y, z), OUT[place].mul(-1), 11, parent);
		label.TextColor3 = PLACE_COLORS[place];
	};
	sign("jukebox", -33.6, 9.6, -41.5);
	sign("door", 0, 13.6, -30.4);
	sign("hatch", 12, 11.2, -77.6);
	sign("phone", 33.6, 9.6, -64);
}

/** Dot's is a ball and Walt's is a cube, on a needle. */
export function buildPin(who: Witness, placement: Placement, place: Landmark | undefined, parent: Instance): Model {
	// In somebody's hand it waits over the middle of the map.
	const spot = place !== undefined ? onMap(PLACES[place]) : { x: 0, z: -44 };
	const at = inWorld(placement, spot.x + (who === "dot" ? -0.2 : 0.2), place !== undefined ? TOP : TOP + 2.4, spot.z);
	const color = PIN_COLORS[who];
	const needle = box("Needle", new Vector3(0.14, 1.6, 0.14), at.add(new Vector3(0, 0.8, 0)), {
		color: finishOf("steel").color,
	});
	const head = box("PinHead", new Vector3(1, 1, 1), at.add(new Vector3(0, 2, 0)), { color, material: M.Neon });
	if (who === "dot") head.Shape = Enum.PartType.Ball;
	return group("Pin", [needle, head], parent);
}

/** From a pin to every seat with a clear view of that place. */
export function buildThreads(
	who: Witness,
	placement: Placement,
	room: number,
	place: Landmark,
	parent: Instance,
): Model {
	const from = onMap(PLACES[place]);
	const side = who === "dot" ? -0.16 : 0.16;
	const y = TOP + (who === "dot" ? 1.1 : 1.3);
	const look = { color: PIN_COLORS[who], material: M.Neon };
	const parts = [box("Knot", new Vector3(0.3, 0.3, 0.3), inWorld(placement, from.x + side, y, from.z), look)];
	for (const seat of SEAT_NUMBERS) {
		if (!sees(room, seat, place)) continue;
		const to = onMap(SEATS_AT[seat]);
		const [a, b] = [inWorld(placement, from.x + side, y, from.z), inWorld(placement, to.x + side, y, to.z)];
		const along = b.sub(a).Magnitude;
		parts.push(box("Thread", new Vector3(0.09, 0.09, along), CFrame.lookAt(a.add(b).div(2), b), look));
		const bead = box("Bead", new Vector3(0.42, 0.42, 0.42), b, look);
		if (who === "dot") bead.Shape = Enum.PartType.Ball;
		parts.push(bead);
	}
	return group("Threads", parts, parent);
}

const COATS: Record<"giver" | "grey" | "cream", Color3> = {
	giver: Color3.fromRGB(196, 64, 54),
	grey: Color3.fromRGB(150, 158, 176),
	cream: Color3.fromRGB(246, 226, 172),
};

export interface GlassHalf {
	readonly place: Landmark;
	readonly coat: keyof typeof COATS;
	readonly lit: boolean;
}

/** What the glass shows. A half that can't be seen from the seat stays dark. */
export function buildReflection(placement: Placement, halves: ReadonlyArray<GlassHalf>, parent: Instance): Model {
	const { x0, x1, y0, y1, z } = GLASS;
	const at = (x: number, y: number, out: number) => inWorld(placement, x, y, z + out);
	const root = box("GlassRoot", new Vector3(0.1, 0.1, 0.1), at((x0 + x1) / 2, (y0 + y1) / 2, 0.1), { color: DARK });
	const parts = [root];
	const half = (x1 - x0) / 2;
	halves.forEach((shown, index) => {
		if (!shown.lit) return;
		const x = x0 + half * (index + 0.5);
		const glow = { color: PLACE_COLORS[shown.place], material: M.Neon };
		const back = box("Shine", new Vector3(half - 0.4, y1 - y0 - 0.4, 0.06), at(x, (y0 + y1) / 2, 0.2), glow);
		back.Transparency = 0.55;
		const coat = { color: COATS[shown.coat], material: M.Neon };
		const [face, hat] = [{ color: Color3.fromRGB(214, 170, 136) }, { color: DARK }];
		parts.push(
			back,
			box("Coat", new Vector3(2.4, 2.4, 0.1), at(x, y0 + 1.5, 0.3), coat),
			box("Face", new Vector3(1.1, 1.1, 0.1), at(x, y0 + 3.2, 0.3), face),
			box("Hat", new Vector3(1.9, 0.3, 0.12), at(x, y0 + 3.85, 0.32), hat),
			box("Hat", new Vector3(1.2, 0.6, 0.12), at(x, y0 + 4.2, 0.32), hat),
		);
	});
	if (parts.size() > 1) shine(root, GOLD, 20, 1.4);
	return group("Reflection", parts, parent);
}

/** The envelope passes from one side of the glass to the other. Local points for a route. */
export const ENVELOPE_ROUTE: ReadonlyArray<Vector3> = [
	new Vector3(GLASS.x0 + (GLASS.x1 - GLASS.x0) / 4 + 1.6, GLASS.y0 + 1.7, GLASS.z + 0.6),
	new Vector3(GLASS.x1 - (GLASS.x1 - GLASS.x0) / 4 - 1.6, GLASS.y0 + 1.7, GLASS.z + 0.6),
];
export function buildEnvelope(placement: Placement, parent: Instance): Part {
	const { X, Y, Z } = ENVELOPE_ROUTE[0];
	return box(
		"Envelope",
		new Vector3(0.2, 1, 1.6),
		inWorld(placement, X, Y, Z),
		{ color: Color3.fromRGB(255, 250, 232), material: M.Neon },
		parent,
	);
}
