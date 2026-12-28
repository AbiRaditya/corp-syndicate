/**
 * The factory where Payroll Run and Last Pickup happen, as plain data in studs.
 *
 * Read it like a district: the entrance is z = 0, x grows to the right and z
 * shrinks going in. The street is at the front, then the yard with an alley
 * beside it, then the factory floor, and the vault at the back (z = -218).
 */

import { FAMILIES_PER_SERVER } from "shared/config/balance";
import { Block, Look, Passage, Post, Rect, Sign, Spot } from "shared/world/districtLayout";
import { Placement } from "shared/world/worldMap";

interface Opening {
	readonly from: number;
	readonly to: number;
}

export const FACTORY_BOUNDS: Rect = { x0: -90, x1: 90, z0: -220, z1: 0 };

const WALL = 2;
/** Every way through is this tall, so the camera follows people in. */
const DOOR_HEIGHT = 14;
const OUTER_HEIGHT = 18;
const HALL_HEIGHT = 22;
const blocks = new Array<Block>();

function add(
	name: string,
	look: Look,
	x: readonly [number, number],
	z: readonly [number, number],
	y: readonly [number, number],
): void {
	blocks.push({ name, look, x0: x[0], x1: x[1], z0: z[0], z1: z[1], y0: y[0], y1: y[1] });
}

/**
 * A straight wall. Each opening gets a lintel, a painted doorstep, and yellow
 * posts on the side people arrive from (`posts` is 1 or -1 along the other axis).
 */
function wall(
	name: string,
	look: Look,
	axis: "x" | "z",
	at: number,
	from: number,
	to: number,
	height: number,
	openings: ReadonlyArray<Opening> = [],
	posts: 1 | -1 = 1,
): void {
	const put = (
		part: string,
		style: Look,
		along: readonly [number, number],
		across: readonly [number, number],
		y: readonly [number, number],
	) => {
		if (along[1] <= along[0]) return;
		if (axis === "x") add(`${name}${part}`, style, along, across, y);
		else add(`${name}${part}`, style, across, along, y);
	};
	const thickness = [at, at + WALL] as const;
	const face = posts === 1 ? ([at + WALL, at + WALL + 1] as const) : ([at - 1, at] as const);
	let cursor = from;
	for (const opening of openings) {
		put("", look, [cursor, opening.from], thickness, [0, height]);
		put("Lintel", look, [opening.from, opening.to], thickness, [DOOR_HEIGHT, height]);
		put("Step", "stripe", [opening.from, opening.to], thickness, [0, 0.15]);
		put("Post", "stripe", [opening.from - 2, opening.from], face, [0, DOOR_HEIGHT]);
		put("Post", "stripe", [opening.to, opening.to + 2], face, [0, DOOR_HEIGHT]);
		cursor = opening.to;
	}
	put("", look, [cursor, to], thickness, [0, height]);
}

// ── Ground ─────────────────────────────────────────────────────────────────
add("Ground", "concrete", [-90, 90], [-220, 0], [-2, 0]);
add("Street", "asphalt", [-88, 88], [-44, -2], [0, 0.1]);
add("Yard", "asphalt", [-64, 88], [-122, -46], [0, 0.1]);

// ── Outer walls ────────────────────────────────────────────────────────────
wall("WestWall", "brick", "z", -90, -220, 0, OUTER_HEIGHT);
wall("EastWall", "brick", "z", 88, -220, 0, OUTER_HEIGHT);
wall("BackWall", "brick", "x", -220, -88, 88, OUTER_HEIGHT);
wall("StreetWall", "brick", "x", -2, -88, 88, OUTER_HEIGHT);

// ── Front wall: the main gate, and a side gate far from where the car waits ─
wall("Front", "brick", "x", -46, -88, 88, OUTER_HEIGHT, [
	{ from: -86, to: -70 },
	{ from: -10, to: 10 },
]);
add("Gatehouse", "concrete", [12, 26], [-44, -34], [0, 10]);

// ── Yard: the main crossing ────────────────────────────────────────────────
wall("AlleyWall", "brick", "z", -66, -122, -46, OUTER_HEIGHT);
add("GateBarrier", "concrete", [-8, 8], [-68, -64], [0, 4]);
add("ContainerWest", "garage", [-44, -20], [-88, -78], [0, 8]);
add("ContainerEast", "car", [24, 34], [-84, -60], [0, 8]);
add("YardBarrier", "concrete", [-2, 16], [-98, -94], [0, 4]);
add("YardPallets", "metal", [-38, -28], [-122, -114], [0, 5]);
add("ShutterPallets", "metal", [16, 22], [-122, -112], [0, 6]);
add("Truck", "metal", [74, 82], [-122, -98], [0, 9]);
add("BayBarrier", "concrete", [50, 64], [-92, -88], [0, 4]);

// ── Alley: the quieter way, round the side of the factory ──────────────────
add("AlleyCrates", "metal", [-88, -82], [-100, -92], [0, 5]);
add("AlleyBins", "garage", [-72, -66], [-134, -124], [0, 5]);

// ── Factory floor ──────────────────────────────────────────────────────────
export const SHUTTER: { readonly block: Block; readonly beside: Spot } = {
	block: { name: "Shutter", look: "metal", x0: -8, x1: 8, y0: 0, y1: DOOR_HEIGHT, z0: -124, z1: -122 },
	/** Tucked behind the pallets, out of sight of the guard at the loading bay. */
	beside: { x: 11, z: -117 },
};
wall("HallFront", "brick", "x", -124, -66, 88, HALL_HEIGHT, [
	{ from: -8, to: 8 },
	{ from: 50, to: 66 },
]);
wall("HallWest", "brick", "z", -66, -188, -124, HALL_HEIGHT, [{ from: -163, to: -147 }], -1);
wall("HallEast", "brick", "z", 86, -188, -124, HALL_HEIGHT);
wall("HallBack", "brick", "x", -190, -66, 88, HALL_HEIGHT, [{ from: 20, to: 36 }]);
add("HallRoof", "roof", [-66, 88], [-190, -122], [HALL_HEIGHT, HALL_HEIGHT + 1]);

// Two rows of machines: aisles run along both walls and between the rows.
add("PressWest", "garage", [-40, -10], [-147, -139], [0, 8]);
add("PressMiddle", "garage", [10, 46], [-147, -139], [0, 8]);
add("PressEast", "garage", [70, 86], [-147, -139], [0, 8]);
add("FurnaceWest", "garage", [-40, -10], [-171, -163], [0, 8]);
add("Conveyor", "metal", [10, 46], [-171, -163], [0, 3.5]);
add("FurnaceEast", "garage", [70, 86], [-171, -163], [0, 8]);
// Closes the middle aisle, so the pay office only opens towards the alley door.
add("PayOfficeWall", "concrete", [-14, -12], [-163, -147], [0, 12]);

// ── Vault: one door from the floor, one from the back lane ─────────────────
wall("VaultWest", "concrete", "z", -2, -218, -190, OUTER_HEIGHT, [{ from: -216, to: -200 }], -1);
wall("VaultEast", "concrete", "z", 60, -218, -190, OUTER_HEIGHT);
add("VaultRoof", "roof", [-2, 62], [-218, -190], [OUTER_HEIGHT, OUTER_HEIGHT + 1]);
add("StrongboxWest", "metal", [10, 16], [-218, -211], [0, 5]);
add("StrongboxEast", "metal", [38, 44], [-218, -207], [0, 6]);
add("LaneCoal", "concrete", [-50, -40], [-218, -208], [0, 5]);
// Solid: it only carries the smokestacks.
add("BoilerHouse", "brick", [62, 88], [-218, -190], [0, 24]);

// ── Getaway car, boot towards the factory ──────────────────────────────────
add("Car", "van", [34, 42], [-24, -7], [0, 5]);

export const FACTORY_BLOCKS: ReadonlyArray<Block> = blocks;

/**
 * Where the Boss and crew arrive, and where a retreat returns them. On the far
 * side of the car from the gates, so the car never comes between them and the camera.
 */
export const FACTORY_START: Spot = { x: 54, z: -16 };
/** The main gate is up the street from the car, so that is where everyone looks on arrival. */
export const FACTORY_ARRIVAL: Spot = { x: -1, z: 0 };
/** Behind the car's boot: loot and wounded go here. */
export const FACTORY_CAR: Spot = { x: 38, z: -29 };
/** By the side gate. A Driver can bring the car round to here. */
export const FACTORY_SECOND_EXIT: Spot = { x: -58, z: -29 };

/** In the pay office, between the presses and the furnaces. */
export const PAYROLL_CASE: Spot = { x: -24, z: -155 };
export const VAULT_CASES: readonly [Spot, Spot] = [
	{ x: 52, z: -212 },
	{ x: 52, z: -197 },
];

const YARD_GUARD: Post = { x: 40, y: 0, z: -108 };
/** The first two are always there. None of them can see into the pay office. */
export const PAYROLL_RIVALS: ReadonlyArray<Post> = [YARD_GUARD, { x: 0, y: 0, z: -178 }, { x: 58, y: 0, z: -140 }];
export const PICKUP_RIVALS: ReadonlyArray<Post> = [
	YARD_GUARD,
	{ x: 58, y: 0, z: -155 },
	{ x: 28, y: 0, z: -206 },
	{ x: -30, y: 0, z: -199 },
];

/** Doorways a carrier has to fit through. The shutter's only counts once it is open. */
export const FACTORY_PASSAGES: ReadonlyArray<Passage> = [
	{ name: "main gate", x0: -10, x1: 10, z0: -46, z1: -44, width: 20, height: DOOR_HEIGHT },
	{ name: "side gate", x0: -86, x1: -70, z0: -46, z1: -44, width: 16, height: DOOR_HEIGHT },
	{ name: "shutter", x0: -8, x1: 8, z0: -124, z1: -122, width: 16, height: DOOR_HEIGHT },
	{ name: "loading bay", x0: 50, x1: 66, z0: -124, z1: -122, width: 16, height: DOOR_HEIGHT },
	{ name: "alley door", x0: -66, x1: -64, z0: -163, z1: -147, width: 16, height: DOOR_HEIGHT },
	{ name: "vault front", x0: 20, x1: 36, z0: -190, z1: -188, width: 16, height: DOOR_HEIGHT },
	{ name: "vault back", x0: -2, x1: 0, z0: -216, z1: -200, width: 16, height: DOOR_HEIGHT },
];

/** Areas tests can close off to prove that the other way in still works. */
export const FACTORY_ROUTES = {
	yard: { x0: -64, x1: 88, z0: -122, z1: -46 } as Rect,
	alley: { x0: -88, x1: -66, z0: -122, z1: -46 } as Rect,
	vaultFront: { x0: 20, x1: 36, z0: -190, z1: -188 } as Rect,
	backLane: { x0: -66, x1: -2, z0: -218, z1: -190 } as Rect,
};

export const FACTORY_SIGNS: ReadonlyArray<Sign> = [
	{ text: "GATE 1", x: 0, y: 16, z: -43.8, facing: "entrance" },
	{ text: "GATE 2", x: -76, y: 16, z: -43.8, facing: "entrance" },
	{ text: "IRONWORKS", x: 29, y: 18.5, z: -121.8, facing: "entrance" },
	{ text: "LOADING", x: 58, y: 18.5, z: -121.8, facing: "entrance" },
	{ text: "VAULT", x: 28, y: 17, z: -187.8, facing: "entrance" },
	{ text: "VAULT", x: -2.2, y: 16, z: -204, facing: "road" },
	{ text: "SIDE DOOR", x: -66.2, y: 17, z: -155, facing: "road" },
	{ text: "PAYROLL", x: -14.2, y: 10.2, z: -155, facing: "road" },
];

/** One row, far beyond the city, with streets of empty space between them. */
const ROW_SPACING = 750;
const ROW_Z = -1200;
export const FACTORY_PLACEMENTS: ReadonlyArray<Placement> = (() => {
	const out = new Array<Placement>();
	for (let i = 0; i < FAMILIES_PER_SERVER; i++) {
		out.push({ originX: (i - (FAMILIES_PER_SERVER - 1) / 2) * ROW_SPACING, originZ: ROW_Z, turned: false });
	}
	return out;
})();
